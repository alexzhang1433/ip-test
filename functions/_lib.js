// 共享逻辑：出口信息 + IP 体检聚合 + 文本报告（Pages Functions 各路由共用）
// 代码风格保持一致：ES module、零外部依赖、所有请求走 Cloudflare 边缘。

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "SAMEORIGIN",
  // 同源接口不发 ACAO，跨站浏览器读不到响应；同源校验在 _middleware
};

export function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: JSON_HEADERS });
}

export function text(str, status = 200) {
  return new Response(str, {
    status,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": "*",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
    },
  });
}

/* -------------------------------------------------------------------------- */
/* 出口信息（对齐前端 fetchEdgeProfile 所需的全部字段）                         */
/* -------------------------------------------------------------------------- */

export function meInfo(req) {
  const cf = req.cf || {};
  const h = req.headers;
  const ip = h.get("cf-connecting-ip") || "";
  const version = ip.includes(":") ? "IPv6" : "IPv4";
  const country = cf.country || "";
  const region = cf.region || "";
  const regionCode = cf.regionCode || "";
  const city = cf.city || "";
  const postalCode = cf.postalCode || "";
  const continent = cf.continent || "";
  const latitude = cf.latitude != null ? String(cf.latitude) : "";
  const longitude = cf.longitude != null ? String(cf.longitude) : "";
  const asnNumber = cf.asn ? Number(cf.asn) || 0 : 0;
  const asOrganization = cf.asOrganization || "";
  const asn = asnNumber ? "AS" + asnNumber + (asOrganization ? " " + asOrganization : "") : "";
  const tcpRtt = typeof cf.clientTcpRtt === "number" ? cf.clientTcpRtt : 0;
  const quicRtt = typeof cf.clientQuicRtt === "number" ? cf.clientQuicRtt : 0;
  let hostname = "";
  try {
    hostname = new URL(req.url).hostname;
  } catch (e) {
    hostname = "";
  }
  const isLocalDev = /^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)$/i.test(hostname);

  return {
    ip,
    version,
    location: [country, region, city].filter(Boolean).join(" · "),
    continent,
    country,
    region,
    regionCode,
    city,
    postalCode,
    metroCode: cf.metroCode || "",
    timezone: cf.timezone || "",
    latitude,
    longitude,
    asn,
    asnNumber,
    asOrganization,
    colo: cf.colo || "",
    httpProtocol: cf.httpProtocol || "",
    tlsVersion: cf.tlsVersion || "",
    tlsCipher: cf.tlsCipher || "",
    tcpRtt,
    quicRtt,
    edgeHandshakeRtt: tcpRtt,
    isLocalDev,
    geoHeader: [continent, country, region, city, longitude, latitude, postalCode, regionCode].join(","),
    serverTimeMs: Date.now(),
    requestHeaders: {
      userAgent: h.get("user-agent") || "",
      acceptLanguage: h.get("accept-language") || "",
      secChUa: h.get("sec-ch-ua") || "",
      secChUaPlatform: h.get("sec-ch-ua-platform") || "",
      secChUaMobile: h.get("sec-ch-ua-mobile") || "",
      acceptEncoding: h.get("accept-encoding") || "",
      dnt: h.get("dnt") || "",
      secGpc: h.get("sec-gpc") || "",
      via: h.get("via") || "",
      forwarded: h.get("forwarded") || "",
      referer: h.get("referer") || "",
    },
    timestamp: new Date().toISOString(),
  };
}

/* -------------------------------------------------------------------------- */
/* 终端文本报告（curl 根路径 / /text）                                          */
/* -------------------------------------------------------------------------- */

export function textReport(req) {
  const m = meInfo(req);
  let host = "";
  try {
    host = new URL(req.url).host;
  } catch (e) {
    host = "";
  }
  const lines = [
    host ? "叮当 × IP Test (" + host + ")" : "叮当 × IP Test",
    "----------------------------------------",
    "IP       : " + m.ip + " (" + m.version + ")",
    "Location : " + ([m.country, m.region, m.city].filter(Boolean).join(" · ") || "-"),
    "ASN      : " + (m.asn || "-"),
    "CF Edge  : " + (m.colo || "-"),
    "Protocol : " + (m.httpProtocol || "-") + " / " + (m.tlsVersion || "-"),
    "边缘 TCP RTT（CF 实测）  : " + m.tcpRtt + " ms",
    "Timezone : " + (m.timezone || "-"),
  ];
  return lines.join("\n") + "\n";
}

/* -------------------------------------------------------------------------- */
/* 通用 HTTP / IP 工具                                                         */
/* -------------------------------------------------------------------------- */

// 上游响应体积上限：流式读取，超限立即取消，避免大响应吃满内存
export async function readTextCapped(res, maxBytes) {
  const declared = Number(res.headers.get("content-length") || 0);
  if (declared > maxBytes) throw new Error("上游响应过大");
  if (!res.body) {
    const raw = await res.text();
    if (raw.length > maxBytes) throw new Error("上游响应过大");
    return raw;
  }
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxBytes) {
      try { await reader.cancel(); } catch (e) { /* 忽略 */ }
      throw new Error("上游响应过大");
    }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) { buf.set(c, offset); offset += c.length; }
  return new TextDecoder().decode(buf);
}

const FETCH_JSON_MAX_BYTES = 1024 * 1024;

export async function fetchJson(url, opts = {}, timeoutMs = 6000) {
  const { maxBytes = FETCH_JSON_MAX_BYTES, ...fetchOpts } = opts;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...fetchOpts,
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "user-agent": "dingdang-ip-test/1.0",
        accept: "application/json",
        ...(fetchOpts.headers || {}),
      },
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const raw = await readTextCapped(res, maxBytes);
    return JSON.parse(raw);
  } finally {
    clearTimeout(timer);
  }
}

