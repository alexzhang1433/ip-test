// Check Socks5 核心逻辑（Pages Functions 与本地测试共用，不直接依赖 cloudflare:sockets）
// 流程参考 cmliu/CF-Workers-CheckSocks5：
//   1. 解析 socks5://[user:pass@]host:port（缺省端口 1080，支持 IPv4 / 域名 / 方括号 IPv6）
//   2. 通过注入的 TCP connect 与代理完成 SOCKS5 握手（无认证或用户名/密码认证），CONNECT 到 www.iplocate.io:443
//   3. 在隧道内用内置的 TLS 1.3 客户端完成握手，GET /api/lookup 读取出口 IP、地区、ASN 与风控标签
// 只使用 WebCrypto 与标准流接口，便于在 Workers 与 Node 中直接测试。

const CHECK_TIMEOUT_MS = 12000;
const CONNECT_TIMEOUT_MS = 9999;
const READ_TIMEOUT_MS = 8000;
const MAX_RESPONSE_BYTES = 96 * 1024;
const DEFAULT_SOCKS5_PORT = 1080;
const CHECK_TARGET_HOST = "www.iplocate.io";
const CHECK_TARGET_PORT = 443;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/* -------------------------------------------------------------------------- */
/* 基础工具                                                                   */
/* -------------------------------------------------------------------------- */

function toBytes(data) {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  return new Uint8Array(data || 0);
}

function concatBytes(...chunks) {
  const list = chunks.filter((c) => c && c.length).map(toBytes);
  const total = list.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of list) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function u16(value) {
  return new Uint8Array([(value >> 8) & 0xff, value & 0xff]);
}

function u24(value) {
  return new Uint8Array([(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff]);
}

function readU16(buf, offset) {
  return (buf[offset] << 8) | buf[offset + 1];
}

function readU24(buf, offset) {
  return (buf[offset] << 16) | (buf[offset + 1] << 8) | buf[offset + 2];
}

function constantTimeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function stripIPv6Brackets(hostname = "") {
  const host = String(hostname || "").trim();
  return host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;
}

async function withTimeout(promise, timeoutMs, message) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/* -------------------------------------------------------------------------- */
/* 代理地址解析                                                               */
/* -------------------------------------------------------------------------- */

export function parseSocks5Address(input) {
  let text = String(input || "").trim();
  if (!text) throw new Error("代理地址不能为空");

  const schemeMatch = text.match(/^([a-z][a-z0-9+.-]*):\/\//i);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    if (scheme !== "socks5" && scheme !== "socks5h" && scheme !== "socks") {
      throw new Error(`只支持 socks5://（或 socks://）代理（收到 ${scheme}://）`);
    }
    text = text.slice(schemeMatch[0].length);
  }
  text = text.split("#")[0].trim();

  const atIndex = text.lastIndexOf("@");
  let authPart = "";
  let hostPart = text;
  if (atIndex !== -1) {
    authPart = text.slice(0, atIndex);
    hostPart = text.slice(atIndex + 1);
  }

  let username = null;
  let password = null;
  if (authPart) {
    if (authPart.includes(":")) {
      const colonIndex = authPart.indexOf(":");
      username = safeDecode(authPart.slice(0, colonIndex));
      password = safeDecode(authPart.slice(colonIndex + 1));
    } else {
      // 兼容 base64(user:pass) 写法
      let decoded = "";
      try {
        decoded = atob(authPart);
      } catch {
        decoded = "";
      }
      if (!decoded.includes(":")) throw new Error("代理认证格式应为 username:password");
      const colonIndex = decoded.indexOf(":");
      username = decoded.slice(0, colonIndex);
      password = decoded.slice(colonIndex + 1);
    }
  }

  hostPart = hostPart.split("/")[0].trim();
  let hostname = "";
  let port = DEFAULT_SOCKS5_PORT;
  if (hostPart.startsWith("[")) {
    const closeIndex = hostPart.indexOf("]");
    if (closeIndex === -1) throw new Error("IPv6 地址缺少右括号");
    hostname = hostPart.slice(1, closeIndex);
    const rest = hostPart.slice(closeIndex + 1);
    if (rest.startsWith(":")) port = Number(rest.slice(1));
  } else {
    const colonCount = (hostPart.match(/:/g) || []).length;
    if (colonCount === 1) {
      const separator = hostPart.lastIndexOf(":");
      hostname = hostPart.slice(0, separator);
      port = Number(hostPart.slice(separator + 1));
    } else if (colonCount === 0) {
      hostname = hostPart;
    } else {
      throw new Error("IPv6 地址需用方括号包裹，例如 [2001:db8::1]:1080");
    }
  }

  hostname = safeDecode(hostname.trim());
  if (!hostname) throw new Error("缺少代理主机名");
  if (/\s/.test(hostname)) throw new Error("代理主机名包含空白字符");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("端口需为 1–65535");

  return { type: "socks5", username, password, hostname, port };
}

// 回显用打码 authority：密码永不出现在响应里
export function formatMaskedAuthority(proxy) {
  const host = proxy.hostname.includes(":") ? `[${proxy.hostname}]` : proxy.hostname;
  const auth = proxy.username !== null && proxy.password !== null ? `${proxy.username}:***@` : "";
  return `${auth}${host}:${proxy.port}`;
}

function ipv4Octets(value) {
  const parts = String(value || "").split(".");
  if (parts.length !== 4) return null;
  if (!parts.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255)) return null;
  return parts.map(Number);
}

function isPrivateIpv4(o) {
  const [a, b] = o;
  return (
    a === 0 || a === 10 || a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && o[2] <= 2) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 198 && b === 51 && o[2] === 100) ||
    (a === 203 && b === 0 && o[2] === 113) ||
    a >= 224
  );
}

