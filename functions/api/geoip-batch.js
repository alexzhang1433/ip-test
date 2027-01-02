import { json, fetchJson, isIp } from "../_lib.js";

// 批量 GeoIP：原 ip-api.com/batch 免费版只有 HTTP（HTTPS 403），改走 ipquery.io HTTPS，失败回退 ip.sb。
// 去重后上限 15 个、并发 5，避免一次请求扇出打爆上游/子请求限额。
// 中国大陆 IP 例外：国外库对国内段常给首都（北京）默认城市/质心坐标，
// 主源判 CN 时再查 ip.sb 交叉核对，任一源给出非北京城市就用那一源的
// 省/市/坐标（前端另有国内探针 ipip/腾讯归属地优先覆盖）；两源都北京才保留。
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

function isCapitalDefaultCity(city) {
  return /^(beijing|北京|北京市)$/i.test(String(city || "").trim());
}

function normalize(ip, lang, f) {
  let lat = Number(f.latitude);
  let lon = Number(f.longitude);
  // CN 城市非北京、坐标却落在北京质心附近：坐标是首都默认值，丢弃免得地图钉错/反查区县
  if (
    f.countryCode === "CN" &&
    f.city &&
    !isCapitalDefaultCity(f.city) &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat - 39.9042) < 0.5 &&
    Math.abs(lon - 116.4074) < 0.5
  ) {
    lat = NaN;
    lon = NaN;
    f = { ...f, latitude: null, longitude: null };
  }
  const country =
    lang === "en" ? f.country || f.countryCode : zhCountryName(f.countryCode, f.country);
  return {
    ok: true,
    ip,
    country: lang === "en" ? f.country || "" : country,
    countryCode: f.countryCode || "",
    region: f.region || "",
    regionCode: "",
    city: f.city || "",
    postalCode: f.postalCode || "",
    latitude: f.latitude != null ? String(f.latitude) : "",
    longitude: f.longitude != null ? String(f.longitude) : "",
    lat: Number.isFinite(lat) ? lat : undefined,
    lon: Number.isFinite(lon) ? lon : undefined,
    timezone: f.timezone || "",
    isp: f.isp || "",
    org: f.org || "",
    asn: f.asn || "",
    location: [country, f.region, f.city].filter(Boolean).join(" · "),
  };
}

async function lookupIpquery(ip, lang) {
  const d = await fetchJson("https://api.ipquery.io/" + encodeURIComponent(ip), {}, 6500);
  const loc = d?.location || {};
  if (!d || !d.ip || !loc.country_code) throw new Error("查询失败");
  return normalize(ip, lang, {
    country: loc.country || "",
    countryCode: loc.country_code || "",
    region: loc.state || "",
    city: loc.city || "",
    postalCode: loc.zipcode || "",
    latitude: loc.latitude,
    longitude: loc.longitude,
    timezone: loc.timezone || "",
    isp: d.isp?.isp || "",
    org: d.isp?.org || "",
    asn: d.isp?.asn ? (d.isp.asn + " " + (d.isp.org || d.isp.isp || "")).trim() : "",
  });
}

async function lookupIpsb(ip, lang) {
  const d = await fetchJson("https://api.ip.sb/geoip/" + encodeURIComponent(ip), {}, 6500);
  if (!d || !d.ip) throw new Error("查询失败");
  return normalize(ip, lang, {
    country: d.country || "",
    countryCode: d.country_code || "",
    region: d.region || "",
    city: d.city || "",
    latitude: d.latitude,
    longitude: d.longitude,
    timezone: d.timezone || "",
    isp: d.isp || d.organization || "",
    org: d.asn_organization || d.organization || "",
    asn: d.asn ? ("AS" + d.asn + " " + (d.asn_organization || "")).trim() : "",
  });
}

async function lookupOne(ip, lang) {
  let primary;
  try {
    primary = await lookupIpquery(ip, lang);
  } catch (e) {
    return lookupIpsb(ip, lang);
  }
  if (primary.countryCode !== "CN") return primary;
  // CN 交叉核对：主源城市为空/北京默认、对照源给出具体非北京城市时，
  // 归属地与坐标换对照源（ISP/ASN 仍用主源）；核对失败不影响主源结果。
  if (primary.city && !isCapitalDefaultCity(primary.city)) return primary;
  try {
    const alt = await lookupIpsb(ip, lang);
    if (alt.countryCode === "CN" && alt.city && !isCapitalDefaultCity(alt.city)) {
      return {
        ...alt,
        isp: primary.isp || alt.isp,
        org: primary.org || alt.org,
        asn: primary.asn || alt.asn,
        timezone: alt.timezone || primary.timezone,
      };
    }
  } catch (e) {
    // 对照源失败：保留主源省/市两级，前端不再反查区县
  }
  return primary;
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