export function isIp(value) {
  const s = String(value || "").trim();
  if (!s || s.length > 45 || /\s|%/.test(s)) return false;
  if (!s.includes(":")) {
    const parts = s.split(".");
    if (parts.length !== 4) return false;
    // 拒绝前导零（010.0.0.1 在不同解析器下含义不一）
    return parts.every((p) => /^(0|[1-9]\d{0,2})$/.test(p) && Number(p) <= 255);
  }
  // IPv6：至多一个 ::，每组 1-4 位十六进制，末尾可嵌 IPv4
  if ((s.match(/::/g) || []).length > 1) return false;
  const hasDouble = s.includes("::");
  let body = s;
  let v4Groups = 0;
  if (s.includes(".")) {
    const idx = s.lastIndexOf(":");
    if (idx === -1 || !isIp(s.slice(idx + 1))) return false;
    body = s.slice(0, idx);
    v4Groups = 2;
    if (body.endsWith(":")) body = body.slice(0, -1) + "::";
  }
  const sides = body.split("::");
  const groups = [];
  for (const side of sides) {
    if (!side) continue;
    for (const g of side.split(":")) {
      if (!/^[0-9a-fA-F]{1,4}$/.test(g)) return false;
      groups.push(g);
    }
  }
  const total = groups.length + v4Groups;
  return hasDouble ? total <= 7 : total === 8;
}

export function isDomain(value) {
  const s = String(value || "").trim().toLowerCase();
  if (!s || s.length > 253 || s.includes("..") || s.startsWith(".") || s.endsWith(".")) return false;
  return /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(s);
}

async function resolveHost(host) {
  const providers = [
    {
      accept: "application/dns-json",
      build: (h, isV6) =>
        "https://doh.pub/dns-query?name=" + encodeURIComponent(h) + "&type=" + (isV6 ? "AAAA" : "A"),
    },
    {
      accept: "application/json",
      build: (h, isV6) =>
        "https://dns.alidns.com/resolve?name=" + encodeURIComponent(h) + "&type=" + (isV6 ? "28" : "1"),
    },
    {
      accept: "application/dns-json",
      build: (h, isV6) =>
        "https://cloudflare-dns.com/dns-query?name=" + encodeURIComponent(h) + "&type=" + (isV6 ? "AAAA" : "A"),
    },
    {
      accept: "application/dns-json",
      build: (h, isV6) =>
        "https://dns.google/resolve?name=" + encodeURIComponent(h) + "&type=" + (isV6 ? "AAAA" : "A"),
    },
  ];

  for (const isV6 of [false, true]) {
    const wanted = isV6 ? 28 : 1;
    const resolved = await Promise.any(
      providers.map(async (provider) => {
        const data = await fetchJson(
          provider.build(host, isV6),
          { headers: { accept: provider.accept } },
          3000,
        );
        const answers = Array.isArray(data.Answer) ? data.Answer : [];
        const hit = answers.find((a) => a && Number(a.type) === wanted && a.data);
        if (!hit) throw new Error("no answer");
        return hit.data;
      }),
    ).catch(() => "");
    if (resolved) return resolved;
  }
  return "";
}

/* -------------------------------------------------------------------------- */
/* IP 体检聚合                                                                 */
/* -------------------------------------------------------------------------- */

const intelCache = new Map();
const intelInflight = new Map();
const INTEL_TTL = 600000;