function expandIpv6(value) {
  let body = String(value || "").toLowerCase();
  if (body.includes(".")) {
    const idx = body.lastIndexOf(":");
    const o = ipv4Octets(body.slice(idx + 1));
    if (!o) return null;
    const hi = ((o[0] << 8) | o[1]).toString(16);
    const lo = ((o[2] << 8) | o[3]).toString(16);
    body = body.slice(0, idx + 1) + hi + ":" + lo;
  }
  const sides = body.split("::");
  if (sides.length > 2) return null;
  const parse = (side) => (side ? side.split(":").map((g) => parseInt(g, 16)) : []);
  const left = parse(sides[0]);
  const right = sides.length === 2 ? parse(sides[1]) : [];
  if ([...left, ...right].some((g) => !Number.isFinite(g) || g > 0xffff)) return null;
  if (sides.length === 1) return left.length === 8 ? left : null;
  const fill = 8 - left.length - right.length;
  if (fill < 1) return null;
  return [...left, ...Array(fill).fill(0), ...right];
}

// 私网 / 回环 / 链路本地 / CGNAT / 文档保留 / 组播等一律不连，防把本站当内网探针
export function isPrivateHost(hostname) {
  const host = stripIPv6Brackets(String(hostname || "").trim().toLowerCase().replace(/\.$/, ""));
  if (!host) return true;
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".home.arpa")) return true;
  const o = ipv4Octets(host);
  if (o) return isPrivateIpv4(o);
  if (host.includes(":")) {
    const g = expandIpv6(host);
    if (!g) return true;
    if (g.every((x) => x === 0)) return true; // ::
    if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return true; // ::1
    if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) {
      return isPrivateIpv4([g[6] >> 8, g[6] & 0xff, g[7] >> 8, g[7] & 0xff]); // ::ffff:a.b.c.d
    }
    if ((g[0] & 0xfe00) === 0xfc00) return true; // fc00::/7
    if ((g[0] & 0xffc0) === 0xfe80) return true; // fe80::/10
    if ((g[0] & 0xff00) === 0xff00) return true; // ff00::/8
    if (g[0] === 0x2001 && g[1] === 0x0db8) return true; // 2001:db8::/32
    if (g[0] === 0x0100 && (g[1] & 0xffc0) === 0) return true; // 100::/64 丢弃段近似
    return false;
  }
  return false;
}

function privateHostError() {
  const err = new Error("代理主机为私网/保留地址，已拦截");
  err.status = 400;
  return err;
}

/* -------------------------------------------------------------------------- */
/* SOCKS5 握手（RFC 1928 + RFC 1929）                                          */
/* -------------------------------------------------------------------------- */

const SOCKS5_REPLY_ERRORS = {
  0x01: "代理返回一般性失败",
  0x02: "代理规则不允许该连接",
  0x03: "网络不可达",
  0x04: "主机不可达",
  0x05: "连接被拒绝",
  0x06: "TTL 过期",
  0x07: "代理不支持 CONNECT 命令",
  0x08: "代理不支持该地址类型",
};

async function readExact(reader, buffer, need) {
  // 从 reader 读取直到 buffer 至少 need 字节；返回新 buffer
  let buf = buffer;
  while (buf.length < need) {
    const result = await withTimeout(reader.read(), CONNECT_TIMEOUT_MS, "SOCKS5 握手响应超时");
    if (result.done) throw new Error("SOCKS5 代理提前关闭了连接");
    buf = concatBytes(buf, toBytes(result.value));
  }
  return buf;
}

async function socks5Connect(connectFn, proxy, targetHost, targetPort) {
  const socket = connectFn({ hostname: stripIPv6Brackets(proxy.hostname), port: proxy.port });
  const writer = socket.writable.getWriter();
  const reader = socket.readable.getReader();
  try {
    await withTimeout(socket.opened, CONNECT_TIMEOUT_MS, "连接 SOCKS5 代理超时");

    // 1. 问候：支持无认证，带凭据时追加用户名/密码认证
    const hasAuth = proxy.username !== null && proxy.password !== null;
    const methods = hasAuth ? new Uint8Array([0x05, 0x02, 0x00, 0x02]) : new Uint8Array([0x05, 0x01, 0x00]);
    await writer.write(methods);

    let buffer = new Uint8Array(0);
    buffer = await readExact(reader, buffer, 2);
    if (buffer[0] !== 0x05) throw new Error("目标不是 SOCKS5 代理（版本标识不匹配）");
    const selectedMethod = buffer[1];
    buffer = buffer.slice(2);

    if (selectedMethod === 0xff) {
      throw new Error(hasAuth ? "SOCKS5 代理拒绝了提供的认证方式" : "SOCKS5 代理要求用户名/密码认证");
    }
    if (selectedMethod === 0x02) {
      if (!hasAuth) throw new Error("SOCKS5 代理要求用户名/密码认证");
      const userBytes = encoder.encode(proxy.username);
      const passBytes = encoder.encode(proxy.password);
      if (userBytes.length > 255 || passBytes.length > 255) throw new Error("SOCKS5 用户名或密码过长");
      await writer.write(new Uint8Array([0x01, userBytes.length, ...userBytes, passBytes.length, ...passBytes]));
      buffer = await readExact(reader, buffer, 2);
      if (buffer[1] !== 0x00) throw new Error("SOCKS5 用户名/密码认证失败");
      buffer = buffer.slice(2);
    } else if (selectedMethod !== 0x00) {
      throw new Error(`SOCKS5 代理选择了不支持的认证方式：0x${selectedMethod.toString(16)}`);
    }

    // 2. CONNECT：目标用域名地址类型（ATYP=0x03），由代理解析
    const hostBytes = encoder.encode(targetHost);
    if (hostBytes.length > 255) throw new Error("目标主机名过长");
    const connectPacket = concatBytes(
      new Uint8Array([0x05, 0x01, 0x00, 0x03, hostBytes.length]),
      hostBytes,
      u16(targetPort),
    );
    await writer.write(connectPacket);

    // 3. 读取 CONNECT 响应（VER REP RSV ATYP BND.ADDR BND.PORT），可能分片到达
    buffer = await readExact(reader, buffer, 4);
    if (buffer[0] !== 0x05) throw new Error("SOCKS5 CONNECT 响应格式错误");
    const reply = buffer[1];
    if (reply !== 0x00) {
      const reason = SOCKS5_REPLY_ERRORS[reply] || `错误码 0x${reply.toString(16)}`;
      throw new Error(`SOCKS5 连接目标失败：${reason}`);
    }
    const atyp = buffer[3];
    let addrLen = 0;
    if (atyp === 0x01) addrLen = 4;
    else if (atyp === 0x04) addrLen = 16;
    else if (atyp === 0x03) {
      buffer = await readExact(reader, buffer, 5);
      addrLen = 1 + buffer[4];
    } else {
      throw new Error("SOCKS5 CONNECT 响应包含未知地址类型");
    }
    buffer = await readExact(reader, buffer, 4 + addrLen + 2);

    writer.releaseLock();
    reader.releaseLock();
    return socket;
  } catch (error) {
    try { writer.releaseLock(); } catch {}
    try { reader.releaseLock(); } catch {}
    try { socket.close(); } catch {}
    throw error;
  }
}

