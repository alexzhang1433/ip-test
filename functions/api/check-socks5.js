// Check Socks5：检测 SOCKS5 代理可用性并返回出口信息（对齐参考站 /check /resolve /resolve-batch /locations）
// POST /api/check-socks5  { "proxy": "socks5://user:pass@host:1080" }（密码不走 URL）
// GET  /api/check-socks5?action=resolve&proxyip=host:port
// POST /api/check-socks5?action=resolve-batch  { "targets": [...] }
// GET  /api/check-socks5?action=locations
// GET  /api/check-socks5?action=trace
// 检测逻辑见 functions/_socks5.js：SOCKS5 握手 → 隧道内 TLS → www.iplocate.io/api/lookup

import { connect } from "cloudflare:sockets";
import { json } from "../_lib.js";
import { checkSocks5, resolveProxyTargets } from "../_socks5.js";

const RESOLVE_BATCH_LIMIT = 50;

async function handleLocations() {
  try {
    const res = await fetch("https://speed.cloudflare.com/locations", {
      headers: { Referer: "https://speed.cloudflare.com/" },
    });
    const body = await res.text();
    return new Response(body, {
      status: res.status,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "public, max-age=3600",
              },
    });
  } catch (error) {
    return json({ error: error?.message || String(error) }, 502);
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
    if (!input) return json({ error: "缺少 proxyip 参数" }, 400);
    try {
      return json(await resolveProxyTargets(input));
    } catch (error) {
      return json({ error: error?.message || String(error) }, 400);
    }
  }

  if (url.searchParams.get("proxy") || url.searchParams.get("socks5")) {
    return json({ success: false, error: "请用 POST body 传 proxy，避免密码进 URL 日志" }, 400);
  }
  return json({ success: false, error: "缺少 action 或请用 POST 检测" }, 400);
}

export async function onRequestPost({ request }) {
  const url = new URL(request.url);
  const action = (url.searchParams.get("action") || "").toLowerCase();
  let payload;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "无效的 JSON 请求体" }, 400);
  }
  if (!action) {
    const raw = String(payload?.proxy || payload?.socks5 || "").trim();
    if (!raw) return json({ success: false, error: "缺少 proxy" }, 400);
    const colo = request.cf?.colo ?? null;
    return json(await checkSocks5(raw, { connectFn: connect, colo }));
  }
  if (action !== "resolve-batch") return json({ error: "不支持的 action" }, 400);
  const list = Array.isArray(payload?.targets)
    ? payload.targets
    : (Array.isArray(payload?.proxyips) ? payload.proxyips : []);
  const inputs = [...new Set(list.map((value) => String(value || "").trim()).filter(Boolean))];
  if (!inputs.length) return json({ error: "缺少 targets" }, 400);
  if (inputs.length > RESOLVE_BATCH_LIMIT) return json({ error: `批量解析上限为 ${RESOLVE_BATCH_LIMIT}` }, 400);

  const results = await Promise.all(
    inputs.map(async (input) => {
      try {
        return { input, targets: await resolveProxyTargets(input) };
      } catch (error) {
        return { input, targets: [], error: error?.message || String(error) };
      }
    }),
  );
  return json({ results });
}