function riskMeta(score) {
  const v = Math.max(0, Math.min(100, Number(score) || 0));
  if (v < 15) return { tone: "ultra", zh: "极度纯净", en: "Ultra Clean" };
  if (v < 25) return { tone: "clean", zh: "纯净", en: "Clean" };
  if (v < 40) return { tone: "neutral", zh: "中性", en: "Neutral" };
  if (v < 50) return { tone: "mild", zh: "轻度风险", en: "Low Risk" };
  if (v < 70) return { tone: "warn", zh: "中度风险", en: "Moderate Risk" };
  return { tone: "danger", zh: "极度风险", en: "Extreme Risk" };
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

// 主源 ipquery.io（HTTPS 免费，含 proxy/vpn/datacenter/mobile 标记）。
// 原 ip-api.com 免费版只有 HTTP（HTTPS 403）；ipwho.is 从 CF 共享出口实测 429
//（免费额度按出口 IP 计），故主源用 ipquery.io，失败回退 ip.sb。
function zhCountryName(code, fallback) {
  if (!code) return fallback || "";
  try {
    return new Intl.DisplayNames(["zh-CN"], { type: "region" }).of(code) || fallback || "";
  } catch (e) {
    return fallback || "";
  }
}

async function fetchPrimaryGeo(target, lang) {
  try {
    const d = await fetchJson("https://api.ipquery.io/" + encodeURIComponent(target), {}, 6500);
    const loc = d?.location || {};
    if (!d || !d.ip || !loc.country_code) throw new Error("ipquery.io 查询失败");
    const risk = d.risk || {};
    const isp = d.isp || {};
    return {
      country: lang === "en" ? loc.country || "" : zhCountryName(loc.country_code, loc.country),
      countryCode: loc.country_code || "",
      continent: "",
      region: "",
      regionName: loc.state || "",
      city: loc.city || "",
      zip: loc.zipcode || "",
      lat: loc.latitude,
      lon: loc.longitude,
      timezone: loc.timezone || "",
      isp: isp.isp || "",
      org: isp.org || "",
      as: isp.asn ? (isp.asn + " " + (isp.org || isp.isp || "")).trim() : "",
      asname: isp.org || "",
      reverse: "",
      proxy: Boolean(risk.is_proxy || risk.is_vpn),
      hosting: Boolean(risk.is_datacenter),
      mobile: Boolean(risk.is_mobile),
      ipTypeHint: risk.is_datacenter ? "hosting" : risk.is_mobile ? "mobile" : "residential",
      rir: "",
      query: d.ip,
      provider: "ipquery.io",
    };
  } catch (e) {
    const b = await fetchSecondaryGeo(target);
    return {
      country: lang === "en" ? b.country : zhCountryName(b.country_code, b.country),
      countryCode: b.country_code,
      continent: b.continent,
      region: b.region_code,
      regionName: b.region,
      city: b.city,
      zip: b.postal,
      lat: b.latitude,
      lon: b.longitude,
      timezone: b.timezone?.id || "",
      isp: b.connection?.isp || "",
      org: b.connection?.org || "",
      as: b.connection?.asn ? ("AS" + b.connection.asn + " " + (b.connection.org || "")).trim() : "",
      asname: b.connection?.org || "",
      reverse: "",
      proxy: null,
      hosting: false,
      mobile: false,
      ipTypeHint: "unknown",
      rir: "",
      query: target,
      provider: "ip.sb",
    };
  }
}

// 对照源 ip.sb（HTTPS 免费），归一化成原 ipwho.is 字段形状供 geoCompare 使用
async function fetchSecondaryGeo(target) {
  const d = await fetchJson("https://api.ip.sb/geoip/" + encodeURIComponent(target), {}, 6500);
  if (!d || !d.ip) throw new Error("ip.sb 查询失败");
  return {
    country: d.country || "",
    country_code: d.country_code || "",
    continent: d.continent_code || "",
    region: d.region || "",
    region_code: "",
    city: d.city || "",
    postal: "",
    latitude: d.latitude,
    longitude: d.longitude,
    timezone: { id: d.timezone || "" },
    connection: {
      asn: d.asn || 0,
      org: d.asn_organization || d.organization || "",
      isp: d.isp || d.organization || "",
      type: "",
      rir: "",
    },
  };
}

// 从 RDAP 取权威 CIDR（cidr0_cidrs；缺失时用 start/endAddress）
async function fetchRdapCidr(target) {
  if (!isIp(target)) return null;
  const endpoints = [
    "https://rdap.org/ip/" + encodeURIComponent(target),
    "https://rdap.arin.net/registry/ip/" + encodeURIComponent(target),
  ];
  for (const endpoint of endpoints) {
    try {
      const raw = await fetchJson(endpoint, { headers: { accept: "application/rdap+json, application/json" } }, 6000);
      if (!raw) continue;
      let cidr = "";
      if (Array.isArray(raw.cidr0_cidrs) && raw.cidr0_cidrs.length) {
        const c = raw.cidr0_cidrs[0] || {};
        const prefix = c.v4prefix || c.v6prefix;
        if (prefix && c.length != null) cidr = prefix + "/" + c.length;
      }
      if (!cidr && raw.startAddress && raw.endAddress) {
        cidr = raw.startAddress + " - " + raw.endAddress;
      }
      if (cidr) return { cidr, name: raw.name || "", handle: raw.handle || "" };
    } catch (e) {
      // 继续尝试下一个 RIR
    }
  }
  return null;
}

async function fetchIpInfo(target) {
  const d = await fetchJson("https://ipinfo.io/" + encodeURIComponent(target) + "/json", {}, 6500);
  if (!d || !d.ip) throw new Error("ipinfo.io 查询失败");
  return d;
}

// proxycheck.io 免费额度：1000 次/天，无需 Key；返回 risk / proxy / type / 网段
async function fetchProxyCheck(target) {
  const d = await fetchJson(
    "https://proxycheck.io/v2/" + encodeURIComponent(target) + "?risk=1&vpn=1&asn=1",
    {},
    6500,
  );
  if (!d || d.status !== "ok" || !d[target]) throw new Error("proxycheck.io 查询失败");
  return d[target];
}

// Scamalytics 公开查询页内嵌 "IP Fraud Risk API" JSON，含 score / risk / is_blacklisted_external
async function fetchScamalytics(target) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const res = await fetch("https://scamalytics.com/ip/" + encodeURIComponent(target), {
      signal: controller.signal,
      headers: {
        "user-agent": "Mozilla/5.0 (compatible; dingdang-ip-test/1.0)",
        accept: "text/html",
      },
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const html = await readTextCapped(res, 512 * 1024);
    const m = html.match(/"ip"\s*:\s*"[^"]+"\s*,\s*"score"\s*:\s*"(\d+)"\s*,\s*"risk"\s*:\s*"([^"]+)"([\s\S]{0,400}?\})/);
    if (!m) throw new Error("Scamalytics 评分不可用");
    const score = Number(m[1]);
    if (!Number.isFinite(score)) throw new Error("Scamalytics 评分无效");
    let obj = {};
    try {
      obj = JSON.parse(m[0].slice(m[0].indexOf("{"))) || {};
    } catch (e) {
      obj = {};
    }
    return {
      score,
      risk: m[2],
      isBlacklistedExternal: obj.is_blacklisted_external === true,
    };
  } finally {
    clearTimeout(timer);
  }
}

// IPPure ASN 人机流量比：GET /api/info/asn/botclass/{ASN}
// 握手：先无签名请求拿响应头 x-k（HMAC 密钥）与 x-t（服务端时间戳），
// 再对 "GET-{url}-{emptyBody}-{serverTime}" 做 HMAC-SHA256，带 x-k 与 "{serverTime}-{sig}" 重试。
async function fetchAsnBotClass(asnNumber) {
  if (!asnNumber) return null;
  const url = "https://api.123169.xyz/api/info/asn/botclass/" + encodeURIComponent(String(asnNumber));
  const headers = {
    "user-agent": "Mozilla/5.0 (compatible; dingdang-ip-test/1.0)",
    accept: "application/json",
  };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const init = await fetch(url, { signal: controller.signal, headers });
    const key = init.headers.get("x-k");
    const ts = init.headers.get("x-t");
    let res = init;
    if (key && ts) {
      const enc = new TextEncoder();
      const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
      const msg = ["GET", url, "", ts].join("-");
      const sigBuf = await crypto.subtle.sign("HMAC", k, enc.encode(msg));
      const sig = Array.from(new Uint8Array(sigBuf), (v) => v.toString(16).padStart(2, "0")).join("");
      res = await fetch(url, {
        signal: controller.signal,
        headers: { ...headers, "x-k": key, "x-t": ts + "-" + sig },
      });
    }
    if (!res.ok) throw new Error("HTTP " + res.status);
    const d = JSON.parse(await readTextCapped(res, 64 * 1024));
    if (!d || d.ok !== true || !d.data) return null;
    const human = Number(d.data.human);
    const bot = Number(d.data.bot);
    if (!Number.isFinite(human) || !Number.isFinite(bot)) return null;
    return {
      asn: "AS" + asnNumber,
      human: Math.round(human * 100) / 100,
      bot: Math.round(bot * 100) / 100,
      source: "IPPure ASN BotClass",
    };
  } finally {
    clearTimeout(timer);
  }
}

// 通过 DoH 检查主流邮件/威胁 DNSBL（Cloudflare Worker 不能直发 UDP 53，且 check.torproject.org 常超时）
const DNSBL_ZONES = [
  { name: "Spamhaus ZEN", zone: "zen.spamhaus.org", category: "spam", categoryEn: "Spam", categoryKey: "spam", mail: true },
  { name: "SpamCop", zone: "bl.spamcop.net", category: "spam", categoryEn: "Spam", categoryKey: "spam", mail: true },
  { name: "PSBL", zone: "psbl.surriel.com", category: "spam", categoryEn: "Spam", categoryKey: "spam", mail: true },
  { name: "Barracuda", zone: "b.barracudacentral.org", category: "spam", categoryEn: "Spam", categoryKey: "spam", mail: true },
  { name: "CBL", zone: "cbl.abuseat.org", category: "spam", categoryEn: "Spam", categoryKey: "spam", mail: true },
];

