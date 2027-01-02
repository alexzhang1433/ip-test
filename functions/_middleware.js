import { textReport } from "./_lib.js";

// 浏览器访问 / 返回静态 index.html；curl / wget 等非 HTML 客户端返回终端文本报告

// API 同源校验 + 限流：Cache API 固定窗口计数（同机房多 isolate 共享），内存兜底
// 重接口权重高；超限 3 倍封禁 10 分钟。跨机房不共享（无 KV/DO 绑定时的上限）
const rateBuckets = new Map();
const banUntil = new Map();
const HEAVY = ["/api/intel", "/api/geoip-batch", "/api/check-socks5", "/api/blockcheck", "/api/real-address", "/api/rdap", "/api/status"];
const WINDOW_MS = 60000;

function memCount(key, now) {
  const bucket = (rateBuckets.get(key) || []).filter((ts) => now - ts < WINDOW_MS);
  bucket.push(now); rateBuckets.set(key, bucket);
  if (rateBuckets.size > 5000) rateBuckets.clear();
  return bucket.length;
}

async function cacheCount(key, now, waitUntil) {
  // 固定窗口：key 含窗口序号，计数存 Cache API，同机房共享
  const win = Math.floor(now / WINDOW_MS);
  const cacheKey = new Request(`https://rate-limit.invalid/${encodeURIComponent(key)}/${win}`);
  const cache = caches.default;
  let count = 0;
  const hit = await cache.match(cacheKey);
  if (hit) count = Number(await hit.text()) || 0;
  count += 1;
  const put = cache.put(cacheKey, new Response(String(count), { headers: { "cache-control": "max-age=120" } }));
  if (waitUntil) waitUntil(put); else await put;
  return count;
}

async function apiGuard(request, url, waitUntil) {
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  for (const v of [origin, referer]) {
    if (!v) continue;
    try { if (new URL(v).host !== url.host) return new Response(JSON.stringify({ ok: false, error: "forbidden origin" }), { status: 403, headers: { "content-type": "application/json" } }); } catch { return new Response("forbidden", { status: 403 }); }
  }
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const now = Date.now();
  const banned = banUntil.get(ip) || 0;
  if (banned > now) return new Response(JSON.stringify({ ok: false, error: "rate limited" }), { status: 429, headers: { "content-type": "application/json", "retry-after": String(Math.ceil((banned - now) / 1000)) } });
  const heavy = HEAVY.some((p) => url.pathname.startsWith(p));
  const limit = heavy ? 60 : 300;
  const key = ip + "|" + url.pathname;
  let count;
  try { count = await cacheCount(key, now, waitUntil); }
  catch { count = memCount(key, now); }
  if (count > limit * 3) banUntil.set(ip, now + 10 * 60000);
  if (count > limit) return new Response(JSON.stringify({ ok: false, error: "rate limited" }), { status: 429, headers: { "content-type": "application/json", "retry-after": "60" } });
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
    const blocked = await apiGuard(request, url, context.waitUntil?.bind(context));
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
