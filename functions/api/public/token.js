// Cloudflare Pages Function: /api/public/token
// Keeps upstream provider URLs strictly hidden on Cloudflare's edge (never exposed to browser).

const DEFAULT_PROVIDER_B64 =
  "aHR0cHM6Ly9mZi1qd3QtZ2VuZXJhdG9yLmFpLnN0dWRpby9hcGkvcHVibGljL3Rva2Vu";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "X-Content-Type-Options": "nosniff",
  "Content-Type": "application/json; charset=utf-8",
};

// Isolate-level rotation counter & fallback memory cache
let rotationIndex = 0;
const memoryCache = new Map();

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: CORS_HEADERS,
  });
}

function loadProviders(env) {
  const enabled = String(env?.PROVIDERS_ENABLED ?? "true").trim().toLowerCase();
  if (["0", "false", "no", "off"].includes(enabled)) {
    return [];
  }

  const raw = String(env?.UPSTREAM_PROVIDERS ?? "").trim();
  if (raw) {
    return raw
      .split(",")
      .map((u) => u.trim().replace(/\/+$/, ""))
      .filter(Boolean);
  }
  return [atob(DEFAULT_PROVIDER_B64)];
}

function getRotatedProviders(providers) {
  if (providers.length <= 1) return [...providers];
  const start = rotationIndex % providers.length;
  rotationIndex = (rotationIndex + 1) % providers.length;
  return [...providers.slice(start), ...providers.slice(0, start)];
}

async function extractCredentials(request) {
  const url = new URL(request.url);
  const data = {};

  if (request.method === "POST") {
    const ct = (request.headers.get("content-type") || "").toLowerCase();
    try {
      if (ct.includes("application/json")) {
        const parsed = await request.json();
        if (parsed && typeof parsed === "object") {
          Object.assign(data, parsed);
        }
      } else if (ct.includes("application/x-www-form-urlencoded") || ct.includes("multipart/form-data")) {
        const form = await request.formData();
        for (const [k, v] of form.entries()) {
          data[k] = String(v);
        }
      }
    } catch (_) {
      // Ignore malformed body and fall back to query params
    }
  }

  for (const field of ["uid", "password", "access_token", "eat_token"]) {
    if (!data[field] || String(data[field]).trim() === "") {
      const q = url.searchParams.get(field);
      if (q && q.trim() !== "") data[field] = q;
    }
  }

  const uid = String(data.uid || "").trim();
  const password = String(data.password || "").trim();
  const access_token = String(data.access_token || "").trim();
  const eat_token = String(data.eat_token || "").trim();

  if (uid && password) {
    return { mode: "guest", creds: { uid, password } };
  }
  if (access_token) {
    return { mode: "access_token", creds: { access_token } };
  }
  if (eat_token) {
    return { mode: "eat_token", creds: { eat_token } };
  }
  return { mode: null, creds: {} };
}

async function makeCacheKey(mode, creds) {
  const raw =
    `${mode}|` +
    Object.keys(creds)
      .sort()
      .map((k) => `${k}=${creds[k]}`)
      .join("|");
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(raw)
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function readCache(cacheKey) {
  // 1. Try Cloudflare Edge Cache API
  try {
    const cache = caches.default;
    if (cache) {
      const edgeReq = new Request(`https://cache.internal/ff-jwt/${cacheKey}`, {
        method: "GET",
      });
      const hit = await cache.match(edgeReq);
      if (hit) {
        const body = await hit.json();
        return { status: hit.status, body: { ...body, cached: true } };
      }
    }
  } catch (_) {}

  // 2. Fallback isolate memory cache
  const item = memoryCache.get(cacheKey);
  if (!item) return null;
  if (Date.now() >= item.expiresAt) {
    memoryCache.delete(cacheKey);
    return null;
  }
  return { status: item.status, body: { ...item.body, cached: true } };
}

async function writeCache(cacheKey, status, body, ttlSeconds, waitUntil) {
  memoryCache.set(cacheKey, {
    expiresAt: Date.now() + ttlSeconds * 1000,
    status,
    body: { ...body },
  });

  if (memoryCache.size > 400) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) memoryCache.delete(oldestKey);
  }

  try {
    const cache = caches.default;
    if (cache) {
      const edgeReq = new Request(`https://cache.internal/ff-jwt/${cacheKey}`, {
        method: "GET",
      });
      const edgeRes = new Response(JSON.stringify(body), {
        status,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": `public, max-age=${ttlSeconds}`,
        },
      });
      const putPromise = cache.put(edgeReq, edgeRes);
      if (typeof waitUntil === "function") {
        waitUntil(putPromise);
      } else {
        await putPromise;
      }
    }
  } catch (_) {}
}