function reverseIpv4(ip) {
  return String(ip || "").split(".").reverse().join(".");
}

async function fetchDnsbl(ip, version) {
  if (version !== "IPv4") return null;
  const rev = reverseIpv4(ip);
  const resolvers = [
    (name) => "https://doh.pub/dns-query?name=" + encodeURIComponent(name) + "&type=A",
    (name) => "https://dns.alidns.com/resolve?name=" + encodeURIComponent(name) + "&type=A",
  ];
  const results = [];
  let okCount = 0;
  await Promise.allSettled(
    DNSBL_ZONES.map(async (z) => {
      const fqdn = rev + "." + z.zone;
      let restrictedRtt = null;
      for (const build of resolvers) {
        const t0 = Date.now();
        try {
          const d = await fetchJson(build(fqdn), { headers: { accept: "application/dns-json" } }, 4000);
          const rtt = Date.now() - t0;
          if (!d || typeof d.Status !== "number") continue;
          const answers = (d.Answer || []).map((a) => a.data).filter(Boolean);
          // DNSBL 命中只认 127.0.0.0/8 返回码；非 127 的应答（如停放域名泛解析）不算命中
          const codes = d.Status === 0 ? answers.filter((data) => /^127\./.test(String(data))) : [];
          // Spamhaus 127.255.255.252-255 是查询受限错误码（公共解析器/超量），不是命中，换解析器再试
          if (codes.some((data) => /^127\.255\.255\.25[2-5]$/.test(String(data)))) {
            restrictedRtt = rtt;
            continue;
          }
          // Spamhaus PBL（127.0.0.10/11）是动态/住宅段策略名单，不算垃圾邮件黑名单命中
          const hitCodes = codes.filter((data) => !(z.zone === "zen.spamhaus.org" && /^127\.0\.0\.1[01]$/.test(String(data))));
          const policy = hitCodes.length === 0 && codes.length > 0;
          const listed = hitCodes.length > 0;
          const code = listed ? hitCodes[0] : policy ? codes[0] : "";
          results.push({ ...z, query: fqdn, listed, code, policy, rtt, answers, error: "" });
          okCount += 1;
          return;
        } catch (e) {
          // 换下一个 DoH 解析器
        }
      }
      if (restrictedRtt !== null) {
        results.push({ ...z, query: fqdn, listed: false, code: "", policy: false, rtt: restrictedRtt, answers: [], error: "restricted" });
      } else {
        results.push({ ...z, query: fqdn, listed: false, code: "", policy: false, rtt: null, answers: [], error: "resolver unavailable" });
      }
    }),
  );
  results.sort((x, y) => DNSBL_ZONES.findIndex((z) => z.zone === x.zone) - DNSBL_ZONES.findIndex((z) => z.zone === y.zone));
  return okCount ? { checks: results, okCount, total: DNSBL_ZONES.length } : null;
}

// Tor 出口节点列表（github.com/SecOps-Institute/Tor-IP-Addresses，约 2300 条，整点缓存）
const TOR_LIST_URL = "https://raw.githubusercontent.com/SecOps-Institute/Tor-IP-Addresses/master/tor-exit-nodes.lst";
const TOR_TTL = 3600000;
let torCache = { t: 0, set: null };

async function fetchTorExit(ip) {
  if (!isIp(ip)) return null;
  try {
    if (!torCache.set || Date.now() - torCache.t > TOR_TTL) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6500);
      let text;
      try {
        const res = await fetch(TOR_LIST_URL, { signal: controller.signal, headers: { accept: "text/plain" } });
        if (!res.ok) throw new Error("HTTP " + res.status);
        text = await readTextCapped(res, 1024 * 1024);
      } finally {
        clearTimeout(timer);
      }
      const set = new Set(text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean));
      if (set.size < 100) throw new Error("Tor list too short");
      torCache = { t: Date.now(), set };
    }
    return torCache.set.has(ip);
  } catch (e) {
    return null;
  }
}

// ip.net.coffee 公开查询接口：返回 trust_score（0-100 可信度，越高越干净）
async function fetchNetCoffee(target) {
  const d = await fetchJson("https://ip.net.coffee/api/ip/lookup/" + encodeURIComponent(target), {}, 6500);
  if (!d || typeof d.trust_score !== "number") throw new Error("net.coffee 评分不可用");
  return {
    trustScore: Math.max(0, Math.min(100, Math.round(d.trust_score))),
    isDatacenter: d.is_datacenter === true,
    isProxy: d.is_proxy === true,
    isResidential: d.isResidential === true,
    abuserScore: d.abuser_score || "",
    cidrs: d.cidr || "",
  };
}

// IPPure 风控系数：GET /api/info/ip-risk/{ip}，走 x-k / x-t HMAC 握手
async function fetchIppureRisk(target) {
  const url = "https://api.123169.xyz/api/info/ip-risk/" + encodeURIComponent(target);
  const headers = {
    "user-agent": "Mozilla/5.0 (compatible; dingdang-ip-test/1.0)",
    accept: "application/json",
  };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const init = await fetch(url, { signal: controller.signal, headers });
    const key = init.headers.get("x-k");
    const ts = init.headers.get("x-t");
    let res = init;
    if (key && ts) {
      const enc = new TextEncoder();
      const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
      const msg = ["GET", url, "", ts].join("-");
      const sigBuf = await crypto.subtle.sign("HMAC", k, enc.encode(msg));
      const sig = Array.from(new Uint8Array(sigBuf), (v) => v.toString(16).padStart(2, "0")).join("");
      res = await fetch(url, {
        signal: controller.signal,
        headers: { ...headers, "x-k": key, "x-t": ts + "-" + sig },
      });
    }
    if (!res.ok) throw new Error("HTTP " + res.status);
    const d = JSON.parse(await readTextCapped(res, 64 * 1024));
    if (!d || d.ok !== true || !d.data || typeof d.data.risk_score !== "number") return null;
    return Math.max(0, Math.min(100, Math.round(d.data.risk_score)));
  } finally {
    clearTimeout(timer);
  }
}

