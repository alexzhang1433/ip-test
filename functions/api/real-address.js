// 真实地址生成器：按 GitHub 开源项目 GuooGaii/ip-geoaddress-generator 的公开流程自行实现
// 上游源码：https://github.com/GuooGaii/ip-geoaddress-generator (services/addressService.ts、userService.ts)
// 直接调用公开上游数据源，不转发任何第三方站点接口：
// 身份资料：randomuser.me (?nat=US&inc=name,phone,id)
// 坐标来源：轻量 intelCoords (ip-api.com / ipwho.is) 为主，ipapi.co 为备
// 街道地址：Photon（多结果里优先带门牌号）+ ArcGIS World Geocoding + Nominatim 并行；邮箱：mail.tm 临时邮箱（不可用时降级合成）

import { json, fetchJson, intelCoords, isIp, isDomain } from "../_lib.js";

const CACHE = new Map();
const CACHE_TTL = 5 * 60 * 1000;
const MAX_CACHE = 200;

const NOMINATIM_UA = "dingdang-ip-test/1.0 (real-address generator)";
const FALLBACK_NAME = { first: "Alex", last: "Reed" };
// 常用国家国际电话区号（randomuser.me 的 phone 字段不带国家码）
const DIAL_CODES = {
  US: "1", CA: "1", GB: "44", CN: "86", JP: "81", DE: "49", FR: "33", AU: "61",
  SG: "65", KR: "82", HK: "852", TW: "886", NL: "31", RU: "7", IN: "91",
  BR: "55", ID: "62", MY: "60", TH: "66", VN: "84", IT: "39", ES: "34",
  CH: "41", SE: "46", PL: "48", TR: "90", UA: "380", MX: "52", AR: "54",
  ZA: "27", AE: "971", SA: "966", IL: "972", NZ: "64", IE: "353", AT: "43",
  BE: "32", DK: "45", NO: "47", FI: "358", PT: "351", CZ: "420", RO: "40",
  GR: "30", PH: "63", PK: "92", BD: "880", EG: "20", NG: "234", KE: "254",
  CO: "57", CL: "56", PE: "51",
};

function normalizePhone(raw, nat) {
  const phone = String(raw || "").trim();
  if (!phone) return "";
  const code = DIAL_CODES[String(nat || "US").toUpperCase()];
  if (!code || phone.startsWith("+")) return phone;
  return `+${code} ${phone}`;
}

function cacheGet(key) {
  const hit = CACHE.get(key);
  if (hit && Date.now() - hit.t < CACHE_TTL) return hit.data;
  return null;
}

function cacheSet(key, data) {
  if (CACHE.size >= MAX_CACHE) {
    const oldest = CACHE.keys().next().value;
    CACHE.delete(oldest);
  }
  CACHE.set(key, { t: Date.now(), data });
}

function normIp(input, geo) {
  const s = String(input || "").trim();
  if (isIp(s)) return s;
  const cand = String(geo?.ip || "").trim();
  return isIp(cand) ? cand : "";
}

async function fetchRandomUser(nat = "US") {
  const country = /^[A-Z]{2}$/.test(nat) ? nat : "US";
  const d = await fetchJson(
    `https://randomuser.me/api/?nat=${country}&inc=name,phone,id`,
    {},
    6500,
  );
  const u = d?.results?.[0];
  if (!u?.name || !u?.phone) throw new Error("randomuser 资料不可用");
  // randomuser.me 在部分国家返回 NaN* / undefined 之类的损坏 id 值，绝不能原样展示
  let ssn = String(u.id?.value || "").trim();
  const ssnName = String(u.id?.name || "SSN").trim() || "SSN";
  if (!ssn || /NaN|undefined|null/i.test(ssn)) ssn = "";
  return {
    firstName: u.name.first || "",
    lastName: u.name.last || "",
    title: u.name.title || "",
    phone: normalizePhone(u.phone, country),
    ssn,
    ssnName,
    nat: country,
  };
}