/* -------------------------------------------------------------------------- */
/* TLS 1.3 客户端（仅用于在 SOCKS5 隧道内访问 HTTPS 检测接口）                 */
/* 说明：Workers 的 socket.startTls() 只能校验 connect 时的主机名，无法对       */
/* 隧道内的目标域名做 SNI/校验，因此这里自行实现 TLS 1.3 握手与记录层。          */
/* 握手完整性由 server Finished 校验保证；证书链不做强制校验（仅用于探测）。      */
/* -------------------------------------------------------------------------- */

const TLS_RECORD_CCS = 0x14;
const TLS_RECORD_ALERT = 0x15;
const TLS_RECORD_HANDSHAKE = 0x16;
const TLS_RECORD_APPDATA = 0x17;

const HS_CLIENT_HELLO = 0x01;
const HS_SERVER_HELLO = 0x02;
const HS_ENCRYPTED_EXTENSIONS = 0x08;
const HS_CERTIFICATE = 0x0b;
const HS_CERTIFICATE_VERIFY = 0x0f;
const HS_FINISHED = 0x14;
const HS_NEW_SESSION_TICKET = 0x04;

const GROUP_X25519 = 0x001d;
const GROUP_SECP256R1 = 0x0017;

const CIPHER_SUITES = {
  0x1301: { name: "TLS_AES_128_GCM_SHA256", hash: "SHA-256", hashLen: 32, keyLen: 16 },
  0x1302: { name: "TLS_AES_256_GCM_SHA384", hash: "SHA-384", hashLen: 48, keyLen: 32 },
};

const SIG_ALGS = [
  0x0403, // ecdsa_secp256r1_sha256
  0x0503, // ecdsa_secp384r1_sha384
  0x0603, // ecdsa_secp521r1_sha512
  0x0401, // rsa_pkcs1_sha256
  0x0501, // rsa_pkcs1_sha384
  0x0601, // rsa_pkcs1_sha512
  0x0804, // rsa_pss_rsae_sha256
  0x0805, // rsa_pss_rsae_sha384
  0x0806, // rsa_pss_rsae_sha512
  0x0807, // ed25519
  0x0808, // ed448
];

const TLS_ALERTS = {
  0: "close_notify",
  10: "unexpected_message",
  20: "bad_record_mac",
  40: "handshake_failure",
  42: "bad_certificate",
  43: "unsupported_certificate",
  44: "certificate_revoked",
  45: "certificate_expired",
  46: "certificate_unknown",
  47: "illegal_parameter",
  48: "unknown_ca",
  50: "decode_error",
  51: "decrypt_error",
  70: "protocol_version",
  71: "insufficient_security",
  80: "internal_error",
  86: "inappropriate_fallback",
  109: "missing_extension",
  112: "unrecognized_name",
  116: "certificate_required",
  120: "no_application_protocol",
};

function describeTlsAlert(data) {
  if (!data || !data.length) return "unknown";
  const desc = data.length >= 2 ? data[1] : data[0];
  return TLS_ALERTS[desc] || `0x${desc.toString(16)}`;
}

async function sha(hash, data) {
  return new Uint8Array(await crypto.subtle.digest(hash, data));
}

async function hmac(hash, key, data) {
  const cryptoKey = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, data));
}

async function hkdfExpand(hash, prk, info, length) {
  const hashLen = hash === "SHA-384" ? 48 : 32;
  let output = new Uint8Array(0);
  let block = new Uint8Array(0);
  for (let i = 1; output.length < length; i++) {
    block = await hmac(hash, prk, concatBytes(block, info, new Uint8Array([i])));
    output = concatBytes(output, block);
    if (i > 255) throw new Error("HKDF 扩展次数超出限制");
  }
  return output.slice(0, length);
}

async function hkdfExpandLabel(hash, secret, label, context, length) {
  const labelBytes = encoder.encode("tls13 " + label);
  const info = concatBytes(
    u16(length),
    new Uint8Array([labelBytes.length]),
    labelBytes,
    new Uint8Array([context.length]),
    context,
  );
  return hkdfExpand(hash, secret, info, length);
}

async function aesGcmSeal(key, nonce, plaintext, aad) {
  const cryptoKey = await crypto.subtle.importKey("raw", key, "AES-GCM", false, ["encrypt"]);
  return new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce, additionalData: aad, tagLength: 128 }, cryptoKey, plaintext),
  );
}

async function aesGcmOpen(key, nonce, ciphertext, aad) {
  const cryptoKey = await crypto.subtle.importKey("raw", key, "AES-GCM", false, ["decrypt"]);
  return new Uint8Array(
    await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce, additionalData: aad, tagLength: 128 }, cryptoKey, ciphertext),
  );
}

function makeNonce(iv, sequenceNumber) {
  const nonce = iv.slice();
  let seq = sequenceNumber;
  for (let i = 0; i < 8; i++) {
    nonce[nonce.length - 1 - i] ^= Number(seq & 0xffn);
    seq >>= 8n;
  }
  return nonce;
}

async function generateKeyShare(group) {
  if (group === GROUP_X25519) {
    try {
      const keyPair = await crypto.subtle.generateKey({ name: "X25519" }, true, ["deriveBits"]);
      const publicKey = new Uint8Array(await crypto.subtle.exportKey("raw", keyPair.publicKey));
      return { group, keyPair, publicKey };
    } catch {
      return null;
    }
  }
  const keyPair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const publicKey = new Uint8Array(await crypto.subtle.exportKey("raw", keyPair.publicKey));
  return { group, keyPair, publicKey };
}