// 中国大陆 IP 的国外库归属地挑选：主源常给首都（北京）默认城市/质心坐标，
// 多源里任一源给出具体非北京城市就以那一源的省/市/坐标为准；
// 城市非北京但坐标落在北京质心附近的，坐标是假的，丢弃不反查区县。
function pickCnGeo(countryCode, candidates) {
  if (countryCode !== "CN") return null;
  const usable = candidates.filter((c) => c && (c.city || c.region));
  if (!usable.length) return null;
  const isBeijing = (c) => /^(beijing|北京|北京市)$/i.test(String(c.city || "").trim());
  const nearCapitalCentroid = (c) =>
    Number.isFinite(Number(c.lat)) &&
    Number.isFinite(Number(c.lon)) &&
    Math.abs(Number(c.lat) - 39.9042) < 0.5 &&
    Math.abs(Number(c.lon) - 116.4074) < 0.5;
  const chosen =
    usable.find((c) => c.city && !isBeijing(c)) || usable.find((c) => c.city) || usable[0];
  if (!chosen.city || isBeijing(chosen)) return null; // 全源北京/无城市：保留原逻辑的城市级结果
  let { lat, lon } = chosen;
  if (nearCapitalCentroid(chosen)) {
    const sameCity = usable.find(
      (c) => c !== chosen && c.city === chosen.city && !nearCapitalCentroid(c),
    );
    lat = sameCity ? sameCity.lat : undefined;
    lon = sameCity ? sameCity.lon : undefined;
  }
  return { region: chosen.region || "", city: chosen.city || "", lat, lon };
}

