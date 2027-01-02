// Check Socks5：检测 SOCKS5 代理可用性并返回出口信息（对齐参考站 /check /resolve /resolve-batch /locations）
// POST /api/check-socks5  { "proxy": "socks5://user:pass@host:1080" }（密码不走 URL）
// GET  /api/check-socks5?action=resolve&proxyip=host:port
// POST /api/check-socks5?action=resolve-batch  { "targets": [...] }
// GET  /api/check-socks5?action=locations
// GET  /api/check-socks5?action=trace
// 检测逻辑见 functions/_socks5.js：SOCKS5 握手 → 隧道内 TLS → www.iplocate.io/api/lookup

import { connect } from "cloudflare:sockets";
import { json, readTextCapped } from "../_lib.js";
import { checkSocks5, resolveProxyTargets } from "../_socks5.js";

const RESOLVE_BATCH_LIMIT = 50;
const RESOLVE_BATCH_CONCURRENCY = 8;
const RESOLVE_TIMEOUT_MS = 4000;
const MAX_BODY_BYTES = 64 * 1024;

async function handleLocations() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch("https://speed.cloudflare.com/locations", {
      headers: { Referer: "https://speed.cloudflare.com/" },
      signal: controller.signal,
    });
    const body = await readTextCapped(res, 256 * 1024);
    if (!res.ok) return json({ ok: false, error: "locations 上游 HTTP " + res.status }, 200);
    return new Response(body, {
      status: 200,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "public, max-age=3600",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (error) {
    return json({ ok: false, error: error?.message || String(error) }, 200);
  } finally {
    clearTimeout(timer);
  }
}

function handleTrace(request, url) {
  const cf = request.cf || {};
  const lines = [
    `colo=${cf.colo || ""}`,
    `country=${cf.country || ""}`,
    `city=${cf.city || ""}`,
    `region=${cf.region || ""}`,
    `regionCode=${cf.regionCode || ""}`,
    `h=${url.hostname}`,
    `ip=${request.headers.get("cf-connecting-ip") || ""}`,
    `http=${url.protocol.replace(":", "")}`,
  ];
  return new Response(lines.join("\n") + "\n", {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const action = (url.searchParams.get("action") || "").toLowerCase();

  if (action === "locations") return handleLocations();
  if (action === "trace") return handleTrace(request, url);

  if (action === "resolve") {
    const input = (url.searchParams.get("proxyip") || url.searchParams.get("target") || url.searchParams.get("host") || "").trim();
    if (!input) return json({ ok: false, error: "缺少 proxyip 参数" }, 400);
    try {
      return json(await resolveProxyTargets(input));
    } catch (error) {
      return json({ ok: false, error: error?.message || String(error) }, error?.status === 400 ? 400 : 200);
    }
  }

  if (url.searchParams.get("proxy") || url.searchParams.get("socks5")) {
    return json({ ok: false, success: false, error: "请用 POST body 传 proxy，避免密码进 URL 日志" }, 400);
  }
  return json({ ok: false, success: false, error: "缺少 action 或请用 POST 检测" }, 400);
}

export async function onRequestPost({ request }) {
  const url = new URL(request.url);
  const action = (url.searchParams.get("action") || "").toLowerCase();
  let payload;
  try {
    const rawBody = await readTextCapped(request, MAX_BODY_BYTES);
    payload = JSON.parse(rawBody);
  } catch (error) {
    if (String(error?.message || "").includes("过大")) return json({ ok: false, error: "请求体过大" }, 413);
    return json({ ok: false, error: "无效的 JSON 请求体" }, 400);
  }
  if (!action) {
    const raw = String(payload?.proxy || payload?.socks5 || "").trim();
    if (!raw) return json({ ok: false, success: false, error: "缺少 proxy" }, 400);
    const colo = request.cf?.colo ?? null;
    return json(await checkSocks5(raw, { connectFn: connect, colo }));
  }
  if (action !== "resolve-batch") return json({ ok: false, error: "不支持的 action" }, 400);
  const list = Array.isArray(payload?.targets)
    ? payload.targets
    : (Array.isArray(payload?.proxyips) ? payload.proxyips : []);
  const inputs = [...new Set(list.map((value) => String(value || "").trim()).filter(Boolean))];
  if (!inputs.length) return json({ ok: false, error: "缺少 targets" }, 400);
  if (inputs.length > RESOLVE_BATCH_LIMIT) return json({ ok: false, error: `批量解析上限为 ${RESOLVE_BATCH_LIMIT}` }, 400);

  const results = new Array(inputs.length);
  let cursor = 0;
  async function worker() {
    while (cursor < inputs.length) {
      const idx = cursor++;
      const input = inputs[idx];
      let timer;
      try {
        const targets = await Promise.race([
          resolveProxyTargets(input),
          new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("解析超时")), RESOLVE_TIMEOUT_MS); }),
        ]);
        results[idx] = { input, targets };
      } catch (error) {
        results[idx] = { input, targets: [], error: error?.message || String(error) };
      } finally {
        clearTimeout(timer);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(RESOLVE_BATCH_CONCURRENCY, inputs.length) }, worker));
  return json({ results });
}
