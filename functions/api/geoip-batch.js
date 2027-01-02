import { json, fetchJson, isIp } from "../_lib.js";

// 批量 GeoIP：原 ip-api.com/batch 免费版只有 HTTP（HTTPS 403），改走 ipwho.is HTTPS。
// 去重后上限 15 个、并发 5，避免一次请求扇出打爆上游/子请求限额。
const BATCH_LIMIT = 15;
const BATCH_CONCURRENCY = 5;

async function lookupOne(ip, lang) {
  const d = await fetchJson(
    "https://ipwho.is/" + encodeURIComponent(ip) + "?lang=" + (lang === "en" ? "en" : "zh-CN"),
    {},
    6500,
  );
  if (!d || !d.success) throw new Error((d && d.message) || "查询失败");
  const conn = d.connection || {};
  const lat = Number(d.latitude);
  const lon = Number(d.longitude);
  return {
    ok: true,
    ip,
    country: d.country || "",
    countryCode: d.country_code || "",
    region: d.region || "",
    regionCode: d.region_code || "",
    city: d.city || "",
    postalCode: d.postal || "",
    latitude: d.latitude != null ? String(d.latitude) : "",
    longitude: d.longitude != null ? String(d.longitude) : "",
    lat: Number.isFinite(lat) ? lat : undefined,
    lon: Number.isFinite(lon) ? lon : undefined,
    timezone: d.timezone?.id || "",
    isp: conn.isp || "",
    org: conn.org || "",
    asn: conn.asn ? ("AS" + conn.asn + " " + (conn.org || conn.isp || "")).trim() : "",
    location: [d.country_code, d.region, d.city].filter(Boolean).join(" · "),
  };
}

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const lang = url.searchParams.get("lang") || "zh";
  if (lang !== "zh" && lang !== "en") return json({ ok: false, error: "lang 仅支持 zh/en" }, 400);
  const rawParam = url.searchParams.get("ips");
  if (!rawParam) return json({ ok: false, error: "缺少 ips" }, 400);
  const ips = [...new Set(rawParam.split(",").map((s) => s.trim()).filter(Boolean))]
    .filter(isIp)
    .slice(0, BATCH_LIMIT);
  if (!ips.length) return json({ ok: false, error: "ips 无合法 IP" }, 400);

  const results = {};
  let cursor = 0;
  async function worker() {
    while (cursor < ips.length) {
      const ip = ips[cursor++];
      try {
        results[ip] = await lookupOne(ip, lang);
      } catch (e) {
        results[ip] = { ok: false, error: String((e && e.message) || e || "查询失败") };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(BATCH_CONCURRENCY, ips.length) }, worker));
  return json({ ok: true, results });
}