async function deriveSharedSecret(share, serverPublicKey) {
  if (share.group === GROUP_X25519) {
    const publicKey = await crypto.subtle.importKey("raw", serverPublicKey, { name: "X25519" }, false, []);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: "X25519", public: publicKey }, share.keyPair.privateKey, 256));
  }
  const publicKey = await crypto.subtle.importKey("raw", serverPublicKey, { name: "ECDH", namedCurve: "P-256" }, false, []);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: publicKey }, share.keyPair.privateKey, 256));
}

function buildHandshakeMessage(type, body) {
  return concatBytes(new Uint8Array([type]), u24(body.length), body);
}

function buildTlsRecord(contentType, fragment, legacyVersion = 0x0303) {
  return concatBytes(new Uint8Array([contentType, (legacyVersion >> 8) & 0xff, legacyVersion & 0xff]), u16(fragment.length), fragment);
}

function buildExtension(type, data) {
  return concatBytes(u16(type), u16(data.length), data);
}

function buildClientHello({ serverName, random, sessionId, keyShares }) {
  const hostBytes = encoder.encode(serverName);
  const hostNameEntry = concatBytes(u16(hostBytes.length + 3), new Uint8Array([0]), u16(hostBytes.length), hostBytes);
  const sigAlgsBytes = concatBytes(...SIG_ALGS.map(u16));
  const alpnBytes = concatBytes(u16(9), new Uint8Array([8]), encoder.encode("http/1.1"));
  const keyShareEntries = concatBytes(
    ...keyShares.map((ks) => concatBytes(u16(ks.group), u16(ks.publicKey.length), ks.publicKey)),
  );
  // 只声明本环境实际提供 key_share 的曲线，避免服务端选中未提供的组后触发 HelloRetryRequest
  const groupBytes = concatBytes(...keyShares.map((ks) => u16(ks.group)));
  const extensions = [
    buildExtension(0x0000, hostNameEntry),
    buildExtension(0x000a, concatBytes(u16(groupBytes.length), groupBytes)),
    buildExtension(0x000d, concatBytes(u16(sigAlgsBytes.length), sigAlgsBytes)),
    buildExtension(0x0010, alpnBytes),
    buildExtension(0x002b, concatBytes(new Uint8Array([2]), u16(0x0304))),
    buildExtension(0x002d, new Uint8Array([1, 1])),
    buildExtension(0x0033, concatBytes(u16(keyShareEntries.length), keyShareEntries)),
    buildExtension(0x001c, u16(16385)),
  ];
  const extBytes = concatBytes(...extensions);
  const cipherBytes = concatBytes(u16(0x1301), u16(0x1302));
  const body = concatBytes(
    u16(0x0303),
    random,
    new Uint8Array([sessionId.length]),
    sessionId,
    u16(cipherBytes.length),
    cipherBytes,
    new Uint8Array([1, 0]),
    u16(extBytes.length),
    extBytes,
  );
  return buildHandshakeMessage(HS_CLIENT_HELLO, body);
}

class RecordParser {
  constructor() {
    this.buffer = new Uint8Array(0);
  }
  feed(chunk) {
    this.buffer = concatBytes(this.buffer, chunk);
  }
  next() {
    if (this.buffer.length < 5) return null;
    const type = this.buffer[0];
    const version = readU16(this.buffer, 1);
    const length = readU16(this.buffer, 3);
    if (this.buffer.length < 5 + length) return null;
    const header = this.buffer.slice(0, 5);
    const fragment = this.buffer.slice(5, 5 + length);
    this.buffer = this.buffer.slice(5 + length);
    return { type, version, length, fragment, header };
  }
}

class HandshakeParser {
  constructor() {
    this.buffer = new Uint8Array(0);
  }
  feed(chunk) {
    this.buffer = concatBytes(this.buffer, chunk);
  }
  next() {
    if (this.buffer.length < 4) return null;
    const type = this.buffer[0];
    const length = readU24(this.buffer, 1);
    if (this.buffer.length < 4 + length) return null;
    const raw = this.buffer.slice(0, 4 + length);
    const body = raw.slice(4);
    this.buffer = this.buffer.slice(4 + length);
    return { type, length, body, raw };
  }
}

const HELLO_RETRY_REQUEST_RANDOM = new Uint8Array([
  0xcf, 0x21, 0xad, 0x74, 0xe5, 0x9a, 0x61, 0x11, 0xbe, 0x1d, 0x8c, 0x02, 0x1e, 0x65, 0xb8, 0x91,
  0xc2, 0xa2, 0x11, 0x16, 0x7a, 0xbb, 0x8c, 0x5e, 0x07, 0x9e, 0x09, 0xe2, 0xc8, 0xa8, 0x33, 0x9c,
]);

function parseServerHello(body) {
  let offset = 0;
  const legacyVersion = readU16(body, offset);
  offset += 2;
  const random = body.slice(offset, offset + 32);
  offset += 32;
  const sessionIdLength = body[offset++];
  const sessionId = body.slice(offset, offset + sessionIdLength);
  offset += sessionIdLength;
  const cipherSuite = readU16(body, offset);
  offset += 2;
  const compression = body[offset++];
  let selectedVersion = legacyVersion;
  let keyShare = null;
  if (offset + 2 <= body.length) {
    const extensionsLength = readU16(body, offset);
    offset += 2;
    const extensionsEnd = Math.min(body.length, offset + extensionsLength);
    while (offset + 4 <= extensionsEnd) {
      const type = readU16(body, offset);
      offset += 2;
      const length = readU16(body, offset);
      offset += 2;
      const data = body.slice(offset, offset + length);
      offset += length;
      if (type === 0x002b && length >= 2) selectedVersion = readU16(data, 0);
      else if (type === 0x0033 && length >= 4) {
        const group = readU16(data, 0);
        const keyLength = readU16(data, 2);
        keyShare = { group, key: data.slice(4, 4 + keyLength) };
      }
    }
  }
  return {
    legacyVersion,
    random,
    sessionId,
    cipherSuite,
    compression,
    selectedVersion,
    keyShare,
    isHelloRetryRequest: constantTimeEqual(random, HELLO_RETRY_REQUEST_RANDOM),
  };
}