async function fetchIpApiCoords(ip) {
  const d = await fetchJson(`https://ipapi.co/${encodeURIComponent(ip)}/json/`, {}, 6000);
  if (!d || d.error || !Number.isFinite(Number(d.latitude)) || !Number.isFinite(Number(d.longitude))) {
    throw new Error("ipapi.co 坐标不可用");
  }
  return { lat: Number(d.latitude), lon: Number(d.longitude), countryCode: d.country_code || "" };
}

async function reverseGeocode(lat, lon, zoom = 18) {
  const url =
    "https://nominatim.openstreetmap.org/reverse?lat=" +
    encodeURIComponent(String(lat)) +
    "&lon=" +
    encodeURIComponent(String(lon)) +
    "&format=json&zoom=" +
    encodeURIComponent(String(zoom)) +
    "&addressdetails=1&accept-language=en";
  const d = await fetchJson(url, { headers: { "user-agent": NOMINATIM_UA } }, 3000);
  return nominatimAddress(d);
}

const str = (v) => (v == null ? "" : String(v)).trim();

function parseNear(raw) {
  const parts = String(raw || "").split(",");
  if (parts.length !== 2) return null;
  const lat = Number(parts[0]);
  const lon = Number(parts[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon };
}

const RESIDENTIAL_BUILDINGS = new Set([
  "house", "residential", "detached", "semidetached_house", "terrace",
  "bungalow", "villa", "duplex", "dormitory", "cabin",
]);
const POI_CLASSES = new Set([
  "amenity", "tourism", "shop", "office", "craft", "leisure",
  "healthcare", "historic", "emergency", "education", "military",
]);
const POI_ADDRESS_KEYS = [
  "amenity", "tourism", "shop", "office", "craft", "leisure",
  "healthcare", "historic", "emergency", "education", "military",
];

const OVERPASS_COUNTRIES = new Set(["CN", "SG", "GB", "UK", "US", "DE", "FR", "CA"]);

const ISO3_TO_ISO2 = {
  USA: "US", GBR: "GB", DEU: "DE", FRA: "FR", CAN: "CA", SGP: "SG", CHN: "CN",
  JPN: "JP", AUS: "AU", NZL: "NZ", NLD: "NL", IRL: "IE", ESP: "ES", ITA: "IT",
  PRT: "PT", BRA: "BR", IND: "IN", RUS: "RU", KOR: "KR", TWN: "TW", HKG: "HK",
  MEX: "MX", ARG: "AR", ZAF: "ZA", ARE: "AE", SAU: "SA", TUR: "TR", POL: "PL",
  SWE: "SE", NOR: "NO", DNK: "DK", FIN: "FI", CHE: "CH", AUT: "AT", BEL: "BE",
  CZE: "CZ", ROU: "RO", GRC: "GR", UKR: "UA", IDN: "ID", MYS: "MY", THA: "TH",
  VNM: "VN", PHL: "PH", PAK: "PK", BGD: "BD", EGY: "EG", NGA: "NG", KEN: "KE",
  ISR: "IL", CHL: "CL", COL: "CO", PER: "PE",
};

function pickNominatimRoad(a) {
  const g = a || {};
  return (
    str(g.road) ||
    str(g.pedestrian) ||
    str(g.footway) ||
    str(g.residential) ||
    str(g.neighbourhood) ||
    str(g.quarter) ||
    str(g.suburb) ||
    str(g.square) ||
    str(g.hamlet) ||
    str(g.village) ||
    str(g.town) ||
    str(g.city_district) ||
    str(g.county)
  );
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

// 统一分级：0 住宅，1 公寓，2 纯地址点，9 非住宅/POI（不采用其门牌号）
function nominatimAddress(d) {
  const a = d?.address;
  if (!a) return null;
  const cls = str(d.class);
  const type = str(d.type);
  let tier = 9;
  const poi = POI_CLASSES.has(cls) || POI_ADDRESS_KEYS.some((k) => str(a[k]));
  if (!poi) {
    if (cls === "building") {
      if (RESIDENTIAL_BUILDINGS.has(type)) tier = 0;
      else if (type === "apartments") tier = 1;
    } else if (cls === "place" && type === "house") {
      tier = 2;
    }
  }
  return {
    ...a,
    road: pickNominatimRoad(a),
    house_number: tier <= 2 ? str(a.house_number) : "",
    _tier: tier,
    _provider: "nominatim.openstreetmap.org",
    _name: str(d.name),
    _class: cls,
    _type: type,
    _lat: Number.isFinite(Number(d.lat)) ? Number(d.lat) : undefined,
    _lon: Number.isFinite(Number(d.lon)) ? Number(d.lon) : undefined,
  };
}

function photonTier(p) {
  if (!str(p.housenumber) || !str(p.street)) return 9;
  const k = str(p.osm_key);
  const v = str(p.osm_value);
  if (k === "building") {
    if (RESIDENTIAL_BUILDINGS.has(v)) return 0;
    if (v === "apartments") return 1;
    return 9;
  }
  if (k === "place" && v === "house") return 2;
  return 9;
}

// Photon（OSM）一次返回多个附近结果：按住宅 > 公寓 > 地址点选最近的一个，
// 酒店/餐厅/商店/办公等 POI 不用；没有可用的带门牌结果时，只取第一条做街道底稿。
function photonAddress(data, lat, lon) {
  const feats = Array.isArray(data?.features) ? data.features : [];
  if (!feats.length) return null;
  const props = (f) => (f && f.properties) || {};
  let best = null;
  for (const f of feats) {
    const p = props(f);
    const tier = photonTier(p);
    if (tier > 2) continue;
    const coords = f.geometry?.coordinates;
    let fLat;
    let fLon;
    if (Array.isArray(coords) && coords.length >= 2) {
      fLat = Number(coords[1]);
      fLon = Number(coords[0]);
      const dist = haversineKm(Number(lat), Number(lon), fLat, fLon);
      if (Number.isFinite(dist) && dist > 3) continue;
    }
    if (!best || tier < best.tier) best = { tier, p, lat: fLat, lon: fLon };
  }
  const p = best ? best.p : props(feats[0]);
  const firstCoords = feats[0]?.geometry?.coordinates;
  const firstLat = Array.isArray(firstCoords) ? Number(firstCoords[1]) : undefined;
  const firstLon = Array.isArray(firstCoords) ? Number(firstCoords[0]) : undefined;
  return {
    road: str(p.street),
    house_number: best ? str(p.housenumber) : "",
    suburb: str(p.district || p.locality),
    city: str(p.city),
    state: str(p.state),
    postcode: str(p.postcode),
    country: str(p.country),
    country_code: str(p.countrycode).toLowerCase(),
    _tier: best ? best.tier : 9,
    _provider: "photon.komoot.io",
    _preferPostcode: true,
    _name: str(p.name),
    _osm_key: str(p.osm_key),
    _osm_value: str(p.osm_value),
    _lat: best ? best.lat : firstLat,
    _lon: best ? best.lon : firstLon,
  };
}

async function reversePhoton(lat, lon) {
  const url =
    "https://photon.komoot.io/reverse?lat=" +
    encodeURIComponent(String(lat)) +
    "&lon=" +
    encodeURIComponent(String(lon)) +
    "&limit=40&lang=en";
  const d = await fetchJson(url, {}, 2500);
  return photonAddress(d, lat, lon);
}

// ArcGIS World Geocoding（免 key 公共端点）：只接受地址点/街道地址，不采用 POI 结果。
function arcgisAddress(data) {
  const a = data?.address;
  if (!a) return null;
  const addrType = str(a.Addr_type);
  if (!["PointAddress", "Subaddress", "StreetAddress", "StreetInt"].includes(addrType)) return null;
  const num = str(a.AddNum);
  const full = str(a.Address);
  if (!num || !full) return null;
  let road = full;
  const esc = num.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (new RegExp("^" + esc + "\\s+").test(full)) road = full.replace(new RegExp("^" + esc + "\\s+"), "").trim();
  else if (new RegExp("\\s+" + esc + "$").test(full)) road = full.replace(new RegExp("\\s+" + esc + "$"), "").trim();
  return {
    road,
    house_number: num,
    city: str(a.City),
    state: str(a.Region),
    postcode: str(a.Postal),
    country: str(a.CntryName),
    country_code: ISO3_TO_ISO2[str(a.CountryCode).toUpperCase()] || "",
    suburb: str(a.Neighborhood),
    _tier: 2,
    _provider: "arcgis.com",
    _name: str(a.PlaceName),
    _lat: Number.isFinite(Number(data?.location?.y)) ? Number(data.location.y) : undefined,
    _lon: Number.isFinite(Number(data?.location?.x)) ? Number(data.location.x) : undefined,
  };
}

async function reverseArcGis(lat, lon) {
  const url =
    "https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/reverseGeocode?location=" +
    encodeURIComponent(String(lon) + "," + String(lat)) +
    "&f=json&outFields=*&langCode=en";
  const d = await fetchJson(url, {}, 3000);
  return arcgisAddress(d);
}

async function reverseAll(lat, lon) {
  const [nomRes, phRes, arcRes] = await Promise.allSettled([
    reverseGeocode(lat, lon, 18),
    reversePhoton(lat, lon),
    reverseArcGis(lat, lon),
  ]);
  return {
    nom: nomRes.status === "fulfilled" ? nomRes.value : null,
    photon: phRes.status === "fulfilled" ? phRes.value : null,
    arc: arcRes.status === "fulfilled" ? arcRes.value : null,
  };
}

function providerRank(provider) {
  if (provider === "nominatim.openstreetmap.org") return 0;
  if (provider === "photon.komoot.io") return 1;
  return 2;
}

function mergeHouseAddress(base, house) {
  if (!house) return base;
  if (!base) return house;
  const out = { ...base };
  out.road = house.road;
  out.house_number = house.house_number;
  if (!str(out.city)) out.city = house.city;
  if (!str(out.state)) out.state = house.state;
  if (house._preferPostcode && str(house.postcode)) out.postcode = house.postcode;
  else if (!str(out.postcode)) out.postcode = house.postcode;
  if (!str(out.country)) out.country = house.country;
  if (!str(out.country_code)) out.country_code = house.country_code;
  out._provider = house._provider;
  out._tier = house._tier;
  out._name = house._name || "";
  if (Number.isFinite(Number(house._lat)) && Number.isFinite(Number(house._lon))) {
    out._lat = Number(house._lat);
    out._lon = Number(house._lon);
  }
  return out;
}

// 三家结果里按 住宅 > 公寓 > 地址点 取最低一级；同级优先 Nominatim、其次 Photon、再 ArcGIS。
function composeAddress(results) {
  const all = [results.nom, results.photon, results.arc].filter(Boolean);
  if (!all.length) return null;
  const base = results.nom || results.photon || results.arc;
  const candidates = all.filter((x) => x._tier <= 2 && str(x.house_number) && str(x.road));
  candidates.sort((a, b) => a._tier - b._tier || providerRank(a._provider) - providerRank(b._provider));
  return mergeHouseAddress(base, candidates[0] || null);
}

// 三家都没有住宅/公寓门牌时，用 Overpass 在 1 公里内找最近的住宅/公寓门牌兜底。
async function fetchOverpassResidential(endpoint, lat, lon) {
  const la = Number(lat);
  const lo = Number(lon);
  if (!Number.isFinite(la) || !Number.isFinite(lo)) return null;
  const query =
    '[out:json][timeout:8];(nwr["building"~"^(residential|apartments|house|detached|terrace|semidetached_house|bungalow|villa|duplex|dormitory)$"]["addr:housenumber"]["addr:street"](around:1000,' +
    la + "," + lo + "););out center tags 30;";
  const d = await fetchJson(endpoint, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: "data=" + encodeURIComponent(query),
  }, 2500);
  const els = Array.isArray(d?.elements) ? d.elements : [];
  const candidates = [];
  for (const el of els) {
    const t = el.tags || {};
    const hn = str(t["addr:housenumber"]);
    const street = str(t["addr:street"]);
    if (!hn || !street || !/\d/.test(hn) || hn === street) continue;
    const bLat = Number(el.lat ?? el.center?.lat);
    const bLon = Number(el.lon ?? el.center?.lon);
    if (!Number.isFinite(bLat) || !Number.isFinite(bLon)) continue;
    const dist = haversineKm(la, lo, bLat, bLon);
    if (!Number.isFinite(dist) || dist > 1) continue;
    const building = str(t.building);
    const tier = building === "apartments" ? 1 : 0;
    candidates.push({
      tier,
      dist,
      raw: {
        road: street,
        house_number: hn,
        city: str(t["addr:city"]),
        state: str(t["addr:province"] || t["addr:state"]),
        postcode: str(t["addr:postcode"]),
        country: "",
        country_code: "",
        _tier: tier,
        _provider: "overpass.openstreetmap.org",
        _preferPostcode: true,
        _name: str(t.name),
        _lat: bLat,
        _lon: bLon,
      },
    });
  }
  if (!candidates.length) return null;
  const minTier = Math.min(...candidates.map((c) => c.tier));
  const pool = candidates
    .filter((c) => c.tier === minTier)
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 8);
  return pool[Math.floor(Math.random() * pool.length)].raw;
}