async function forwardUpstream(providerUrl, method, creds, env) {
  const timeoutMs = Math.max(5000, Number(env?.UPSTREAM_TIMEOUT || 20) * 1000);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const headers = {
    Accept: "application/json",
    "User-Agent": "FF-JWT-Generator-CF/2.0",
  };
  const apiKey = String(env?.UPSTREAM_API_KEY || "").trim();
  if (apiKey) {
    headers["Authorization"] = `Bearer ${apiKey}`;
    headers["X-API-Key"] = apiKey;
  }

  try {
    let res;
    if (method === "POST") {
      headers["Content-Type"] = "application/json";
      res = await fetch(providerUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(creds),
        signal: controller.signal,
      });
    } else {
      const target = new URL(providerUrl);
      for (const [k, v] of Object.entries(creds)) {
        target.searchParams.set(k, v);
      }
      res = await fetch(target.toString(), {
        method: "GET",
        headers,
        signal: controller.signal,
      });
    }

    let payload;
    try {
      payload = await res.json();
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        payload = { success: res.ok, data: payload };
      }
    } catch (_) {
      payload = {
        success: false,
        error: "UPSTREAM_INVALID_RESPONSE",
        message: "Upstream provider returned a non-JSON response.",
      };
    }

    return { status: res.status, payload };
  } finally {
    clearTimeout(timer);
  }
}

export async function onRequest(context) {
  const { request, env, waitUntil } = context;

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (request.method !== "GET" && request.method !== "POST") {
    return jsonResponse(
      {
        success: false,
        error: "METHOD_NOT_ALLOWED",
        message: "Use GET or POST.",
      },
      405
    );
  }

  const { mode, creds } = await extractCredentials(request);
  if (!mode) {
    return jsonResponse(
      {
        success: false,
        error: "BAD_REQUEST",
        message: "Provide uid+password, access_token or eat_token.",
      },
      400
    );
  }

  const providers = loadProviders(env);
  if (!providers.length) {
    return jsonResponse(
      {
        success: false,
        error: "NO_ENABLED_PROVIDERS",
        message: "No token provider is currently enabled.",
      },
      503
    );
  }

  const ttlSeconds = Math.max(5, Number(env?.CACHE_TTL_SECONDS || 60));
  const cacheKey = await makeCacheKey(mode, creds);
  const cached = await readCache(cacheKey);
  if (cached) {
    return jsonResponse(cached.body, cached.status);
  }

  const ordered = getRotatedProviders(providers);
  let lastStatus = 502;
  let lastPayload = {
    success: false,
    error: "UPSTREAM_UNAVAILABLE",
    message: "Token service is temporarily unreachable. Please try again shortly.",
  };

  for (const providerUrl of ordered) {
    try {
      const { status, payload } = await forwardUpstream(
        providerUrl,
        request.method,
        creds,
        env
      );
      if (status < 500) {
        if (status === 200 && payload.success === true) {
          payload.cached = false;
          await writeCache(cacheKey, status, payload, ttlSeconds, waitUntil);
        }
        return jsonResponse(payload, status);
      }
      lastStatus = status;
      lastPayload = payload;
    } catch (err) {
      if (err && err.name === "AbortError") {
        lastStatus = 504;
        lastPayload = {
          success: false,
          error: "UPSTREAM_TIMEOUT",
          message: "Upstream token provider timed out. Please retry.",
        };
      } else {
        lastStatus = 502;
        lastPayload = {
          success: false,
          error: "UPSTREAM_UNAVAILABLE",
          message: "Unable to reach token provider right now.",
        };
      }
    }
  }

  return jsonResponse(lastPayload, lastStatus);
}
