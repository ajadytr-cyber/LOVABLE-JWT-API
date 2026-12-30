(function () {
  const htmlEl = document.documentElement;
  const themeToggle = document.getElementById("themeToggle");
  const themeLabel = document.getElementById("themeLabel");
  const themeIcon = document.getElementById("themeIcon");

  function applyTheme(theme) {
    htmlEl.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("ff_jwt_theme", theme);
    } catch (_) {}
    if (theme === "dark") {
      themeLabel.textContent = "Light";
      themeIcon.innerHTML =
        '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';
    } else {
      themeLabel.textContent = "Dark";
      themeIcon.innerHTML =
        '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>';
    }
  }

  let savedTheme = "dark";
  try {
    savedTheme = localStorage.getItem("ff_jwt_theme") || "dark";
  } catch (_) {}
  applyTheme(savedTheme);

  themeToggle.addEventListener("click", () => {
    const next = htmlEl.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(next);
  });

  // Toast helper
  let toastTimer = null;
  const toastEl = document.getElementById("toast");
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2000);
  }

  // Cross-browser mobile-safe clipboard copy
  async function copyText(text, btn, labelMsg) {
    const value = String(text || "");
    if (!value) return;
    let copied = false;

    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(value);
        copied = true;
      } catch (_) {
        copied = false;
      }
    }

    if (!copied) {
      const ta = document.createElement("textarea");
      ta.value = value;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "0";
      ta.style.left = "-9999px";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, value.length);
      try {
        copied = document.execCommand("copy");
      } catch (_) {
        copied = false;
      }
      document.body.removeChild(ta);
    }

    if (btn) {
      const span = btn.querySelector("span");
      const prev = span ? span.textContent : "";
      btn.classList.add("copied");
      if (span) span.textContent = "Copied!";
      setTimeout(() => {
        btn.classList.remove("copied");
        if (span) span.textContent = prev || "Copy";
      }, 1500);
    }
    showToast(copied ? labelMsg || "Copied to clipboard" : "Tap & hold text to copy");
  }

  // Populate API docs with active hosted domain
  const origin = window.location.origin === "null" ? "https://your-site.pages.dev" : window.location.origin;
  document.getElementById("docBaseUrl").textContent = origin;
  document.getElementById("docGetGuest").textContent = `${origin}/api/public/token?uid=<uid>&password=<password>`;
  document.getElementById("docGetAccess").textContent = `${origin}/api/public/token?access_token=<token>`;
  document.getElementById("docGetEat").textContent = `${origin}/api/public/token?eat_token=<eat>`;
  document.getElementById("docPostUrl").textContent = `${origin}/api/public/token`;

  // Mode Tabs
  let activeMode = "guest";
  const tabBtns = document.querySelectorAll(".tab-btn");
  const panels = {
    guest: document.getElementById("mode-guest"),
    access_token: document.getElementById("mode-access_token"),
    eat_token: document.getElementById("mode-eat_token"),
  };

  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeMode = btn.dataset.mode;
      tabBtns.forEach((b) => {
        const isSelected = b === btn;
        b.classList.toggle("active", isSelected);
        b.setAttribute("aria-selected", String(isSelected));
      });
      Object.entries(panels).forEach(([key, el]) => {
        el.classList.toggle("hidden", key !== activeMode);
      });
    });
  });

  // Password visibility toggle
  const passInput = document.getElementById("passwordInput");
  const togglePassBtn = document.getElementById("togglePassBtn");
  togglePassBtn.addEventListener("click", () => {
    passInput.type = passInput.type === "password" ? "text" : "password";
  });

  // Extract token automatically if user pastes full callback URL
  function cleanTokenInput(raw, paramNames) {
    const val = (raw || "").trim();
    if (!val) return "";
    const names = Array.isArray(paramNames) ? paramNames : [paramNames];
    for (const paramName of names) {
      if (val.includes(paramName + "=")) {
        try {
          const parsed = new URL(val.replace("#", "?"));
          const found = parsed.searchParams.get(paramName);
          if (found) return found.trim();
        } catch (_) {
          const match = val.match(new RegExp(paramName + "=([^&#\\s]+)"));
          if (match && match[1]) return decodeURIComponent(match[1]).trim();
        }
      }
    }
    return val;
  }

  // Login platforms Copy Link toggle
  let copyMode = false;
  const platformsSection = document.getElementById("platformsSection");
  const copyModeBtn = document.getElementById("copyModeBtn");
  const copyModeText = document.getElementById("copyModeText");
  const platformsNote = document.getElementById("platformsNote");

  copyModeBtn.addEventListener("click", () => {
    copyMode = !copyMode;
    platformsSection.classList.toggle("copy-mode", copyMode);
    copyModeBtn.classList.toggle("active", copyMode);
    copyModeText.textContent = copyMode ? "Copy Mode: ON" : "Copy Link";
    platformsNote.textContent = copyMode
      ? "Copy mode active: tap any platform icon to copy its real Garena OAuth link."
      : "Each icon opens Garena in a new tab. This does not sign you into this app, and no tokens are captured here.";
  });

  document.querySelectorAll(".platform-circle").forEach((link) => {
    link.addEventListener("click", (e) => {
      if (copyMode) {
        e.preventDefault();
        const platformName = link.dataset.platform || "Platform";
        copyText(link.href, null, `${platformName} OAuth link copied`);
      }
    });
  });

  // Docs Accordion
  const docsToggle = document.getElementById("docsToggle");
  const docsPanel = document.getElementById("docsPanel");
  docsToggle.addEventListener("click", () => {
    const isOpen = docsPanel.classList.toggle("open");
    docsToggle.setAttribute("aria-expanded", String(isOpen));
  });

  // Docs Copy Buttons
  document.querySelectorAll("[data-copy-target]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = document.getElementById(btn.dataset.copyTarget);
      if (target) copyText(target.textContent.trim(), btn);
    });
  });

  // Generate JWT + Render copyable response
  const generateBtn = document.getElementById("generateBtn");
  const resultSection = document.getElementById("resultSection");
  let lastResponseTokens = {};

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  const COPY_ICON_SVG =
    '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';

  function renderResult(status, data, elapsedMs) {
    const payload = data && typeof data === "object" ? data : { raw: data };
    const nested = payload.data && typeof payload.data === "object" ? payload.data : payload;
    const ok = status >= 200 && status < 300 && payload.success !== false;
    const statusClass =
      status >= 200 && status < 300
        ? "status-200"
        : status >= 500
        ? "status-500"
        : "status-400";
    const jsonPretty = JSON.stringify(payload, null, 2);

    const uid = nested.uid ?? payload.uid ?? "";
    const region = nested.region ?? payload.region ?? "";
    const accountId = nested.account_id ?? payload.account_id ?? "";
    const jwtToken =
      nested.token ?? nested.jwt ?? nested.jwt_token ?? payload.token ?? payload.jwt ?? "";
    const accessToken =
      nested.token_access ??
      nested.access_token ??
      payload.token_access ??
      payload.access_token ??
      "";
    const eatToken = nested.eat_token ?? nested.eat ?? payload.eat_token ?? "";

    lastResponseTokens = {
      uid: String(uid || ""),
      region: String(region || ""),
      accountId: String(accountId || ""),
      jwtToken: String(jwtToken || ""),
      accessToken: String(accessToken || ""),
      eatToken: String(eatToken || ""),
      jsonPretty,
    };

    let extraHtml = "";
    if (ok && (uid || region || accountId || jwtToken || accessToken || eatToken)) {
      if (uid || region || accountId) {
        extraHtml += `
          <div class="meta-fields">
            <div class="meta-box" data-copy-field="uid" title="Tap to copy UID">
              <div class="meta-top"><span class="meta-label">UID</span><span class="meta-copy-hint">Copy</span></div>
              <div class="meta-val">${escapeHtml(uid || "—")}</div>
            </div>
            <div class="meta-box" data-copy-field="region" title="Tap to copy Region">
              <div class="meta-top"><span class="meta-label">Region</span><span class="meta-copy-hint">Copy</span></div>
              <div class="meta-val">${escapeHtml(region || "—")}</div>
            </div>
            <div class="meta-box" data-copy-field="accountId" title="Tap to copy Account ID">
              <div class="meta-top"><span class="meta-label">Account ID</span><span class="meta-copy-hint">Copy</span></div>
              <div class="meta-val">${escapeHtml(accountId || "—")}</div>
            </div>
          </div>
        `;
      }

      if (jwtToken) {
        extraHtml += `
          <div class="token-box">
            <div class="token-box-head">
              <span class="token-box-label">JWT Token</span>
              <button type="button" class="copy-btn" data-copy-field="jwtToken">
                ${COPY_ICON_SVG}<span>Copy JWT</span>
              </button>
            </div>
            <div class="token-value" data-copy-field="jwtToken" title="Tap to copy JWT">${escapeHtml(jwtToken)}</div>
          </div>
        `;
      }

      if (accessToken) {
        extraHtml += `
          <div class="token-box">
            <div class="token-box-head">
              <span class="token-box-label">Access Token</span>
              <button type="button" class="copy-btn" data-copy-field="accessToken">
                ${COPY_ICON_SVG}<span>Copy Token</span>
              </button>
            </div>
            <div class="token-value" data-copy-field="accessToken" title="Tap to copy Access Token">${escapeHtml(accessToken)}</div>
          </div>
        `;
      }

      if (eatToken) {
        extraHtml += `
          <div class="token-box">
            <div class="token-box-head">
              <span class="token-box-label">EAT Token</span>
              <button type="button" class="copy-btn" data-copy-field="eatToken">
                ${COPY_ICON_SVG}<span>Copy EAT</span>
              </button>
            </div>
            <div class="token-value" data-copy-field="eatToken" title="Tap to copy EAT Token">${escapeHtml(eatToken)}</div>
          </div>
        `;
      }
    }

    const cachedPill =
      typeof payload.cached === "boolean"
        ? `<span class="status-pill status-blue">${payload.cached ? "CACHED" : "FRESH"}</span>`
        : "";

    resultSection.innerHTML = `
      <div class="result-head">
        <div class="result-badges">
          <span class="status-pill ${statusClass}">HTTP ${status}</span>
          ${cachedPill}
          <span class="status-pill status-blue">${elapsedMs} ms</span>
        </div>
        <button type="button" class="copy-btn" data-copy-field="jsonPretty">
          ${COPY_ICON_SVG}<span>Copy JSON</span>
        </button>
      </div>
      ${extraHtml}
      <div class="example-card">
        <pre class="code-pre">${escapeHtml(jsonPretty)}</pre>
      </div>
    `;
    resultSection.classList.remove("hidden");

    const fieldLabels = {
      uid: "UID copied",
      region: "Region copied",
      accountId: "Account ID copied",
      jwtToken: "JWT Token copied",
      accessToken: "Access Token copied",
      eatToken: "EAT Token copied",
      jsonPretty: "Full JSON copied",
    };

    resultSection.querySelectorAll("[data-copy-field]").forEach((el) => {
      el.addEventListener("click", () => {
        const key = el.getAttribute("data-copy-field");
        const val = lastResponseTokens[key];
        if (!val) return;
        const btnEl = el.tagName === "BUTTON" ? el : null;
        copyText(val, btnEl, fieldLabels[key] || "Copied");
      });
    });
  }

  async function handleGenerate() {
    let payload = {};
    if (activeMode === "guest") {
      const uid = document.getElementById("uidInput").value.trim();
      const password = document.getElementById("passwordInput").value.trim();
      if (!uid || !password) {
        renderResult(
          400,
          {
            success: false,
            error: "BAD_REQUEST",
            message: "Provide uid+password, access_token or eat_token.",
          },
          0
        );
        return;
      }
      payload = { uid, password };
    } else if (activeMode === "access_token") {
      const raw = document.getElementById("accessTokenInput").value;
      const access_token = cleanTokenInput(raw, ["access_token", "token"]);
      if (!access_token) {
        renderResult(
          400,
          {
            success: false,
            error: "BAD_REQUEST",
            message: "Provide uid+password, access_token or eat_token.",
          },
          0
        );
        return;
      }
      payload = { access_token };
    } else if (activeMode === "eat_token") {
      const raw = document.getElementById("eatTokenInput").value;
      const eat_token = cleanTokenInput(raw, ["eat_token", "eat", "code"]);
      if (!eat_token) {
        renderResult(
          400,
          {
            success: false,
            error: "BAD_REQUEST",
            message: "Provide uid+password, access_token or eat_token.",
          },
          0
        );
        return;
      }
      payload = { eat_token };
    }

    generateBtn.disabled = true;
    generateBtn.innerHTML = '<span class="spinner"></span><span>Generating...</span>';
    const t0 = performance.now();

    try {
      const res = await fetch("/api/public/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const elapsed = Math.round(performance.now() - t0);
      let body;
      try {
        body = await res.json();
      } catch (_) {
        body = {
          success: false,
          error: "INVALID_JSON",
          message: "Unexpected server response.",
        };
      }
      renderResult(res.status, body, elapsed);
    } catch (_) {
      const elapsed = Math.round(performance.now() - t0);
      renderResult(
        503,
        {
          success: false,
          error: "NETWORK_ERROR",
          message: "Unable to connect to the API server.",
        },
        elapsed
      );
    } finally {
      generateBtn.disabled = false;
      generateBtn.innerHTML = "<span>Generate JWT</span>";
    }
  }

  generateBtn.addEventListener("click", handleGenerate);
  document.getElementById("jwtForm").addEventListener("submit", (e) => {
    e.preventDefault();
    handleGenerate();
  });
})();
