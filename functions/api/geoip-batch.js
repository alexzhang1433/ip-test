import { json, fetchJson, isIp } from "../_lib.js";

// 批量 GeoIP：原 ip-api.com/batch 免费版只有 HTTP（HTTPS 403），改走 ipquery.io HTTPS，失败回退 ip.sb。
// 去重后上限 15 个、并发 5，避免一次请求扇出打爆上游/子请求限额。
const BATCH_LIMIT = 15;
const BATCH_CONCURRENCY = 5;

function zhCountryName(code, fallback) {
  if (!code) return fallback || "";
  try {
    return new Intl.DisplayNames(["zh-CN"], { type: "region" }).of(code) || fallback || "";
  } catch (e) {
    return fallback || "";
  }
}

async function lookupOne(ip, lang) {
  try {
    const d = await fetchJson("https://api.ipquery.io/" + encodeURIComponent(ip), {}, 6500);
    const loc = d?.location || {};
    if (!d || !d.ip || !loc.country_code) throw new Error("查询失败");
    const lat = Number(loc.latitude);
    const lon = Number(loc.longitude);
    return {
      ok: true,
      ip,
      country: lang === "en" ? loc.country || "" : zhCountryName(loc.country_code, loc.country),
      countryCode: loc.country_code || "",
      region: loc.state || "",
      regionCode: "",
      city: loc.city || "",
      postalCode: loc.zipcode || "",
      latitude: loc.latitude != null ? String(loc.latitude) : "",
      longitude: loc.longitude != null ? String(loc.longitude) : "",
      lat: Number.isFinite(lat) ? lat : undefined,
      lon: Number.isFinite(lon) ? lon : undefined,
      timezone: loc.timezone || "",
      isp: d.isp?.isp || "",
      org: d.isp?.org || "",
      asn: d.isp?.asn ? (d.isp.asn + " " + (d.isp.org || d.isp.isp || "")).trim() : "",
      location: [lang === "en" ? loc.country || loc.country_code : zhCountryName(loc.country_code, loc.country), loc.state, loc.city].filter(Boolean).join(" · "),
    };
  } catch (e) {
    const d = await fetchJson("https://api.ip.sb/geoip/" + encodeURIComponent(ip), {}, 6500);
    if (!d || !d.ip) throw new Error("查询失败");
    const lat = Number(d.latitude);
    const lon = Number(d.longitude);
    return {
      ok: true,
      ip,
      country: lang === "en" ? d.country || "" : zhCountryName(d.country_code, d.country),
      countryCode: d.country_code || "",
      region: d.region || "",
      regionCode: "",
      city: d.city || "",
      postalCode: "",
      latitude: d.latitude != null ? String(d.latitude) : "",
      longitude: d.longitude != null ? String(d.longitude) : "",
      lat: Number.isFinite(lat) ? lat : undefined,
      lon: Number.isFinite(lon) ? lon : undefined,
      timezone: d.timezone || "",
      isp: d.isp || d.organization || "",
      org: d.asn_organization || d.organization || "",
      asn: d.asn ? ("AS" + d.asn + " " + (d.asn_organization || "")).trim() : "",
      location: [lang === "en" ? d.country || d.country_code : zhCountryName(d.country_code, d.country), d.region, d.city].filter(Boolean).join(" · "),
    };
  }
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