// 两个 Overpass 端点并行竞速，哪个先给出住宅门牌就用哪个
async function reverseOverpassResidential(lat, lon) {
  const endpoints = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.openstreetmap.fr/api/interpreter",
  ];
  const attempts = endpoints.map((endpoint) =>
    fetchOverpassResidential(endpoint, lat, lon).then((v) => {
      if (!v) throw new Error("empty");
      return v;
    }),
  );
  try {
    return await Promise.any(attempts);
  } catch (_) {
    return null;
  }
}

async function forwardGeocode(road, city, state, country) {
  const q = [road, city, state, country].filter(Boolean).join(", ");
  if (!q) throw new Error("缺少地址文本");
  const url =
    "https://nominatim.openstreetmap.org/search?q=" +
    encodeURIComponent(q) +
    "&format=json&limit=1";
  const d = await fetchJson(url, { headers: { "user-agent": NOMINATIM_UA } }, 8000);
  const hit = Array.isArray(d) ? d[0] : null;
  if (!hit || !Number.isFinite(Number(hit.lat)) || !Number.isFinite(Number(hit.lon))) {
    throw new Error("地址坐标解析失败");
  }
  return { lat: Number(hit.lat), lon: Number(hit.lon), displayName: hit.display_name || "" };
}

// mail.tm 域名池变化很慢，缓存 10 分钟，避免每次生成都先等一次 /domains
const MAILTM_DOMAINS_TTL = 10 * 60 * 1000;
let mailTmDomainsCache = { list: null, t: 0 };