class Tls13Client {
  constructor(socket, { serverName, timeout = READ_TIMEOUT_MS } = {}) {
    this.socket = socket;
    this.serverName = serverName;
    this.timeout = timeout;
    this.recordParser = new RecordParser();
    this.handshakeParser = new HandshakeParser();
    this.transcript = [];
    this.reader = null;
    this.writer = null;
    this.appReadSeq = 0n;
    this.appWriteSeq = 0n;
  }

  transcriptBytes() {
    return concatBytes(...this.transcript);
  }

  async readChunk() {
    const result = await withTimeout(this.reader.read(), this.timeout, "读取代理隧道数据超时");
    if (result.done) return null;
    return toBytes(result.value);
  }

  async nextRecord() {
    for (;;) {
      const record = this.recordParser.next();
      if (record) return record;
      const chunk = await this.readChunk();
      if (chunk === null) return null;
      if (chunk.length) this.recordParser.feed(chunk);
    }
  }

  async handshake() {
    this.reader = this.socket.readable.getReader();
    this.writer = this.socket.writable.getWriter();
    try {
      await this.doHandshake();
    } catch (error) {
      try { this.reader.releaseLock(); } catch {}
      try { this.writer.releaseLock(); } catch {}
      throw error;
    }
  }

  async doHandshake() {
    const keyShares = [];
    const shareMap = new Map();
    for (const group of [GROUP_X25519, GROUP_SECP256R1]) {
      const share = await generateKeyShare(group);
      if (share) {
        keyShares.push(share);
        shareMap.set(group, share);
      }
    }
    if (!keyShares.length) throw new Error("当前环境不支持 TLS 密钥交换算法");

    const clientRandom = crypto.getRandomValues(new Uint8Array(32));
    const sessionId = crypto.getRandomValues(new Uint8Array(32));
    const clientHello = buildClientHello({ serverName: this.serverName, random: clientRandom, sessionId, keyShares });
    this.transcript.push(clientHello);
    await this.writer.write(buildTlsRecord(TLS_RECORD_HANDSHAKE, clientHello, 0x0301));

    // 1. 等待 ServerHello
    let serverHello = null;
    while (!serverHello) {
      const record = await this.nextRecord();
      if (!record) throw new Error("等待 TLS ServerHello 时连接被关闭");
      if (record.type === TLS_RECORD_ALERT) throw new Error(`TLS 握手失败：${describeTlsAlert(record.fragment)}`);
      if (record.type !== TLS_RECORD_HANDSHAKE) continue;
      this.handshakeParser.feed(record.fragment);
      let message;
      while ((message = this.handshakeParser.next())) {
        if (message.type !== HS_SERVER_HELLO) continue;
        serverHello = parseServerHello(message.body);
        this.transcript.push(message.raw);
        break;
      }
    }
    if (serverHello.isHelloRetryRequest) throw new Error("目标服务要求 HelloRetryRequest，当前客户端不支持");
    if (serverHello.selectedVersion !== 0x0304) throw new Error("目标服务未协商 TLS 1.3");
    if (!serverHello.keyShare) throw new Error("TLS ServerHello 缺少 key_share");
    const share = shareMap.get(serverHello.keyShare.group);
    if (!share) throw new Error("TLS ServerHello 选择了未提供的密钥交换组");
    const cipher = CIPHER_SUITES[serverHello.cipherSuite];
    if (!cipher) throw new Error(`不支持的 TLS 加密套件：0x${serverHello.cipherSuite.toString(16)}`);

    // 2. 握手密钥派生
    const sharedSecret = await deriveSharedSecret(share, serverHello.keyShare.key);
    const hash = cipher.hash;
    const hashLen = cipher.hashLen;
    const zeros = new Uint8Array(hashLen);
    const emptyHash = await sha(hash, new Uint8Array(0));
    const earlySecret = await hmac(hash, zeros, zeros);
    const derivedEarly = await hkdfExpandLabel(hash, earlySecret, "derived", emptyHash, hashLen);
    const handshakeSecret = await hmac(hash, derivedEarly, sharedSecret);
    const helloHash = await sha(hash, this.transcriptBytes());
    const clientHsSecret = await hkdfExpandLabel(hash, handshakeSecret, "c hs traffic", helloHash, hashLen);
    const serverHsSecret = await hkdfExpandLabel(hash, handshakeSecret, "s hs traffic", helloHash, hashLen);
    const emptyContext = new Uint8Array(0);
    const clientHsKey = await hkdfExpandLabel(hash, clientHsSecret, "key", emptyContext, cipher.keyLen);
    const clientHsIv = await hkdfExpandLabel(hash, clientHsSecret, "iv", emptyContext, 12);
    const serverHsKey = await hkdfExpandLabel(hash, serverHsSecret, "key", emptyContext, cipher.keyLen);
    const serverHsIv = await hkdfExpandLabel(hash, serverHsSecret, "iv", emptyContext, 12);

    // 3. 读取服务端加密握手消息（EncryptedExtensions / Certificate / CertificateVerify / Finished）
    let serverFinished = false;
    let hsReadSeq = 0n;
    while (!serverFinished) {
      const record = await this.nextRecord();
      if (!record) throw new Error("TLS 握手期间连接被关闭");
      if (record.type === TLS_RECORD_CCS) continue;
      if (record.type === TLS_RECORD_ALERT) throw new Error(`TLS 握手失败：${describeTlsAlert(record.fragment)}`);
      if (record.type !== TLS_RECORD_APPDATA) continue;
      const nonce = makeNonce(serverHsIv, hsReadSeq++);
      let plaintext;
      try {
        plaintext = await aesGcmOpen(serverHsKey, nonce, record.fragment, record.header);
      } catch {
        throw new Error("TLS 握手解密失败（记录校验不通过）");
      }
      const innerType = plaintext[plaintext.length - 1];
      const data = plaintext.slice(0, -1);
      if (innerType === TLS_RECORD_ALERT) throw new Error(`TLS 握手失败：${describeTlsAlert(data)}`);
      if (innerType !== TLS_RECORD_HANDSHAKE) continue;
      this.handshakeParser.feed(data);
      let message;
      while ((message = this.handshakeParser.next())) {
        if (message.type === HS_FINISHED) {
          const finishedKey = await hkdfExpandLabel(hash, serverHsSecret, "finished", emptyContext, hashLen);
          const expected = await hmac(hash, finishedKey, await sha(hash, this.transcriptBytes()));
          if (!constantTimeEqual(expected, message.body)) throw new Error("TLS 握手校验失败（server Finished 不匹配）");
          this.transcript.push(message.raw);
          serverFinished = true;
          break;
        }
        // EncryptedExtensions / Certificate / CertificateVerify / 其他：全部计入 transcript
        this.transcript.push(message.raw);
      }
    }

    // 4. 应用流量密钥派生（基于截至 server Finished 的 transcript）
    const derivedHandshake = await hkdfExpandLabel(hash, handshakeSecret, "derived", emptyHash, hashLen);
    const masterSecret = await hmac(hash, derivedHandshake, zeros);
    const transcriptHashAfterServer = await sha(hash, this.transcriptBytes());
    const clientAppSecret = await hkdfExpandLabel(hash, masterSecret, "c ap traffic", transcriptHashAfterServer, hashLen);
    const serverAppSecret = await hkdfExpandLabel(hash, masterSecret, "s ap traffic", transcriptHashAfterServer, hashLen);
    this.clientAppKey = await hkdfExpandLabel(hash, clientAppSecret, "key", emptyContext, cipher.keyLen);
    this.clientAppIv = await hkdfExpandLabel(hash, clientAppSecret, "iv", emptyContext, 12);
    this.serverAppKey = await hkdfExpandLabel(hash, serverAppSecret, "key", emptyContext, cipher.keyLen);
    this.serverAppIv = await hkdfExpandLabel(hash, serverAppSecret, "iv", emptyContext, 12);

    // 5. 发送客户端 Finished（兼容 CCS 后跟加密握手记录）
    const clientFinishedKey = await hkdfExpandLabel(hash, clientHsSecret, "finished", emptyContext, hashLen);
    const verifyData = await hmac(hash, clientFinishedKey, await sha(hash, this.transcriptBytes()));
    const clientFinished = buildHandshakeMessage(HS_FINISHED, verifyData);
    await this.writer.write(new Uint8Array([TLS_RECORD_CCS, 0x03, 0x03, 0x00, 0x01, 0x01]));
    const plaintext = concatBytes(clientFinished, new Uint8Array([TLS_RECORD_HANDSHAKE]));
    const header = concatBytes(new Uint8Array([TLS_RECORD_APPDATA, 0x03, 0x03]), u16(plaintext.length + 16));
    const ciphertext = await aesGcmSeal(clientHsKey, makeNonce(clientHsIv, 0n), plaintext, header);
    await this.writer.write(concatBytes(header, ciphertext));

    this.appReadSeq = 0n;
    this.appWriteSeq = 0n;
  }

