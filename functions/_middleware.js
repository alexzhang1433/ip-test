import { textReport } from "./_lib.js";

// 浏览器访问 / 返回静态 index.html；curl / wget 等非 HTML 客户端返回终端文本报告

// API 同源校验 + 尽力而为限流（isolate 内存计数，多实例不共享，仅防滥用刷量）
const rateBuckets = new Map();
const HEAVY = ["/api/intel", "/api/geoip-batch", "/api/check-socks5", "/api/blockcheck", "/api/real-address", "/api/rdap", "/api/status"];
function apiGuard(request, url) {
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  for (const v of [origin, referer]) {
    if (!v) continue;
    try { if (new URL(v).host !== url.host) return new Response(JSON.stringify({ ok: false, error: "forbidden origin" }), { status: 403, headers: { "content-type": "application/json" } }); } catch { return new Response("forbidden", { status: 403 }); }
  }
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const heavy = HEAVY.some((p) => url.pathname.startsWith(p));
  const limit = heavy ? 60 : 300;
  const key = ip + "|" + url.pathname;
  const now = Date.now();
  const bucket = (rateBuckets.get(key) || []).filter((ts) => now - ts < 60000);
  if (bucket.length >= limit) return new Response(JSON.stringify({ ok: false, error: "rate limited" }), { status: 429, headers: { "content-type": "application/json", "retry-after": "60" } });
  bucket.push(now); rateBuckets.set(key, bucket);
  if (rateBuckets.size > 5000) rateBuckets.clear();
  return null;
}

export async function onRequest(context) {
  const { request } = context;
  let url;
  try {
    url = new URL(request.url);
  } catch (e) {
    return context.next();
  }

  if (url.pathname.startsWith("/api/")) {
    const blocked = apiGuard(request, url);
    if (blocked) return blocked;
  }

  if (url.pathname === "/" && (request.method === "GET" || request.method === "HEAD")) {
    const accept = request.headers.get("accept") || "";
    if (!accept.includes("text/html")) {
      const body = textReport(request);
      const headers = {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store",
        "access-control-allow-origin": "*",
      };
      if (request.method === "HEAD") {
        headers["content-length"] = String(new TextEncoder().encode(body).length);
        return new Response(null, { status: 200, headers });
      }
      return new Response(body, { status: 200, headers });
    }
  }

  return context.next();
}
