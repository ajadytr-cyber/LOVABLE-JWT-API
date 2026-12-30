const DEFAULT_PROVIDER_B64 =
  "aHR0cHM6Ly9mZi1qd3QtZ2VuZXJhdG9yLmFpLnN0dWRpby9hcGkvcHVibGljL3Rva2Vu";

export async function onRequestGet(context) {
  const env = context.env || {};
  const enabled = String(env.PROVIDERS_ENABLED ?? "true").trim().toLowerCase();
  let count = 0;
  if (!["0", "false", "no", "off"].includes(enabled)) {
    const raw = String(env.UPSTREAM_PROVIDERS ?? "").trim();
    count = raw
      ? raw.split(",").map((s) => s.trim()).filter(Boolean).length
      : (atob(DEFAULT_PROVIDER_B64) ? 1 : 0);
  }
  return new Response(
    JSON.stringify({
      status: "ok",
      runtime: "cloudflare-pages-functions",
      providers_configured: count,
      cache_ttl_seconds: Math.max(5, Number(env.CACHE_TTL_SECONDS || 60)),
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
      },
    }
  );
}
