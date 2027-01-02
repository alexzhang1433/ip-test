import { textReport } from "./_lib.js";

// 浏览器访问 / 返回静态 index.html；curl / wget 等非 HTML 客户端返回终端文本报告

// API 同源校验 + 限流：Cache API 固定窗口计数（同机房多 isolate 共享），内存兜底
// 重接口权重高；超限 3 倍封禁 10 分钟。跨机房不共享（无 KV/DO 绑定时的上限）
const rateBuckets = new Map();
const banUntil = new Map();
const HEAVY = ["/api/intel", "/api/geoip-batch", "/api/check-socks5", "/api/blockcheck", "/api/real-address", "/api/rdap", "/api/status"];
const KNOWN_API = new Set([...HEAVY, "/api/me", "/api/ping"]);
const WINDOW_MS = 60000;
const MAX_URL_LENGTH = 16384;
const MAX_BODY_BYTES = 64 * 1024;

// 限流/路由判定统一归一化：小写 + 去尾斜杠，防 /API/INTEL、/api/intel/ 绕过重接口限流
function normalizePath(pathname) {
  let p = String(pathname || "/").toLowerCase();
  if (p.length > 1) p = p.replace(/\/+$/, "") || "/";
  return p;
}

function jsonError(status, error, extraHeaders = {}) {
  return new Response(JSON.stringify({ ok: false, error }), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      ...extraHeaders,
    },
  });
}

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

// 有副作用的 GET：real-address 生成身份、blockcheck 在 ping.pe 起/停任务、
// status?fresh=1 触发 26 家扇出。跨站 <img> 等无 Referer 场景靠 Sec-Fetch-Site 拦。
function isSideEffectGet(request, url, path) {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  if (path === "/api/real-address" || path === "/api/blockcheck") return true;
  if (path === "/api/status" && url.searchParams.get("fresh") === "1") return true;
  return false;
}

async function apiGuard(request, url, path, waitUntil) {
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  for (const v of [origin, referer]) {
    if (!v) continue;
    try { if (new URL(v).host !== url.host) return jsonError(403, "forbidden origin"); } catch { return jsonError(403, "forbidden"); }
  }
  if (isSideEffectGet(request, url, path)) {
    const site = (request.headers.get("sec-fetch-site") || "").toLowerCase();
    // same-origin / none（地址栏直达）/ 缺失（curl 等非浏览器）放行；same-site、cross-site 拦
    if (site && site !== "same-origin" && site !== "none") return jsonError(403, "forbidden fetch site");
  }
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const now = Date.now();
  const banned = banUntil.get(ip) || 0;
  if (banned > now) return jsonError(429, "rate limited", { "retry-after": String(Math.ceil((banned - now) / 1000)) });
  const heavy = HEAVY.some((p) => path === p || path.startsWith(p + "/"));
  const limit = heavy ? 60 : 300;
  const key = ip + "|" + path;
  let count;
  try { count = await cacheCount(key, now, waitUntil); }
  catch { count = memCount(key, now); }
  if (count > limit * 3) banUntil.set(ip, now + 10 * 60000);
  if (count > limit) return jsonError(429, "rate limited", { "retry-after": "60" });
  return null;
}

// 全站安全头兜底（静态资源 _headers 只覆盖 / 与 index.html，API/404 在此补齐）
function withSecurityHeaders(response, path) {
  if (!response || response.status === 101) return response;
  const headers = new Headers(response.headers);
  if (!headers.has("x-content-type-options")) headers.set("x-content-type-options", "nosniff");
  if (!headers.has("referrer-policy")) {
    headers.set("referrer-policy", path.startsWith("/api/") ? "no-referrer" : "strict-origin-when-cross-origin");
  }
  if (!headers.has("x-frame-options")) headers.set("x-frame-options", "SAMEORIGIN");
  if (path.startsWith("/api/") && !headers.has("cross-origin-resource-policy")) {
    headers.set("cross-origin-resource-policy", "same-origin");
  }
  const nullBody = [204, 205, 304].includes(response.status);
  return new Response(nullBody ? null : response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export async function onRequest(context) {
  const { request } = context;
  let url;
  try {
    url = new URL(request.url);
  } catch (e) {
    return context.next();
  }
  const path = normalizePath(url.pathname);

  if (request.url.length > MAX_URL_LENGTH) {
    return withSecurityHeaders(jsonError(414, "请求 URL 过长"), path);
  }

  if (path === "/api" || path.startsWith("/api/")) {
    const declared = Number(request.headers.get("content-length") || 0);
    if (declared > MAX_BODY_BYTES) {
      return withSecurityHeaders(jsonError(413, "请求体过大"), path);
    }
    const blocked = await apiGuard(request, url, path, context.waitUntil?.bind(context));
    if (blocked) return withSecurityHeaders(blocked, path);
    // 未知 API 返回 JSON 404，不落到静态站的 HTML/SPA 200；
    // 大小写变体 Pages 路由不匹配（回 SPA），一并按未知路径处理，尾斜杠可正常路由则放行
    const rawNoTrail = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") : url.pathname;
    if (!KNOWN_API.has(path) || rawNoTrail !== path) {
      return withSecurityHeaders(jsonError(404, "未知的 API 路径"), path);
    }
    const allowedMethods = path === "/api/check-socks5" ? ["GET", "HEAD", "POST"] : ["GET", "HEAD"];
    if (!allowedMethods.includes(request.method)) {
      return withSecurityHeaders(jsonError(405, "方法不允许", { allow: allowedMethods.join(", ") }), path);
    }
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
        return withSecurityHeaders(new Response(null, { status: 200, headers }), path);
      }
      return withSecurityHeaders(new Response(body, { status: 200, headers }), path);
    }
  }

  return withSecurityHeaders(await context.next(), path);
}