function buildIntel(ip, lang, a, b, risk = {}) {
  const country = a?.country || b?.country || "";
  const countryCode = a?.countryCode || b?.country_code || "";
  const regionCode = a?.region || b?.region_code || "";
  const postalCode = a?.zip || b?.postal || "";
  const infoLoc = String(risk.ipinfo?.loc || "").split(",").map(Number);
  const cnGeo = pickCnGeo(countryCode, [
    a && { region: a.regionName, city: a.city, lat: a.lat, lon: a.lon },
    b && { region: b.region, city: b.city, lat: b.latitude, lon: b.longitude },
    risk.ipinfo && {
      region: risk.ipinfo.region,
      city: risk.ipinfo.city,
      lat: infoLoc[0],
      lon: infoLoc[1],
    },
    risk.proxycheck && {
      region: risk.proxycheck.region,
      city: risk.proxycheck.city,
      lat: risk.proxycheck.latitude,
      lon: risk.proxycheck.longitude,
    },
  ]);
  const region = cnGeo ? cnGeo.region : a?.regionName || b?.region || "";
  const city = cnGeo ? cnGeo.city : a?.city || b?.city || "";
  const latitude = Number(cnGeo ? cnGeo.lat : a?.lat ?? b?.latitude);
  const longitude = Number(cnGeo ? cnGeo.lon : a?.lon ?? b?.longitude);
  const lat = Number.isFinite(latitude) ? latitude : undefined;
  const lon = Number.isFinite(longitude) ? longitude : undefined;
  const timezone = a?.timezone || b?.timezone?.id || "";
  const isp = a?.isp || b?.connection?.isp || b?.connection?.org || "";
  const org = a?.org || b?.connection?.org || b?.connection?.isp || "";
  const asn =
    a?.as ||
    (b?.connection?.asn
      ? ("AS" + b.connection.asn + " " + (b.connection.org || b.connection.isp || "")).trim()
      : "");
  const asnNumber =
    Number(String(a?.as || "").match(/^AS(\d+)/)?.[1] || b?.connection?.asn || 0) || 0;
  const asOrganization = a?.asname || b?.connection?.org || b?.connection?.isp || "";
  const continent = a?.continent || b?.continent || "";
  const version = ip.includes(":") ? "IPv6" : "IPv4";

  // 主源可能限流/超时：用 ProxyCheck / Net.Coffee 的类型补全判定，
  // 不再因为单个免费 GeoIP 源抖动而凭空扣 30 分。
  const pcType = String(risk.proxycheck?.type || "").toLowerCase();
  const ncType = risk.netcoffee?.isDatacenter ? "hosting" : risk.netcoffee?.isResidential ? "residential" : "";
  let ipType = "unknown";
  if (a && a.ipTypeHint && a.ipTypeHint !== "unknown") {
    ipType = a.ipTypeHint;
  } else if (a && a.hosting) {
    ipType = "hosting";
  } else if (a && a.mobile) {
    ipType = "mobile";
  } else if (pcType.includes("hosting") || pcType.includes("datacenter") || ncType === "hosting") {
    ipType = "hosting";
  } else if (pcType.includes("residential") || pcType.includes("isp") || ncType === "residential" || b?.connection?.type === "isp") {
    ipType = "residential";
  }

  const scoreFactors = [];
  let score = 100;
  if (ipType === "hosting") {
    score -= 28;
    scoreFactors.push({ ok: false, textZh: "机房 / 托管 IP", textEn: "Datacenter / hosting IP", delta: -28 });
  } else if (ipType === "mobile") {
    score -= 8;
    scoreFactors.push({ ok: false, textZh: "移动网络出口", textEn: "Mobile network egress", delta: -8 });
  } else if (ipType === "residential") {
    scoreFactors.push({ ok: true, textZh: "住宅 / 普通宽带", textEn: "Residential / broadband", delta: 0 });
  } else {
    scoreFactors.push({ ok: true, textZh: "IP 类型未知（不扣分）", textEn: "IP type unknown (no deduction)", delta: 0 });
  }
  if (!a) {
    scoreFactors.push({ ok: true, textZh: "主源缺席，已由多源交叉补全", textEn: "Primary source unavailable, cross-checked via other sources", delta: 0 });
  }
  if (a && typeof a.proxy === "boolean") {
    if (a.proxy) {
      score -= 22;
      scoreFactors.push({ ok: false, textZh: "被标记为代理 / VPN", textEn: "Flagged as proxy / VPN", delta: -22 });
    } else {
      scoreFactors.push({ ok: true, textZh: "未见代理 / VPN 标记", textEn: "No proxy / VPN flag", delta: 0 });
    }
  }

  // 真实风控库参与打分：ProxyCheck 风险分 + Scamalytics 欺诈分，均按实测值扣分。
  // 数值型库分不放进 scoreFactors（避免把纯净度扣分混进欺诈值标签），
  // 原始分统一在下方「权威纯净度横向对比」表展示。
  const pc = risk.proxycheck;
  const sc = risk.scamalytics;
  let pcRisk = null;
  let scRisk = null;
  if (pc) {
    const raw = Number(pc.risk);
    pcRisk = Number.isFinite(raw) ? Math.max(0, Math.min(100, Math.round(raw))) : null;
    const proxyHit = String(pc.proxy || "").toLowerCase() === "yes";
    if (pcRisk !== null && pcRisk > 0) {
      score += -Math.round(pcRisk * 0.5);
    }
    if (proxyHit) {
      score -= 20;
      scoreFactors.push({ ok: false, textZh: "ProxyCheck 判定代理 / VPN", textEn: "ProxyCheck flagged proxy / VPN", delta: -20 });
    }
  }
  if (sc) {
    scRisk = Math.max(0, Math.min(100, Math.round(sc.score)));
    if (scRisk > 0) {
      score += -Math.round(scRisk * 0.5);
    }
  }
  score = Math.max(0, Math.min(100, score));
  const localRisk = 100 - score;
  const blendParts = [{ v: localRisk, w: 0.25 }];
  if (typeof risk.ippureRisk === "number") blendParts.push({ v: risk.ippureRisk, w: 0.6 });
  if (risk.botClass) blendParts.push({ v: risk.botClass.bot, w: 0.1 });
  const ncBlend = risk.netcoffee;
  if (ncBlend) blendParts.push({ v: 100 - ncBlend.trustScore, w: 0.05 });
  const blendWeight = blendParts.reduce((acc, p) => acc + p.w, 0);
  let riskScore = Math.round(blendParts.reduce((acc, p) => acc + p.v * p.w, 0) / blendWeight);
  if (risk.torExit === true) riskScore = Math.max(riskScore, 90);
  riskScore = Math.max(0, Math.min(100, riskScore));
  score = 100 - riskScore;

  // 评测风控库矩阵：只列真正返回的库，未接入/失败不伪装成安全
  const libraries = [];
  if (pc) {
    libraries.push({
      name: "ProxyCheck.io",
      nameEn: "ProxyCheck.io",
      ok: true,
      riskScore: pcRisk,
      riskLevel: pcRisk === null ? null : riskMeta(pcRisk),
      ipType: pc.type || "-",
      summaryZh: [pcRisk === null ? "风险分不可用" : `风险 ${pcRisk}%`, String(pc.proxy || "").toLowerCase() === "yes" ? "代理/VPN" : "未见代理标记", pc.range ? `网段 ${pc.range}` : ""].filter(Boolean).join(" · "),
      summaryEn: [pcRisk === null ? "risk unavailable" : `risk ${pcRisk}%`, String(pc.proxy || "").toLowerCase() === "yes" ? "proxy/VPN" : "no proxy flag", pc.range ? `range ${pc.range}` : ""].filter(Boolean).join(" · "),
    });
  }
  if (sc) {
    libraries.push({
      name: "Scamalytics",
      nameEn: "Scamalytics",
      ok: true,
      riskScore: scRisk,
      riskLevel: riskMeta(scRisk),
      ipType: sc.risk || "-",
      summaryZh: `欺诈分 ${scRisk} · ${sc.risk || "unknown"}${sc.isBlacklistedExternal ? " · 外部黑名单命中" : ""}`,
      summaryEn: `fraud score ${scRisk} · ${sc.risk || "unknown"}${sc.isBlacklistedExternal ? " · external blacklist hit" : ""}`,
    });
  }
  if (typeof risk.ippureRisk === "number") {
    libraries.push({
      name: "IPPure",
      nameEn: "IPPure",
      ok: true,
      riskScore: risk.ippureRisk,
      riskLevel: riskMeta(risk.ippureRisk),
      ipType: "-",
      summaryZh: `IPPure 系数 ${risk.ippureRisk}%`,
      summaryEn: `IPPure risk ${risk.ippureRisk}%`,
    });
  }
  const nc = risk.netcoffee;
  if (nc) {
    const ncRisk = 100 - nc.trustScore;
    libraries.push({
      name: "Net.Coffee",
      nameEn: "Net.Coffee",
      ok: true,
      riskScore: ncRisk,
      riskLevel: riskMeta(ncRisk),
      ipType: nc.isDatacenter ? "hosting" : nc.isResidential ? "residential" : "-",
      summaryZh: `可信度 ${nc.trustScore}/100（换算风险 ${ncRisk}%）${nc.isProxy ? " · 代理" : ""}${nc.abuserScore ? ` · 滥用 ${nc.abuserScore}` : ""}`,
      summaryEn: `trust ${nc.trustScore}/100 (risk ${ncRisk}%)${nc.isProxy ? " · proxy" : ""}${nc.abuserScore ? ` · abuser ${nc.abuserScore}` : ""}`,
    });
  }
  const dnsblChecks = risk.dnsbl?.checks || [];
  const dnsblOk = dnsblChecks.filter((c) => !c.error).length;
  const mailHitCount = dnsblChecks.filter((c) => c.listed && c.mail).length;
  const threatHitCount = dnsblChecks.filter((c) => c.listed).length;
  const securityFlags = {
    datacenter: a && a.ipTypeHint ? (a.ipTypeHint === "unknown" ? null : a.ipTypeHint === "hosting") : null,
    abuser: sc ? sc.isBlacklistedExternal : null,
    bot: scRisk !== null ? scRisk >= 50 : null,
    tor: risk.torExit === true ? true : risk.torExit === false ? (pc ? String(pc.type || "").toLowerCase().includes("tor") : false) : null,
  };
  const checkedLibraries = libraries.length;
  const checkedBlacklists = dnsblOk + (sc ? 1 : 0);

  const sources = [];
  if (a) {
    sources.push({
      provider: a.provider || "ipquery.io",
      country: a.country,
      countryCode: a.countryCode,
      region: a.regionName,
      city: a.city,
      isp: a.isp,
      latitude: Number.isFinite(Number(a.lat)) ? Number(a.lat) : undefined,
      longitude: Number.isFinite(Number(a.lon)) ? Number(a.lon) : undefined,
    });
  }
  if (b) {
    sources.push({
      provider: "ip.sb",
      country: b.country,
      countryCode: b.country_code,
      region: b.region,
      city: b.city,
      isp: b.connection?.isp || b.connection?.org || "",
      latitude: Number.isFinite(Number(b.latitude)) ? Number(b.latitude) : undefined,
      longitude: Number.isFinite(Number(b.longitude)) ? Number(b.longitude) : undefined,
    });
  }
  if (risk.ipinfo) {
    const info = risk.ipinfo;
    const [infoLat, infoLon] = String(info.loc || "").split(",").map(Number);
    sources.push({
      provider: "ipinfo.io",
      country: info.country || "",
      countryCode: info.country || "",
      region: info.region || "",
      city: info.city || "",
      isp: info.org || "",
      latitude: Number.isFinite(infoLat) ? infoLat : undefined,
      longitude: Number.isFinite(infoLon) ? infoLon : undefined,
    });
  }
  if (risk.proxycheck) {
    const pc = risk.proxycheck;
    sources.push({
      provider: "proxycheck.io",
      country: pc.country || "",
      countryCode: pc.isocode || "",
      region: pc.region || "",
      city: pc.city || "",
      isp: pc.provider || "",
      latitude: Number.isFinite(Number(pc.latitude)) ? Number(pc.latitude) : undefined,
      longitude: Number.isFinite(Number(pc.longitude)) ? Number(pc.longitude) : undefined,
    });
  }
  let maxDistanceKm = 0;
  const coords = [];
  if (a && Number.isFinite(Number(a.lat)) && Number.isFinite(Number(a.lon))) coords.push([Number(a.lat), Number(a.lon)]);
  if (b && Number.isFinite(Number(b.latitude)) && Number.isFinite(Number(b.longitude))) coords.push([Number(b.latitude), Number(b.longitude)]);
  if (risk.ipinfo && Number.isFinite(Number(String(risk.ipinfo.loc || "").split(",")[0])) && Number.isFinite(Number(String(risk.ipinfo.loc || "").split(",")[1]))) {
    const [la, lo] = String(risk.ipinfo.loc).split(",").map(Number);
    coords.push([la, lo]);
  }
  if (risk.proxycheck && Number.isFinite(Number(risk.proxycheck.latitude)) && Number.isFinite(Number(risk.proxycheck.longitude))) {
    coords.push([Number(risk.proxycheck.latitude), Number(risk.proxycheck.longitude)]);
  }
  for (let i = 0; i < coords.length; i++) {
    for (let j = i + 1; j < coords.length; j++) {
      const d = haversineKm(coords[i][0], coords[i][1], coords[j][0], coords[j][1]);
      if (Number.isFinite(d)) maxDistanceKm = Math.max(maxDistanceKm, Math.round(d));
    }
  }

  const isCn = countryCode === "CN";
  const ipTypeLabelZh =
    ipType === "hosting"
      ? "机房 / 托管"
      : ipType === "mobile"
        ? "移动网络"
        : ipType === "unknown"
          ? "未知（缺少多库标记）"
          : "住宅 / 普通宽带";
  const ipTypeLabelEn =
    ipType === "hosting"
      ? "Datacenter / hosting"
      : ipType === "mobile"
        ? "Mobile network"
        : ipType === "unknown"
          ? "Unknown (no multi-DB flags)"
          : "Residential / broadband";

  return {
    ok: true,
    ip,
    version,
    country,
    countryCode,
    region,
    regionCode,
    city,
    postalCode,
    continent,
    latitude: Number.isFinite(latitude) ? String(latitude) : "",
    longitude: Number.isFinite(longitude) ? String(longitude) : "",
    lat,
    lon,
    location: [country, region, city].filter(Boolean).join(" · "),
    timezone,
    asn,
    asnNumber,
    asOrganization,
    isp,
    org,
    reverse: a?.reverse || "",
    ipType,
    score,
    scoreFactors,
    source: a ? (a.provider || "ipquery.io") : "ip.sb",
    trafficMix: risk.botClass || null,
    origin: {
      registeredCountry: countryCode,
      registeredCountryZh: a?.country || b?.country || "",
      registeredCountryEn: b?.country || a?.country || "",
      usageCountry: countryCode,
      rir: a?.rir || risk.ipwho?.connection?.rir || "",
      rirFull: a?.rir || risk.ipwho?.connection?.rir || "",
      netname: asOrganization || org || isp,
      ipRange: risk.proxycheck?.range || risk.rdap?.cidr || "",
      isNative: true,
      isBroadcast: false,
    },
    nq: {
      riskScore,
      riskLevel: riskMeta(riskScore),
      libraries,
      securityFlags,
      blacklistSummary: {
        listedCount: dnsblOk ? threatHitCount + (sc?.isBlacklistedExternal ? 1 : 0) : (sc ? (sc.isBlacklistedExternal ? 1 : 0) : null),
        mailCount: dnsblOk ? mailHitCount : null,
        total: checkedBlacklists,
        checked: checkedBlacklists,
      },
      extBlacklists: [],
      ipTypeConsensus: {
        summaryZh:
          "出口类型判定：" + ipTypeLabelZh + (a?.proxy || String(pc?.proxy || "").toLowerCase() === "yes" ? "（同时带代理 / VPN 标记）" : ""),
        summaryEn:
          "Egress type: " + ipTypeLabelEn + (a?.proxy || String(pc?.proxy || "").toLowerCase() === "yes" ? " (also flagged as proxy / VPN)" : ""),
      },
    },
    dnsbl: risk.dnsbl
      ? { applicable: true, checks: dnsblChecks, listedCount: threatHitCount, mailCount: mailHitCount, total: DNSBL_ZONES.length }
      : { applicable: false, checks: [], listedCount: 0, mailCount: 0, total: 0 },
    dataCoverage: {
      geoSources: sources.length,
      riskLibraries: checkedLibraries,
      blacklistChecks: checkedBlacklists,
    },
    geoCompare: {
      sources,
      maxDistanceKm,
      consensusCountry: countryCode,
      googleCnRisk: {
        level: isCn ? "cn" : "clean",
        titleZh: isCn ? "中国大陆直连 IP" : "Google / YouTube 未见送中特征",
        titleEn: isCn ? "Mainland China Direct" : "Google / YouTube Geo Clean",
        summaryZh: isCn ? "出口位于中国大陆，Google / YouTube 通常会按 CN 地区处理" : "国际主流 IP 库定位一致",
        summaryEn: isCn
          ? "Egress is in mainland China; Google / YouTube may treat it as CN"
          : "International IP databases agree on the location",
      },
    },
    bgp: { ok: false },
  };
}