  async writeAppData(data) {
    const bytes = toBytes(data);
    for (let offset = 0; offset < bytes.length; offset += 16384) {
      const chunk = bytes.slice(offset, offset + 16384);
      const plaintext = concatBytes(chunk, new Uint8Array([TLS_RECORD_APPDATA]));
      const header = concatBytes(new Uint8Array([TLS_RECORD_APPDATA, 0x03, 0x03]), u16(plaintext.length + 16));
      const nonce = makeNonce(this.clientAppIv, this.appWriteSeq++);
      const ciphertext = await aesGcmSeal(this.clientAppKey, nonce, plaintext, header);
      await this.writer.write(concatBytes(header, ciphertext));
    }
  }

  // 返回解密后的应用数据；连接关闭返回 null
  async readAppData() {
    for (;;) {
      const record = await this.nextRecord();
      if (!record) return null;
      if (record.type === TLS_RECORD_CCS) continue;
      if (record.type === TLS_RECORD_ALERT) throw new Error(`TLS 告警：${describeTlsAlert(record.fragment)}`);
      if (record.type !== TLS_RECORD_APPDATA) continue;
      const nonce = makeNonce(this.serverAppIv, this.appReadSeq++);
      let plaintext;
      try {
        plaintext = await aesGcmOpen(this.serverAppKey, nonce, record.fragment, record.header);
      } catch {
        throw new Error("TLS 数据解密失败");
      }
      const innerType = plaintext[plaintext.length - 1];
      const data = plaintext.slice(0, -1);
      if (innerType === TLS_RECORD_ALERT) {
        if (data.length >= 2 && data[1] === 0) return null; // close_notify
        throw new Error(`TLS 告警：${describeTlsAlert(data)}`);
      }
      if (innerType === TLS_RECORD_HANDSHAKE) continue; // NewSessionTicket 等
      if (innerType === TLS_RECORD_APPDATA) return data;
    }
  }

  close() {
    try { this.reader?.releaseLock(); } catch {}
    try { this.writer?.releaseLock(); } catch {}
    try { this.socket.close(); } catch {}
  }
}

/* -------------------------------------------------------------------------- */
/* HTTP over TLS                                                              */
/* -------------------------------------------------------------------------- */

function findHeaderEnd(buffer) {
  for (let i = 0; i + 3 < buffer.length; i++) {
    if (buffer[i] === 13 && buffer[i + 1] === 10 && buffer[i + 2] === 13 && buffer[i + 3] === 10) return i;
  }
  return -1;
}

function isHttpResponseComplete(buffer) {
  const headerEnd = findHeaderEnd(buffer);
  if (headerEnd === -1) return false;
  const headerText = decoder.decode(buffer.slice(0, headerEnd));
  const lengthMatch = headerText.match(/\r\ncontent-length:\s*(\d+)/i);
  if (lengthMatch) return buffer.length >= headerEnd + 4 + Number(lengthMatch[1]);
  if (/\r\ntransfer-encoding:\s*chunked/i.test(headerText)) {
    return decoder.decode(buffer.slice(headerEnd + 4)).includes("0\r\n\r\n");
  }
  return false;
}

function decodeChunkedBody(text) {
  let cursor = 0;
  let output = "";
  while (cursor < text.length) {
    const lineEnd = text.indexOf("\r\n", cursor);
    if (lineEnd === -1) break;
    const sizeText = text.slice(cursor, lineEnd).split(";")[0].trim();
    const size = parseInt(sizeText, 16);
    if (!Number.isFinite(size)) break;
    cursor = lineEnd + 2;
    if (size === 0) break;
    output += text.slice(cursor, cursor + size);
    cursor += size + 2;
  }
  return output;
}