async function createMailTmEmail(firstName, lastName) {
  let domains = mailTmDomainsCache.list;
  if (!domains || Date.now() - mailTmDomainsCache.t > MAILTM_DOMAINS_TTL) {
    const domainsRes = await fetchJson("https://api.mail.tm/domains", {}, 5000);
    domains = domainsRes?.["hydra:member"] || [];
    if (!domains.length) throw new Error("mail.tm 域名池为空");
    mailTmDomainsCache = { list: domains, t: Date.now() };
  }
  const domain = domains[0].domain;
  const base = `${firstName}.${lastName}`.toLowerCase().replace(/[^a-z0-9.]/g, "") || "user";
  const addr = `${base}.${Math.random().toString(36).slice(2, 8)}@${domain}`;
  const password = "DingDang-" + Math.random().toString(36).slice(2, 12) + "9a";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  let res;
  try {
    res = await fetch("https://api.mail.tm/accounts", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ address: addr, password }),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new Error("mail.tm HTTP " + res.status);
  const data = await res.json();
  if (!data?.address) throw new Error("mail.tm 未返回地址");
  return { address: data.address, provider: "mail.tm", temporary: true };
}

function synthEmail(firstName, lastName, domain = "example.com") {
  const base = `${firstName}.${lastName}`.toLowerCase().replace(/[^a-z0-9.]/g, "") || "user";
  return {
    address: `${base}.${Math.random().toString(36).slice(2, 8)}@${domain}`,
    provider: "synthetic",
    temporary: false,
  };
}

