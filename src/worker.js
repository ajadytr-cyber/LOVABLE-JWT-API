import { onRequest as tokenHandler } from "../functions/api/public/token.js";
import { onRequestGet as healthHandler } from "../functions/api/health.js";

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    const cleanPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
    const context = {
      request,
      env,
      waitUntil: (p) => ctx.waitUntil(p),
    };

    if (cleanPath === "/api/public/token" || cleanPath === "/public/token") {
      return tokenHandler(context);
    }
    if (cleanPath === "/api/health" && request.method === "GET") {
      return healthHandler(context);
    }
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not Found", { status: 404 });
  },
};