export async function intel(target, lang = "zh") {
  let query = String(target || "").trim();
  if (!query) throw new Error("缺少 target");
  let directA = null;

  if (!isIp(query)) {
    if (!isDomain(query)) throw new Error("无效的 IP 或域名");
    const resolved = await resolveHost(query);
    if (resolved) {
      query = resolved;
    } else {
      // DoH 全部不可用时，交给主源直接解析域名（其 query 为解析后的 IP）
      try {
        directA = await fetchPrimaryGeo(query, lang);
      } catch (e) {
        directA = null;
      }
      if (directA && isIp(directA.query)) {
        query = directA.query;
      } else {
        throw new Error("域名解析失败");
      }
    }
  }

  const cacheKey = query + ":" + (lang === "en" ? "en" : "zh");
  const hit = intelCache.get(cacheKey);
  if (hit && Date.now() - hit.t < INTEL_TTL) return hit.data;

  // 并发同目标只扇出一份（单次 intel 约 11 个上游子请求）
  let job = intelInflight.get(cacheKey);
  if (!job) {
    job = intelUncached(query, lang, directA, cacheKey).finally(() => intelInflight.delete(cacheKey));
    intelInflight.set(cacheKey, job);
  }
  return job;
}

async function intelUncached(query, lang, directA, cacheKey) {
const [aRes, bRes, infoRes, pcRes, scRes, rdapRes, dnsblRes, torRes, ncRes, ippureRes] = await Promise.allSettled([
  directA ? Promise.resolve(directA) : fetchPrimaryGeo(query, lang),
  fetchSecondaryGeo(query),
  fetchIpInfo(query),
  fetchProxyCheck(query),
  fetchScamalytics(query),
  fetchRdapCidr(query),
  fetchDnsbl(query, isIp(query) && query.includes(":") ? "IPv6" : "IPv4"),
  fetchTorExit(query),
  fetchNetCoffee(query),
  fetchIppureRisk(query),
]);
const settled = (r) => (r.status === "fulfilled" ? r.value : null);
const a = settled(aRes);
const b = settled(bRes);
if (!a && !b) {
  const msg =
    (aRes.status === "rejected" && aRes.reason && aRes.reason.message) ||
    (bRes.status === "rejected" && bRes.reason && bRes.reason.message) ||
    "查询失败";
  throw new Error(msg);
}

const asnNumber =
  Number(String(a?.as || "").match(/^AS(\d+)/)?.[1] || b?.connection?.asn || 0) || 0;
const risk = {
  ipinfo: settled(infoRes),
  proxycheck: settled(pcRes),
  scamalytics: settled(scRes),
  ipwho: b,
  rdap: settled(rdapRes),
  dnsbl: settled(dnsblRes),
  torExit: settled(torRes),
  netcoffee: settled(ncRes),
  ippureRisk: settled(ippureRes),
  botClass: null,
};
if (asnNumber) {
  risk.botClass = await fetchAsnBotClass(asnNumber).catch(() => null);
}
const data = buildIntel(query, lang, a, b, risk);
if (intelCache.size >= 500) {
  const oldest = intelCache.keys().next().value;
  if (oldest) intelCache.delete(oldest);
}
intelCache.set(cacheKey, { t: Date.now(), data });
return data;
}