function buildAddress(raw, fallback, coords) {
  const a = raw || {};
  const s = (v) => (v == null ? "" : String(v));
  // 按 road → pedestrian → footway → residential → neighbourhood → quarter → suburb 降级取街道。
  const road = pickNominatimRoad(a);
  // 只使用反查源真实返回的 house_number：没有街道时不单独显示一个号码；没有就不编造门牌号
  const houseNumber = road ? str(a.house_number) : "";
  const streetLine = road ? (houseNumber ? `${houseNumber} ${road}` : road) : "";
  const provider = str(a._provider) || "nominatim.openstreetmap.org";
  const city = s(a.city || a.town || a.village || a.municipality || a.county || fallback.city);
  const state = s(a.state || a.province || a.region || fallback.region);
  const postcode = s(a.postcode || fallback.postalCode);
  const point = Number.isFinite(Number(a._lat)) && Number.isFinite(Number(a._lon))
    ? { lat: Number(a._lat), lon: Number(a._lon) }
    : null;
  return {
    road: streetLine,
    houseNumber,
    city,
    state,
    postcode,
    country: s(a.country || fallback.country),
    countryCode: s(a.country_code || fallback.countryCode).toUpperCase(),
    provider,
    point,
    displayName: "",
    raw: a,
    ...(coords && Number.isFinite(Number(coords.lat)) && Number.isFinite(Number(coords.lon))
      ? { lat: Number(coords.lat), lon: Number(coords.lon) }
      : {}),
  };
}