async function httpsGetJson(socket, { host, path, timeout = READ_TIMEOUT_MS }) {
  const client = new Tls13Client(socket, { serverName: host, timeout });
  await client.handshake();
  try {
    const request = [
      `GET ${path} HTTP/1.1`,
      `Host: ${host}`,
      "User-Agent: Mozilla/5.0 (compatible; IP-Test-CheckSocks5/1.0)",
      "Accept: application/json",
      "Accept-Encoding: identity",
      "Connection: close",
      "",
      "",
    ].join("\r\n");
    await client.writeAppData(encoder.encode(request));

    let raw = new Uint8Array(0);
    for (;;) {
      const chunk = await client.readAppData();
      if (chunk === null) break;
      if (!chunk.length) continue;
      raw = concatBytes(raw, chunk);
      if (raw.length >= MAX_RESPONSE_BYTES) {
        raw = raw.slice(0, MAX_RESPONSE_BYTES);
        break;
      }
      if (isHttpResponseComplete(raw)) break;
    }
    if (!raw.length) throw new Error("出口检测服务未返回数据");

    const headerEnd = findHeaderEnd(raw);
    if (headerEnd === -1) throw new Error("出口检测服务响应格式错误");
    const headerText = decoder.decode(raw.slice(0, headerEnd));
    const statusLine = headerText.split("\r\n")[0] || "";
    const statusMatch = statusLine.match(/HTTP\/\d(?:\.\d)?\s+(\d+)/i);
    const statusCode = statusMatch ? Number(statusMatch[1]) : NaN;
    if (!Number.isFinite(statusCode) || statusCode < 200 || statusCode >= 300) {
      throw new Error(`出口检测服务返回异常状态：${statusLine || "无效响应"}`);
    }

    let bodyBytes = raw.slice(headerEnd + 4);
    const lengthMatch = headerText.match(/\r\ncontent-length:\s*(\d+)/i);
    if (lengthMatch) bodyBytes = bodyBytes.slice(0, Number(lengthMatch[1]));
    let bodyText = decoder.decode(bodyBytes);
    if (/\r\ntransfer-encoding:\s*chunked/i.test(headerText)) bodyText = decodeChunkedBody(bodyText) || bodyText;

    try {
      return JSON.parse(bodyText.trim());
    } catch {
      throw new Error("出口检测服务返回的不是有效 JSON");
    }
  } finally {
    client.close();
  }
}

/* -------------------------------------------------------------------------- */
/* 出口信息归一化                                                             */
/* -------------------------------------------------------------------------- */

function normalizeExit(raw) {
  const privacy = raw.privacy || {};
  const asn = raw.asn
    ? {
        asn: raw.asn.asn,
        org: raw.asn.name,
        descr: raw.asn.name,
        route: raw.asn.route,
        type: raw.asn.type,
        domain: raw.asn.domain,
        rir: raw.asn.rir,
      }
    : null;
  return {
    ip: raw.ip || "",
    continent: raw.continent || "",
    country: raw.country || "",
    country_code: raw.country_code || "",
    city: raw.city || "",
    subdivision: raw.subdivision || "",
    latitude: raw.latitude,
    longitude: raw.longitude,
    timezone: raw.time_zone || raw.timezone || "",
    asn,
    company: raw.company || null,
    rir: raw.asn?.rir || null,
    is_datacenter: Boolean(privacy.is_hosting),
    is_proxy: Boolean(privacy.is_proxy),
    is_vpn: Boolean(privacy.is_vpn),
    is_tor: Boolean(privacy.is_tor),
    is_abuser: Boolean(privacy.is_abuser),
    is_bogon: Boolean(privacy.is_bogon),
    is_crawler: false,
    is_mobile: Boolean(raw.is_mobile),
    is_satellite: Boolean(raw.is_satellite),
    is_anycast: Boolean(raw.is_anycast),
    privacy,
    location: {
      continent: raw.continent || "",
      country: raw.country || "",
      country_code: raw.country_code || "",
      state: raw.subdivision || "",
      city: raw.city || "",
      latitude: raw.latitude,
      longitude: raw.longitude,
      zip: raw.postal_code || "",
      timezone: raw.time_zone || raw.timezone || "",
    },
  };
}

/* -------------------------------------------------------------------------- */
/* 域名解析（对齐参考站 /resolve：A / AAAA 记录展开为可检测的 host:port）        */
/* -------------------------------------------------------------------------- */

const RESOLVE_BATCH_LIMIT = 50;

function isIPv4Text(value) {
  const parts = String(value || "").split(".");
  if (parts.length !== 4) return false;
  return parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}

const DOH_TIMEOUT_MS = 2500;
const DOH_MAX_BYTES = 64 * 1024;