// 轻量坐标查询：只取 ipquery.io + ip.sb，供真实地址生成等只需要坐标/城市/国家的场景使用。
// 不等待限流、信誉分、RDAP 等慢源，避免把整条接口拖到 6 秒以上。
export async function intelCoords(target, lang = "zh") {
  let query = String(target || "").trim();
  if (!query) throw new Error("缺少 target");
  let directA = null;

  if (!isIp(query)) {
    if (!isDomain(query)) throw new Error("无效的 IP 或域名");
    const resolved = await resolveHost(query);
    if (resolved) {
      query = resolved;
    } else {
      try {
        directA = await fetchPrimaryGeo(query, lang);
      } catch (e) {
        directA = null;
      }
      if (directA && isIp(directA.query)) {
        query = directA.query;
      } else {
        throw new Error("域名解析失败");
      }
    }
  }

  const [aRes, bRes] = await Promise.allSettled([
    directA ? Promise.resolve(directA) : fetchPrimaryGeo(query, lang),
    fetchSecondaryGeo(query),
  ]);
  const a = aRes.status === "fulfilled" ? aRes.value : null;
  const b = bRes.status === "fulfilled" ? bRes.value : null;
  if (!a && !b) {
    const msg =
      (aRes.status === "rejected" && aRes.reason && aRes.reason.message) ||
      (bRes.status === "rejected" && bRes.reason && bRes.reason.message) ||
      "查询失败";
    throw new Error(msg);
  }

  const cnGeo = pickCnGeo(a?.countryCode || b?.country_code || "", [
    a && { region: a.regionName, city: a.city, lat: a.lat, lon: a.lon },
    b && { region: b.region, city: b.city, lat: b.latitude, lon: b.longitude },
  ]);
  const latitude = Number(cnGeo ? cnGeo.lat : a?.lat ?? b?.latitude);
  const longitude = Number(cnGeo ? cnGeo.lon : a?.lon ?? b?.longitude);
  const lat = Number.isFinite(latitude) ? latitude : undefined;
  const lon = Number.isFinite(longitude) ? longitude : undefined;
  return {
    ip: query,
    query,
    country: a?.country || b?.country || "",
    countryCode: a?.countryCode || b?.country_code || "",
    region: cnGeo ? cnGeo.region : a?.regionName || b?.region || "",
    regionCode: a?.region || b?.region_code || "",
    city: cnGeo ? cnGeo.city : a?.city || b?.city || "",
    postalCode: a?.zip || b?.postal || "",
    latitude: Number.isFinite(latitude) ? String(latitude) : "",
    longitude: Number.isFinite(longitude) ? String(longitude) : "",
    lat,
    lon,
    timezone: a?.timezone || b?.timezone?.id || "",
    isp: a?.isp || b?.connection?.isp || b?.connection?.org || "",
    org: a?.org || b?.connection?.org || b?.connection?.isp || "",
    asn:
      a?.as ||
      (b?.connection?.asn
        ? ("AS" + b.connection.asn + " " + (b.connection.org || b.connection.isp || "")).trim()
        : ""),
    asname: a?.asname || "",
    source: a ? (a.provider || "ipquery.io") : "ip.sb",
  };
}