function buildResult({ targetIp, ipSource, coords, coordsSource, user, address, email, geo }) {
  const line = [address.road, address.city, address.state, address.postcode, address.country]
    .filter(Boolean)
    .join(", ");
  const profile = {
    firstName: user.firstName,
    lastName: user.lastName,
    fullName: [user.firstName, user.lastName].filter(Boolean).join(" "),
    phone: user.phone,
    ssn: user.ssn,
    ssnName: user.ssnName,
    email: email.address,
    emailProvider: email.provider,
    emailTemporary: email.temporary,
  };
  return {
    ok: true,
    mode: ipSource ? "ip" : "address",
    target: targetIp,
    ipSource,
    coords: { lat: coords.lat, lon: coords.lon, source: coordsSource },
    profile,
    address: { ...address, line, formatted: line },
    geo: geo
      ? {
          country: geo.country || "",
          countryCode: geo.countryCode || "",
          region: geo.region || "",
          city: geo.city || "",
          postalCode: geo.postalCode || "",
          isp: geo.isp || "",
          asn: geo.asn || "",
          timezone: geo.timezone || "",
          latitude: geo.latitude || "",
          longitude: geo.longitude || "",
        }
      : null,
    sources: {
      identity: "randomuser.me",
      coordinates: coordsSource,
      address: address.provider || "photon.komoot.io",
      email: email.provider === "mail.tm" ? "api.mail.tm" : "synthetic",
    },
    generatedAt: new Date().toISOString(),
  };
}

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") === "address" ? "address" : "ip";
  const input = (url.searchParams.get("target") || "").trim();
  const natParam = (url.searchParams.get("nat") || "").toUpperCase();
  const explicitNat = /^[A-Z]{2}$/.test(natParam) ? natParam : "";
  const lang = url.searchParams.get("lang") || "zh";
  const fresh = url.searchParams.get("fresh") === "1";
  const near = parseNear(url.searchParams.get("near"));

  // 每次生成允许不同地点：在 GeoIP 坐标（或 near 锚点）周围做小范围随机偏移做逆地理。
  const jitterSeed = Math.random().toString(36).slice(2, 10);
  const fallbackNat = explicitNat || (input.includes("|") ? (input.split("|").pop() || "").trim().slice(0, 2).toUpperCase() : "US");
  const nearKey = near ? `${near.lat},${near.lon}` : "";
  const cacheKey = fresh ? "" : `${mode}|${input}|${fallbackNat}|${nearKey}`;

  const cached = cacheKey ? cacheGet(cacheKey) : null;
  if (cached && !fresh) return json(cached);

  try {
    // 1) IP 模式：先走轻量坐标查询（只调 ip-api + ipwho）拿 GeoIP 与坐标；地址模式：先按地址文本正地理编码
    let geo = null;
    let coords = null;
    let coordsSource = "";
    let targetIp = "";
    let ipSource = "";

    if (mode === "address") {
      if (!input) return json({ ok: false, error: "缺少 address" }, 400);
      const [road = "", city = "", state = "", ...countryParts] = input.split("|").map((s) => s.trim());
      const country = countryParts.join("|");
      const hit = await forwardGeocode(road, city, state, country);
      coords = { lat: hit.lat, lon: hit.lon };
      coordsSource = "nominatim.forward";
    } else {
      if (input && !isIp(input) && !isDomain(input)) {
        return json({ ok: false, error: "target 需为合法 IP 或域名" }, 400);
      }
      const query = input || request.headers.get("cf-connecting-ip") || "";
      if (query) {
        try {
          geo = await intelCoords(query, lang);
        } catch (_) {
          geo = null;
        }
        targetIp = normIp(query, geo);
        ipSource = isIp(query) ? "input" : "resolved";
        if (Number.isFinite(geo?.lat) && Number.isFinite(geo?.lon)) {
          coords = { lat: geo.lat, lon: geo.lon };
          coordsSource = geo.source || "ip-intel";
        }
      }
      if (!coords && targetIp) {
        try {
          const ipapi = await fetchIpApiCoords(targetIp);
          coords = { lat: ipapi.lat, lon: ipapi.lon };
          coordsSource = "ipapi.co";
        } catch (_) {
          // 两个坐标源都不可用时，仍尝试生成身份资料并给出明确的坐标错误
        }
      }
    }

    // 3) 逆地理编码：并行查 Photon（住宅 > 公寓 > 地址点，排除酒店/餐厅等 POI）、
    //    ArcGIS（补美/英地址点）和 Nominatim；三家都没有可用门牌时，再用 Overpass 找附近住宅。
    //    同一 IP 每次在坐标附近做小幅随机偏移，让生成的街道有变化。
    const geoNatHint = String(geo?.countryCode || "").toUpperCase();
    const natHint = explicitNat || (/^[A-Z]{2}$/.test(geoNatHint) && DIAL_CODES[geoNatHint] ? geoNatHint : fallbackNat);
    // 身份资料与逆地理并行取，省掉一次串行等待（地址模式没有 geo，仍按原顺序取）
    const userPromise = mode !== "address" && geo ? fetchRandomUser(natHint).catch(() => null) : null;
    let addressRaw = null;
    if (coords && Number.isFinite(Number(coords.lat)) && Number.isFinite(Number(coords.lon))) {
      const rnd = (seed, salt) => {
        let h = 2166136261 ^ seed ^ salt;
        for (let i = 0; i < 6; i += 1) {
          h = Math.imul(h ^ jitterSeed.charCodeAt(i % jitterSeed.length), 16777619);
        }
        return ((h >>> 0) % 10000) / 10000;
      };
      const nearAnchor =
        near && haversineKm(Number(coords.lat), Number(coords.lon), near.lat, near.lon) <= 10
          ? near
          : null;
      const centerLat = nearAnchor ? nearAnchor.lat : Number(coords.lat);
      const centerLon = nearAnchor ? nearAnchor.lon : Number(coords.lon);
      const angle = rnd(1, 7) * Math.PI * 2;
      const radius = nearAnchor
        ? 0.001 + rnd(2, 13) * 0.004 // 约 0.1–0.55 km：锚定首次街道附近
        : 0.004 + rnd(2, 13) * 0.012; // 约 0.4–1.6 km
      const rLat = centerLat + Math.sin(angle) * radius;
      const rLon = centerLon + Math.cos(angle) * radius * 1.3;
      const ccHint = String(geo?.countryCode || "").toUpperCase();
      // 目标国家范围内并行发起 Overpass 住宅兜底（按中心坐标，不按随机偏移点；
      // 偏移点可能落进公园/林地，1 公里内没有住宅）。用到时才 await，不额外拖时间。
      const overpassPromise = mode !== "address" && OVERPASS_COUNTRIES.has(ccHint)
        ? reverseOverpassResidential(centerLat, centerLon).catch(() => null)
        : null;
      let composed = composeAddress(await reverseAll(rLat, rLon));
      if (!composed) composed = composeAddress(await reverseAll(centerLat, centerLon));
      if (!(composed && composed._tier <= 2 && str(composed.house_number) && str(composed.road)) && overpassPromise) {
        const ov = await overpassPromise;
        if (ov) composed = mergeHouseAddress(composed, ov);
      }
      addressRaw = composed;
    }
    const address = buildAddress(addressRaw, {
      city: geo?.city || "",
      region: geo?.region || "",
      postcode: geo?.postalCode || "",
      country: geo?.country || "",
      countryCode: geo?.countryCode || "",
    }, coords);

    // 4) 身份资料：优先按解析出的国家码取对应国家资料，确保电话国际区号与所在地一致
    const geoNat = String(address?.countryCode || geo?.countryCode || "").toUpperCase();
    const nat = explicitNat || (/^[A-Z]{2}$/.test(geoNat) && DIAL_CODES[geoNat] ? geoNat : fallbackNat);
    let user = userPromise ? await userPromise : null;
    if (!user || (userPromise && nat !== natHint)) {
      try {
        user = await fetchRandomUser(nat);
      } catch (e) {
        user = null;
      }
    }
    if (!user) {
      user = {
        firstName: FALLBACK_NAME.first,
        lastName: FALLBACK_NAME.last,
        title: "",
        phone: "",
        ssn: "",
        ssnName: "SSN",
        nat,
      };
    }

    // 5) 临时邮箱（mail.tm 域名池为空时降级合成）
    let email;
    try {
      email = await createMailTmEmail(user.firstName, user.lastName);
    } catch (_) {
      email = synthEmail(user.firstName, user.lastName);
    }

    const result = buildResult({
      targetIp,
      ipSource,
      coords: coords || { lat: null, lon: null },
      coordsSource: coordsSource || "unavailable",
      user,
      address,
      email,
      geo,
    });
    if (!coords || !addressRaw) {
      result.warning = !coords
        ? "GeoIP 与 ipapi.co 均未提供坐标，地址未生成"
        : "逆地理服务暂不可用，仅回退 GeoIP 城市信息";
    }
    if (cacheKey) cacheSet(cacheKey, result);
    return json(result);
  } catch (e) {
    return json({ ok: false, error: String((e && e.message) || e) }, 502);
  }
}