async function dohQueryWithEndpoint(name, type, endpoint) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DOH_TIMEOUT_MS);
  try {
    const response = await fetch(`${endpoint}?name=${encodeURIComponent(name)}&type=${encodeURIComponent(type)}`, {
      headers: { accept: "application/dns-json" },
      signal: controller.signal,
    });
    if (!response.ok) return [];
    const declared = Number(response.headers.get("content-length") || 0);
    if (declared > DOH_MAX_BYTES) return [];
    const raw = await response.text();
    if (raw.length > DOH_MAX_BYTES) return [];
    const payload = JSON.parse(raw);
    if (!Array.isArray(payload.Answer)) return [];
    return payload.Answer.slice(0, 32).map((answer) => ({
      name: answer.name || name,
      type: answer.type,
      TTL: answer.TTL,
      data: answer.data,
    }));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function dohQuery(name, type) {
  // 优先 Cloudflare DoH，失败后回退 Google DoH（与参考仓库 README 一致）
  const primary = await dohQueryWithEndpoint(name, type, "https://cloudflare-dns.com/dns-query");
  if (primary.length) return primary;
  return dohQueryWithEndpoint(name, type, "https://dns.google/resolve");
}

// 域名型代理：解析结果含私网地址则拦截（字面私网在调用处先拦）。
// 解析不到记录时放行交给 connect 本身报错，避免 DoH 抖动误杀正常代理。
async function assertPublicHost(hostname) {
  if (isPrivateHost(hostname)) throw privateHostError();
  const host = stripIPv6Brackets(hostname);
  if (ipv4Octets(host) || host.includes(":")) return;
  const [a, aaaa] = await Promise.all([dohQuery(host, "A"), dohQuery(host, "AAAA")]);
  const addrs = [...a, ...aaaa].map((r) => String(r.data || "")).filter(Boolean);
  if (addrs.some((addr) => isPrivateHost(addr))) throw privateHostError();
}

function formatError(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

export async function resolveProxyTargets(input) {
  let text = String(input || "").trim().split("#")[0].trim();
  if (!text) throw formatError("目标不能为空");
  const schemeMatch = text.match(/^([a-z][a-z0-9+.-]*):\/\/(.+)$/i);
  let scheme = "";
  if (schemeMatch) {
    scheme = schemeMatch[1].toLowerCase();
    text = schemeMatch[2];
  }
  // sstp/https 依赖域名建立 TLS（SNI），保留原始 host，不做 DNS 展平
  if (scheme === "sstp" || scheme === "https") {
    const parsed = parseSocks5Address(text.includes("@") ? text.slice(text.lastIndexOf("@") + 1) : text);
    if (isPrivateHost(parsed.hostname)) throw privateHostError();
    return [`${parsed.hostname.includes(":") ? `[${parsed.hostname}]` : parsed.hostname}:${parsed.port}`];
  }
  if (text.includes("@")) text = text.slice(text.lastIndexOf("@") + 1);
  text = text.split("/")[0].trim();

  let host = text;
  let port = 443;
  if (host.startsWith("[")) {
    const closeIndex = host.indexOf("]");
    if (closeIndex === -1) throw formatError("IPv6 地址缺少右括号");
    const rest = host.slice(closeIndex + 1);
    if (rest.startsWith(":")) port = Number(rest.slice(1));
    host = host.slice(1, closeIndex);
  } else {
    const colonMatches = host.match(/:/g) || [];
    if (colonMatches.length === 1) {
      const separator = host.lastIndexOf(":");
      port = Number(host.slice(separator + 1));
      host = host.slice(0, separator);
    } else if (colonMatches.length > 1) {
      // 未加方括号的 IPv6，整体作为主机
    }
  }
  if (!host) throw formatError("缺少主机名");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw formatError("端口需为 1–65535");
  if (isPrivateHost(host)) throw privateHostError();

  const bracketedIPv6 = text.startsWith("[");
  const rawIPv6 = /^[0-9a-fA-F:]+$/.test(host) && host.includes(":");
  if (isIPv4Text(host) || bracketedIPv6 || rawIPv6) {
    const finalHost = rawIPv6 && !bracketedIPv6 ? `[${host}]` : host.includes(":") ? `[${host}]` : host;
    return [`${finalHost}:${port}`];
  }

  const [aRecords, aaaaRecords] = await Promise.all([dohQuery(host, "A"), dohQuery(host, "AAAA")]);
  const results = [];
  for (const record of aRecords) {
    if (record.type === 1 && record.data && !isPrivateHost(record.data)) results.push(`${record.data}:${port}`);
  }
  for (const record of aaaaRecords) {
    if (record.type === 28 && record.data && !isPrivateHost(record.data)) results.push(`[${record.data}]:${port}`);
  }
  if (!results.length) throw new Error("无法解析该域名（或解析结果为私网地址）");
  return [...new Set(results)].slice(0, 20);
}

/* -------------------------------------------------------------------------- */
/* 检测入口                                                                   */
/* -------------------------------------------------------------------------- */

function maskRawProxy(rawValue) {
  // 解析失败时也不回显原始串里的密码：user:pass@ -> user:***@
  return String(rawValue || "").trim().replace(/^([a-z][a-z0-9+.-]*:\/\/)?([^@/\s:]+):[^@/\s]*@/i, "$1$2:***@");
}

function buildResult({ rawValue, proxy, success, colo = null, exit = null, error = null, responseTime }) {
  const candidate = proxy ? formatMaskedAuthority(proxy) : maskRawProxy(rawValue);
  const result = {
    candidate,
    type: "socks5",
    username: proxy?.username ?? null,
    password: null,
    hostname: proxy?.hostname ?? null,
    port: proxy?.port ?? null,
    link: `socks5://${candidate}`,
    success,
    colo,
    responseTime,
  };
  if (success) result.exit = exit;
  else result.error = error || "SOCKS5 检测失败";
  return result;
}

/**
 * 检测单个 SOCKS5 代理。
 * @param {string} rawValue 代理地址（socks5://... 或 host:port）
 * @param {{ connectFn: Function, colo?: string|null, targetHost?: string, targetPort?: number }} options
 */
export async function checkSocks5(rawValue, { connectFn, colo = null, targetHost = CHECK_TARGET_HOST, targetPort = CHECK_TARGET_PORT } = {}) {
  const startedAt = Date.now();
  let proxy = null;
  try {
    proxy = parseSocks5Address(rawValue);
  } catch (error) {
    return buildResult({
      rawValue,
      proxy: null,
      success: false,
      colo,
      error: error?.message || String(error),
      responseTime: Date.now() - startedAt,
    });
  }

  let socket = null;
  const trackedConnect = (address) => {
    socket = connectFn(address);
    return socket;
  };

  try {
    await assertPublicHost(proxy.hostname);
    const tunnel = await withTimeout(
      socks5Connect(trackedConnect, proxy, targetHost, targetPort),
      CHECK_TIMEOUT_MS,
      "SOCKS5 握手超时",
    );
    socket = tunnel;
    const raw = await withTimeout(
      httpsGetJson(tunnel, { host: targetHost, path: "/api/lookup", timeout: READ_TIMEOUT_MS }),
      CHECK_TIMEOUT_MS,
      "通过代理访问出口检测服务超时",
    );
    const exit = normalizeExit(raw);
    if (!exit.ip) throw new Error("出口检测服务未返回出口 IP");
    return buildResult({
      rawValue,
      proxy,
      success: true,
      colo,
      exit,
      responseTime: Date.now() - startedAt,
    });
  } catch (error) {
    return buildResult({
      rawValue,
      proxy,
      success: false,
      colo,
      error: error?.message || String(error),
      responseTime: Date.now() - startedAt,
    });
  } finally {
    try {
      socket?.close?.();
    } catch {}
  }
}
