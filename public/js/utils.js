/**
 * 通用工具库：安全请求、超时重试、JSONP、隐私脱敏、剪贴板与 Toast 提示
 */

import { localizePlaceName } from "./node-locale.js?v=7d2c4b1930";

// 严格对齐 IPPure 6 段风险刻度 (0/15/25/40/50/70/100 => 100-risk: 86/76/61/51/31/0)
const PURITY_SCORE_TIERS = [
	{ min: 86, tier: "tier-90", color: "#15803d", softBg: "#dcfce7", border: "#86efac", zh: "极度纯净", en: "Ultra Clean" },
	{ min: 76, tier: "tier-80", color: "#16a34a", softBg: "#e7f9ed", border: "#86efac", zh: "纯净", en: "Clean" },
	{ min: 61, tier: "tier-70", color: "#4d7c0f", softBg: "#ecfccb", border: "#bef264", zh: "中性", en: "Neutral" },
	{ min: 51, tier: "tier-55", color: "#ca8a04", softBg: "#fef9c3", border: "#fde047", zh: "轻度风险", en: "Low Risk" },
	{ min: 31, tier: "tier-40", color: "#ea580c", softBg: "#ffedd5", border: "#fdba74", zh: "中度风险", en: "Moderate Risk" },
	{ min: 0, tier: "tier-0", color: "#dc2626", softBg: "#fee2e2", border: "#fca5a5", zh: "极度风险", en: "Extreme Risk" },
];

/**
 * 纯净度总分（0–100）连续绿→黄→红分级配色（分数越高越绿）
 */
export function getPurityScoreStyle(score, isEn = false) {
	const val = Number.isFinite(Number(score)) ? Math.max(0, Math.min(100, Math.round(Number(score)))) : 0;
	const hit = PURITY_SCORE_TIERS.find((t) => val >= t.min) || PURITY_SCORE_TIERS[PURITY_SCORE_TIERS.length - 1];
	return {
		score: val,
		tier: hit.tier,
		color: hit.color,
		softBg: hit.softBg,
		border: hit.border,
		label: isEn ? hit.en : hit.zh,
	};
}

export const isEnglishUi = () => typeof document !== "undefined" && document.documentElement.lang === "en";
const uiText = (zh, en) => (isEnglishUi() ? en : zh);

export const MESSAGES = {
	LOADING: "检测中...",
	TIMEOUT: "超时",
	UNREACHABLE: "不可达",
	ERROR: "获取失败",
	NOT_SUPPORTED: "无 / 不支持",
	UNKNOWN_ISP: "未知运营商",
	UNKNOWN_LOCATION: "未知位置",
};

// MESSAGES 的中文值同时是内部哨兵值，不能直接改；只在显示层翻译。
const MESSAGE_EN = {
	[MESSAGES.LOADING]: "Checking...",
	[MESSAGES.TIMEOUT]: "Timeout",
	[MESSAGES.UNREACHABLE]: "Unreachable",
	[MESSAGES.ERROR]: "Failed to fetch",
	[MESSAGES.NOT_SUPPORTED]: "None / unsupported",
	[MESSAGES.UNKNOWN_ISP]: "Unknown ISP",
	[MESSAGES.UNKNOWN_LOCATION]: "Unknown location",
};
export const displayMessage = (value) => (isEnglishUi() ? MESSAGE_EN[value] || value : value);

/**
 * 异步休眠
 */
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * 生成指定长度的随机小写字母数字串
 */
export const randomString = (length = 12) => {
	const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
	let result = "";
	for (let i = 0; i < length; i += 1) {
		result += chars.charAt(Math.floor(Math.random() * chars.length));
	}
	return result;
};

/**
 * HTML 实体转义，避免第三方返回内容引发 XSS
 */
export const escapeHtml = (str) =>
	String(str ?? "")
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");

/**
 * 带 AbortController 超时控制的 fetch
 */
export const fetchWithTimeout = async (url, options = {}, timeout = 4500) => {
	const controller = new AbortController();
	const externalSignal = options.signal;

	const onExternalAbort = () => controller.abort();
	if (externalSignal) {
		if (externalSignal.aborted) {
			controller.abort();
		} else {
			externalSignal.addEventListener("abort", onExternalAbort, { once: true });
		}
	}

	const timer = setTimeout(() => controller.abort(), timeout);
	try {
		return await fetch(url, {
			...options,
			signal: controller.signal,
		});
	} finally {
		clearTimeout(timer);
		if (externalSignal) {
			externalSignal.removeEventListener("abort", onExternalAbort);
		}
	}
};

/**
 * 带重试和单次超时的异步执行器
 */
export const runWithRetries = async (
	fn,
	{ retries = 2, delayFactor = 400, timeoutPerAttempt = 4500 } = {},
) => {
	let lastErr;
	for (let attempt = 1; attempt <= retries; attempt += 1) {
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), timeoutPerAttempt);
		try {
			const res = await fn({ attempt, signal: controller.signal });
			clearTimeout(timer);
			return res;
		} catch (err) {
			clearTimeout(timer);
			lastErr = err;
			if (attempt < retries) {
				await sleep(delayFactor * attempt);
			}
		}
	}
	throw lastErr;
};

/**
 * 安全的 JSONP 请求（带唯一回调名与超时自动清理）
 */
export const jsonpRequest = ({ urlForCallback, timeout = 5000, signal }) =>
	new Promise((resolve, reject) => {
		const cbName = `__iptest_jsonp_${Date.now()}_${randomString(6)}`;
		const script = document.createElement("script");
		let finished = false;

		const cleanup = ({ removeCallback = true } = {}) => {
			if (finished) return;
			finished = true;
			clearTimeout(timer);
			if (signal) signal.removeEventListener("abort", onAbort);
			// 超时/中止时若脚本仍在路上，先保留全局回调名到脚本执行或报错后再删，
			// 避免迟到的 JSONP 响应调用已删除的回调导致 Uncaught ReferenceError。
			if (removeCallback) {
				try {
					delete window[cbName];
				} catch {
					window[cbName] = undefined;
				}
			}
			if (script.parentNode) script.parentNode.removeChild(script);
		};

		const onAbort = () => {
			cleanup({ removeCallback: script.parentNode === null });
			reject(new Error("JSONP aborted"));
		};

		const timer = setTimeout(() => {
			cleanup({ removeCallback: script.parentNode === null });
			reject(new Error("JSONP timeout"));
		}, timeout);

		if (signal) {
			if (signal.aborted) {
				onAbort();
				return;
			}
			signal.addEventListener("abort", onAbort, { once: true });
		}

		window[cbName] = (data) => {
			const stillPending = !finished;
			cleanup();
			if (stillPending) resolve(data);
			// 若已超时/中止而脚本迟到到达，回调静默吞掉响应，不再抛 ReferenceError
		};

		const dropCallback = () => {
			if (finished) {
				try { delete window[cbName]; } catch { window[cbName] = undefined; }
			}
		};
		script.onerror = () => {
			cleanup();
			dropCallback();
			reject(new Error("JSONP load failed"));
		};
		script.onload = dropCallback;
		script.async = true;
		script.referrerPolicy = "no-referrer";
		script.src = urlForCallback(cbName);
		document.head.appendChild(script);
	});

/**
 * 隐私脱敏：将 IPv4 / IPv6 优雅打码，便于截图分享
 */
export const maskIpAddress = (ip) => {
	if (!ip || ip === "-" || ip === MESSAGES.LOADING || ip === MESSAGES.ERROR || ip === MESSAGES.NOT_SUPPORTED) {
		return ip;
	}
	if (ip.includes(".")) {
		const parts = ip.split(".");
		if (parts.length === 4) {
			return `${parts[0]}.${parts[1]}.***.***`;
		}
	}
	if (ip.includes(":")) {
		const parts = ip.split(":").filter((p) => p !== "");
		const head = parts.slice(0, 2).join(":");
		return head ? `${head}:****:****` : "****:****";
	}
	return "***.***.***.***";
};

/**
 * 隐私脱敏：隐藏地理位置
 */
export const maskLocation = (location, isDomestic = false) => {
	if (!location || location === "-") return location;
	if (location === MESSAGES.UNKNOWN_LOCATION) return displayMessage(location);
	return isDomestic ? uiText("国内 · 已隐藏归属地", "China · location hidden") : uiText("已隐藏地理位置", "Location hidden");
};

/**
 * 计算数组的中位数（向上取整为整数 ms）
 */
export const median = (values) => {
	if (!values.length) return null;
	const sorted = [...values].sort((a, b) => a - b);
	const mid = Math.floor(sorted.length / 2);
	return sorted.length % 2 === 0
		? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
		: Math.round(sorted[mid]);
};

/**
 * 全局轻量 Toast 提示（复刻目标站胶囊风格）
 */
let toastTimer = null;
export const showToast = (message) => {
	const el = document.getElementById("app-toast");
	if (!el) return;
	el.textContent = message;
	el.classList.add("is-visible");
	if (toastTimer) clearTimeout(toastTimer);
	toastTimer = setTimeout(() => {
		el.classList.remove("is-visible");
	}, 2200);
};

/**
 * 复制文本到剪贴板并弹出提示
 */
export const copyToClipboard = async (text, label = "") => {
	if (!text || text === "-" || text === MESSAGES.LOADING || text === MESSAGES.ERROR) return;
	try {
		if (navigator.clipboard?.writeText) {
			await navigator.clipboard.writeText(text);
		} else {
			const textarea = document.createElement("textarea");
			textarea.value = text;
			textarea.style.position = "fixed";
			textarea.style.opacity = "0";
			document.body.appendChild(textarea);
			textarea.select();
			document.execCommand("copy");
			document.body.removeChild(textarea);
		}
		const compact = text.includes("\n") || text.length > 72 ? "" : `${isEnglishUi() ? ": " : "："}${text}`;
		const shownLabel = label || uiText("内容", "content");
		showToast(isEnglishUi() ? `Copied ${shownLabel}${compact}` : `已复制${shownLabel}${compact}`);
	} catch {
		showToast(uiText("复制失败，请手动选中复制", "Copy failed; please select and copy manually"));
	}
};

/**
 * 国家代码转中文简称（常见地区）
 */
const COUNTRY_MAP = {
	CN: "中国",
	HK: "中国香港",
	TW: "中国台湾",
	MO: "中国澳门",
	SG: "新加坡",
	JP: "日本",
	KR: "韩国",
	US: "美国",
	GB: "英国",
	DE: "德国",
	FR: "法国",
	NL: "荷兰",
	CA: "加拿大",
	AU: "澳大利亚",
	RU: "俄罗斯",
	IN: "印度",
	MY: "马来西亚",
	TH: "泰国",
	VN: "越南",
	PH: "菲律宾",
	ID: "印度尼西亚",
	TR: "土耳其",
	CH: "瑞士",
	SE: "瑞典",
	FI: "芬兰",
	IT: "意大利",
	ES: "西班牙",
	PL: "波兰",
	LU: "卢森堡",
	IE: "爱尔兰",
	BR: "巴西",
};

export const formatCountryCode = (code) => {
	if (!code) return "";
	const upper = String(code).trim().toUpperCase();
	let name = "";
	try {
		name = new Intl.DisplayNames([isEnglishUi() ? "en" : "zh-Hans"], { type: "region" }).of(upper) || "";
	} catch {
		name = "";
	}
	if (!name || name === upper) name = isEnglishUi() ? "" : COUNTRY_MAP[upper] || "";
	return name && name !== upper ? `${name} (${upper})` : upper;
};

export const countryNameForCode = (code) => {
	const upper = String(code || "").trim().toUpperCase();
	if (!upper) return "";
	try {
		const name = new Intl.DisplayNames([isEnglishUi() ? "en" : "zh-Hans"], { type: "region" }).of(upper);
		if (name && name !== upper) return name;
	} catch {}
	return isEnglishUi() ? upper : COUNTRY_MAP[upper] || upper;
};

/**
 * 渲染轻量内联 SVG 彩色国旗/地区旗帜（避免 Windows Chrome 将字母国旗渲染为黑白字母）
 */
export function renderCountryFlagSvg(countryCode) {
	const cc = String(countryCode || "").trim().toUpperCase();
	if (!cc) return "";
	let inner = "";
	switch (cc) {
		case "SG":
			inner = `<rect width="24" height="8" fill="#EF3340"/><rect y="8" width="24" height="8" fill="#FFFFFF"/><circle cx="6.2" cy="4" r="2.7" fill="#FFFFFF"/><circle cx="7.2" cy="4" r="2.2" fill="#EF3340"/><circle cx="8.6" cy="3" r="0.45" fill="#FFFFFF"/><circle cx="9.6" cy="4" r="0.45" fill="#FFFFFF"/><circle cx="8.6" cy="5.1" r="0.45" fill="#FFFFFF"/><circle cx="7.4" cy="4.8" r="0.45" fill="#FFFFFF"/>`;
			break;
		case "US":
			inner = `<rect width="24" height="16" fill="#FFFFFF"/><path d="M0 0h24v2.3H0zm0 4.6h24v2.3H0zm0 4.6h24v2.3H0zm0 4.6h24V16H0z" fill="#B22234"/><rect width="10.5" height="9.2" fill="#3C3B6E"/><circle cx="2.5" cy="2.3" r="0.55" fill="#FFFFFF"/><circle cx="5.2" cy="2.3" r="0.55" fill="#FFFFFF"/><circle cx="7.9" cy="2.3" r="0.55" fill="#FFFFFF"/><circle cx="3.8" cy="4.6" r="0.55" fill="#FFFFFF"/><circle cx="6.5" cy="4.6" r="0.55" fill="#FFFFFF"/><circle cx="2.5" cy="6.9" r="0.55" fill="#FFFFFF"/><circle cx="5.2" cy="6.9" r="0.55" fill="#FFFFFF"/><circle cx="7.9" cy="6.9" r="0.55" fill="#FFFFFF"/>`;
			break;
		case "CN":
			inner = `<rect width="24" height="16" fill="#DE2910"/><polygon points="4.6,2.1 5.3,4.2 7.5,4.2 5.7,5.4 6.4,7.5 4.6,6.2 2.8,7.5 3.5,5.4 1.7,4.2 3.9,4.2" fill="#FFDE00"/><circle cx="9.2" cy="2.2" r="0.55" fill="#FFDE00"/><circle cx="10.4" cy="3.8" r="0.55" fill="#FFDE00"/><circle cx="10.3" cy="5.7" r="0.55" fill="#FFDE00"/><circle cx="9.0" cy="7.1" r="0.55" fill="#FFDE00"/>`;
			break;
		case "HK":
			inner = `<rect width="24" height="16" fill="#DE2910"/><circle cx="12" cy="8" r="3.6" fill="none" stroke="#FFFFFF" stroke-width="1.3"/><circle cx="12" cy="5.3" r="1.15" fill="#FFFFFF"/><circle cx="14.5" cy="7.2" r="1.15" fill="#FFFFFF"/><circle cx="13.6" cy="10.1" r="1.15" fill="#FFFFFF"/><circle cx="10.4" cy="10.1" r="1.15" fill="#FFFFFF"/><circle cx="9.5" cy="7.2" r="1.15" fill="#FFFFFF"/>`;
			break;
		case "TW":
			inner = `<rect width="24" height="16" fill="#FE0000"/><rect width="12" height="8.6" fill="#000095"/><circle cx="6" cy="4.3" r="2.1" fill="#FFFFFF"/><circle cx="6" cy="4.3" r="1.45" fill="#000095"/><circle cx="6" cy="4.3" r="1.1" fill="#FFFFFF"/>`;
			break;
		case "MO":
			inner = `<rect width="24" height="16" fill="#00785E"/><circle cx="12" cy="9" r="3" fill="#FFFFFF"/><path d="M9.5 11.4c1.6.7 3.4.7 5 0" stroke="#F8D210" stroke-width="1.1" fill="none"/><circle cx="12" cy="3.6" r="0.8" fill="#F8D210"/>`;
			break;
		case "JP":
			inner = `<rect width="24" height="16" fill="#FFFFFF"/><circle cx="12" cy="8" r="4.3" fill="#BC002D"/>`;
			break;
		case "KR":
			inner = `<rect width="24" height="16" fill="#FFFFFF"/><path d="M12 4.2a3.8 3.8 0 0 1 0 7.6 1.9 1.9 0 0 1 0-3.8 1.9 1.9 0 0 0 0-3.8z" fill="#CD2E3A"/><path d="M12 11.8a3.8 3.8 0 0 1 0-7.6 1.9 1.9 0 0 0 0 3.8 1.9 1.9 0 0 1 0 3.8z" fill="#0047A0"/><path d="M3.5 4.2l2.6-1.8M4.2 5.2l2.6-1.8M17.2 2.4l2.6 1.8M16.5 3.4l2.6 1.8M3.5 11.8l2.6 1.8M17.2 13.6l2.6-1.8" stroke="#111827" stroke-width="1"/>`;
			break;
		case "GB":
			inner = `<rect width="24" height="16" fill="#012169"/><path d="M0 0l24 16M24 0L0 16" stroke="#FFFFFF" stroke-width="2.6"/><path d="M0 0l24 16M24 0L0 16" stroke="#C8102E" stroke-width="1.3"/><path d="M12 0v16M0 8h24" stroke="#FFFFFF" stroke-width="4.2"/><path d="M12 0v16M0 8h24" stroke="#C8102E" stroke-width="2.4"/>`;
			break;
		case "DE":
			inner = `<rect width="24" height="5.34" fill="#111111"/><rect y="5.33" width="24" height="5.34" fill="#DD0000"/><rect y="10.66" width="24" height="5.34" fill="#FFCE00"/>`;
			break;
		case "FR":
			inner = `<rect width="8" height="16" fill="#0055A4"/><rect x="8" width="8" height="16" fill="#FFFFFF"/><rect x="16" width="8" height="16" fill="#EF4135"/>`;
			break;
		case "NL":
			inner = `<rect width="24" height="5.34" fill="#AE1C28"/><rect y="5.33" width="24" height="5.34" fill="#FFFFFF"/><rect y="10.66" width="24" height="5.34" fill="#21468B"/>`;
			break;
		case "CA":
			inner = `<rect width="6" height="16" fill="#FF0000"/><rect x="6" width="12" height="16" fill="#FFFFFF"/><rect x="18" width="6" height="16" fill="#FF0000"/><polygon points="12,3.4 13.1,6.4 15.6,5.8 14.1,8.3 15.4,9.6 12.6,9.4 12.6,12.4 11.4,12.4 11.4,9.4 8.6,9.6 9.9,8.3 8.4,5.8 10.9,6.4" fill="#FF0000"/>`;
			break;
		case "AU":
			inner = `<rect width="24" height="16" fill="#00008B"/><rect width="10.5" height="8" fill="#012169"/><path d="M5.25 0v8M0 4h10.5" stroke="#FFFFFF" stroke-width="2"/><path d="M5.25 0v8M0 4h10.5" stroke="#C8102E" stroke-width="1"/><circle cx="17.5" cy="4.2" r="0.8" fill="#FFFFFF"/><circle cx="20.2" cy="7" r="0.8" fill="#FFFFFF"/><circle cx="15.2" cy="7.5" r="0.8" fill="#FFFFFF"/><circle cx="17.8" cy="11.4" r="0.9" fill="#FFFFFF"/><circle cx="5.2" cy="12" r="1.2" fill="#FFFFFF"/>`;
			break;
		case "NZ":
			inner = `<rect width="24" height="16" fill="#00247D"/><path d="M5.25 0v8M0 4h10.5" stroke="#FFFFFF" stroke-width="2"/><path d="M5.25 0v8M0 4h10.5" stroke="#CC142B" stroke-width="1"/><circle cx="18" cy="4" r="0.9" fill="#CC142B" stroke="#FFF" stroke-width="0.4"/><circle cx="20.5" cy="7" r="0.9" fill="#CC142B" stroke="#FFF" stroke-width="0.4"/><circle cx="15.5" cy="7.4" r="0.9" fill="#CC142B" stroke="#FFF" stroke-width="0.4"/><circle cx="18" cy="11.6" r="1" fill="#CC142B" stroke="#FFF" stroke-width="0.4"/>`;
			break;
		case "MY":
			inner = `<rect width="24" height="16" fill="#FFFFFF"/><path d="M0 0h24v2.3H0zm0 4.6h24v2.3H0zm0 4.6h24v2.3H0zm0 4.6h24V16H0z" fill="#CC0001"/><rect width="11.5" height="8.5" fill="#010066"/><circle cx="5.2" cy="4.2" r="2.2" fill="#FFCC00"/><circle cx="6.1" cy="4.2" r="1.8" fill="#010066"/><circle cx="8.1" cy="4.2" r="1.1" fill="#FFCC00"/>`;
			break;
		case "TH":
			inner = `<rect width="24" height="2.7" fill="#A51931"/><rect y="2.7" width="24" height="2.6" fill="#F4F5F8"/><rect y="5.3" width="24" height="5.4" fill="#2D2A4A"/><rect y="10.7" width="24" height="2.6" fill="#F4F5F8"/><rect y="13.3" width="24" height="2.7" fill="#A51931"/>`;
			break;
		case "VN":
			inner = `<rect width="24" height="16" fill="#DA251D"/><polygon points="12,3.4 13.1,6.6 16.5,6.6 13.8,8.6 14.8,11.8 12,9.8 9.2,11.8 10.2,8.6 7.5,6.6 10.9,6.6" fill="#FFFF00"/>`;
			break;
		case "IN":
			inner = `<rect width="24" height="5.34" fill="#FF9933"/><rect y="5.33" width="24" height="5.34" fill="#FFFFFF"/><rect y="10.66" width="24" height="5.34" fill="#138808"/><circle cx="12" cy="8" r="1.8" fill="none" stroke="#000080" stroke-width="0.8"/>`;
			break;
		case "RU":
			inner = `<rect width="24" height="5.34" fill="#FFFFFF"/><rect y="5.33" width="24" height="5.34" fill="#0039A6"/><rect y="10.66" width="24" height="5.34" fill="#D52B1E"/>`;
			break;
		case "BR":
			inner = `<rect width="24" height="16" fill="#009C3B"/><polygon points="12,2.2 21.2,8 12,13.8 2.8,8" fill="#FFDF00"/><circle cx="12" cy="8" r="3" fill="#002776"/>`;
			break;
		case "CH":
			inner = `<rect width="24" height="16" fill="#D52B1E"/><rect x="10.2" y="3.5" width="3.6" height="9" fill="#FFFFFF"/><rect x="7.5" y="6.2" width="9" height="3.6" fill="#FFFFFF"/>`;
			break;
		case "SE":
			inner = `<rect width="24" height="16" fill="#006AA7"/><rect x="7" width="3" height="16" fill="#FECC00"/><rect y="6.5" width="24" height="3" fill="#FECC00"/>`;
			break;
		case "IE":
			inner = `<rect width="8" height="16" fill="#169B62"/><rect x="8" width="8" height="16" fill="#FFFFFF"/><rect x="16" width="8" height="16" fill="#FF883E"/>`;
			break;
		case "IT":
			inner = `<rect width="8" height="16" fill="#009246"/><rect x="8" width="8" height="16" fill="#FFFFFF"/><rect x="16" width="8" height="16" fill="#CE2B37"/>`;
			break;
		case "ES":
			inner = `<rect width="24" height="4" fill="#AA151B"/><rect y="4" width="24" height="8" fill="#F1BF00"/><rect y="12" width="24" height="4" fill="#AA151B"/><rect x="5" y="6" width="3" height="4" rx="1" fill="#AA151B"/>`;
			break;
		case "PL":
			inner = `<rect width="24" height="8" fill="#FFFFFF"/><rect y="8" width="24" height="8" fill="#DC143C"/>`;
			break;
		case "UA":
			inner = `<rect width="24" height="8" fill="#005BBB"/><rect y="8" width="24" height="8" fill="#FFD500"/>`;
			break;
		case "TR":
			inner = `<rect width="24" height="16" fill="#E30A17"/><circle cx="9.6" cy="8" r="3.6" fill="#FFFFFF"/><circle cx="10.8" cy="8" r="2.9" fill="#E30A17"/><polygon points="15.2,6.2 15.8,7.6 17.3,7.6 16.1,8.5 16.5,9.9 15.2,9 13.9,9.9 14.3,8.5 13.1,7.6 14.6,7.6" fill="#FFFFFF"/>`;
			break;
		case "AE":
			inner = `<rect x="6" width="18" height="5.34" fill="#00732F"/><rect x="6" y="5.33" width="18" height="5.34" fill="#FFFFFF"/><rect x="6" y="10.66" width="18" height="5.34" fill="#111111"/><rect width="6" height="16" fill="#FF0000"/>`;
			break;
		case "ID":
			inner = `<rect width="24" height="8" fill="#CE1126"/><rect y="8" width="24" height="8" fill="#FFFFFF"/>`;
			break;
		case "PH":
			inner = `<rect width="24" height="8" fill="#0038A8"/><rect y="8" width="24" height="8" fill="#CE1126"/><polygon points="0,0 10.5,8 0,16" fill="#FFFFFF"/><circle cx="3.8" cy="8" r="1.6" fill="#FCD116"/>`;
			break;
		case "BE":
			inner = `<rect width="8" height="16" fill="#111111"/><rect x="8" width="8" height="16" fill="#FAE042"/><rect x="16" width="8" height="16" fill="#ED2939"/>`;
			break;
		case "FI":
			inner = `<rect width="24" height="16" fill="#FFFFFF"/><rect x="6.5" width="3.5" height="16" fill="#003580"/><rect y="6.2" width="24" height="3.6" fill="#003580"/>`;
			break;
		case "NO":
			inner = `<rect width="24" height="16" fill="#BA0C2F"/><rect x="6" width="4.4" height="16" fill="#FFFFFF"/><rect y="5.8" width="24" height="4.4" fill="#FFFFFF"/><rect x="7" width="2.4" height="16" fill="#00205B"/><rect y="6.8" width="24" height="2.4" fill="#00205B"/>`;
			break;
		case "DK":
			inner = `<rect width="24" height="16" fill="#C60C30"/><rect x="6.5" width="3" height="16" fill="#FFFFFF"/><rect y="6.5" width="24" height="3" fill="#FFFFFF"/>`;
			break;
		case "AT":
			inner = `<rect width="24" height="5.34" fill="#ED2939"/><rect y="5.33" width="24" height="5.34" fill="#FFFFFF"/><rect y="10.66" width="24" height="5.34" fill="#ED2939"/>`;
			break;
		case "MX":
			inner = `<rect width="8" height="16" fill="#006847"/><rect x="8" width="8" height="16" fill="#FFFFFF"/><rect x="16" width="8" height="16" fill="#CE1126"/><circle cx="12" cy="8" r="2.1" fill="#8B5A2B"/>`;
			break;
		case "CL":
			inner = `<rect width="24" height="8" fill="#FFFFFF"/><rect y="8" width="24" height="8" fill="#D52B1E"/><rect width="9" height="8" fill="#0039A6"/><polygon points="4.5,1.8 5.1,3.5 6.9,3.5 5.4,4.5 6,6.2 4.5,5.2 3,6.2 3.6,4.5 2.1,3.5 3.9,3.5" fill="#FFFFFF"/>`;
			break;
		case "IL":
			inner = `<rect width="24" height="16" fill="#FFFFFF"/><rect y="1.6" width="24" height="2.2" fill="#0038B8"/><rect y="12.2" width="24" height="2.2" fill="#0038B8"/><polygon points="12,4.8 14.5,9.3 9.5,9.3" fill="none" stroke="#0038B8" stroke-width="0.9"/><polygon points="12,11.2 14.5,6.7 9.5,6.7" fill="none" stroke="#0038B8" stroke-width="0.9"/>`;
			break;
		case "QA":
			inner = `<rect width="24" height="16" fill="#8D1B3D"/><polygon points="0,0 7,0 9,1.3 7,2.6 9,3.9 7,5.2 9,6.5 7,7.8 9,9.1 7,10.4 9,11.7 7,13 9,14.3 7,16 0,16" fill="#FFFFFF"/>`;
			break;
		case "SA":
			inner = `<rect width="24" height="16" fill="#006C35"/><line x1="6" y1="7" x2="18" y2="7" stroke="#FFFFFF" stroke-width="1.3" stroke-linecap="round"/><line x1="7" y1="10.4" x2="17" y2="10.4" stroke="#FFFFFF" stroke-width="1.2" stroke-linecap="round"/>`;
			break;
		case "ZA":
			inner = `<rect width="24" height="5.34" fill="#E03C31"/><rect y="10.66" width="24" height="5.34" fill="#001489"/><polygon points="0,0 11,8 0,16" fill="#111111"/><polyline points="0,1.5 9,8 24,8" fill="none" stroke="#FFFFFF" stroke-width="3.2"/><polyline points="0,14.5 9,8" fill="none" stroke="#FFFFFF" stroke-width="3.2"/><polyline points="0,1.5 9,8 24,8" fill="none" stroke="#007749" stroke-width="2"/><polyline points="0,14.5 9,8" fill="none" stroke="#007749" stroke-width="2"/>`;
			break;
		default:
			return `<span class="inline-flag-fallback" aria-hidden="true">${escStory(cc.slice(0, 2))}</span>`;
	}
	return `<span class="inline-flag-svg" aria-hidden="true"><svg viewBox="0 0 24 16" width="18" height="12">${inner}</svg></span>`;
}

/**
 * 渲染操作系统彩色内联 SVG 标志（Android 绿色小机器人 / Windows 四格窗 / Apple / Linux 等）
 */
export function renderOsIconSvg(osName) {
	const raw = String(osName || "").trim();
	const low = raw.toLowerCase();
	if (/android/.test(low)) {
		return `<span class="inline-os-svg is-android" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16"><path d="M7.8 4.4L6.2 2.1M16.2 4.4l1.6-2.3" stroke="#3DDC84" stroke-width="1.8" stroke-linecap="round"/><path d="M5 13.2a7 7 0 0 1 14 0v1.2H5v-1.2z" fill="#3DDC84"/><circle cx="9.2" cy="10.6" r="1.05" fill="#FFFFFF"/><circle cx="14.8" cy="10.6" r="1.05" fill="#FFFFFF"/><rect x="6.5" y="15.3" width="11" height="5.4" rx="2" fill="#3DDC84"/><rect x="3" y="15.3" width="2.4" height="4.8" rx="1.2" fill="#3DDC84"/><rect x="18.6" y="15.3" width="2.4" height="4.8" rx="1.2" fill="#3DDC84"/></svg></span>`;
	}
	if (/win/.test(low)) {
		return `<span class="inline-os-svg is-windows" aria-hidden="true"><svg viewBox="0 0 24 24" width="15" height="15"><rect x="2.5" y="2.5" width="8.8" height="8.8" rx="1" fill="#0078D4"/><rect x="12.7" y="2.5" width="8.8" height="8.8" rx="1" fill="#0078D4"/><rect x="2.5" y="12.7" width="8.8" height="8.8" rx="1" fill="#0078D4"/><rect x="12.7" y="12.7" width="8.8" height="8.8" rx="1" fill="#0078D4"/></svg></span>`;
	}
	if (/mac|darwin|ios|iphone|ipad|ipados/.test(low)) {
		return `<span class="inline-os-svg is-apple" aria-hidden="true"><svg viewBox="0 0 24 24" width="15" height="15" fill="#1F2328"><path d="M16.36 12.68c-.02-2.25 1.84-3.34 1.92-3.39-1.05-1.53-2.68-1.74-3.25-1.76-1.38-.14-2.7.82-3.4.82-.71 0-1.79-.8-2.95-.78-1.51.02-2.91.88-3.68 2.24-1.58 2.74-.4 6.79 1.13 9.01.75 1.09 1.65 2.31 2.83 2.26 1.14-.05 1.57-.73 2.94-.73 1.37 0 1.76.73 2.95.71 1.22-.02 1.99-1.1 2.73-2.19.86-1.26 1.22-2.49 1.24-2.55-.03-.01-2.37-.91-2.46-3.64zM14.13 6.08c.62-.75 1.04-1.79.92-2.83-.9.04-1.99.6-2.63 1.35-.57.66-1.07 1.72-.94 2.73 1 .08 2.02-.5 2.65-1.25z"/></svg></span>`;
	}
	if (/linux|ubuntu|debian|fedora|arch|chrome/.test(low)) {
		return `<span class="inline-os-svg is-linux" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16"><ellipse cx="12" cy="13.5" rx="6.5" ry="7.8" fill="#24292F"/><ellipse cx="12" cy="14.5" rx="4.2" ry="5.5" fill="#F8FAFC"/><circle cx="10.1" cy="8.2" r="1.2" fill="#FFFFFF"/><circle cx="13.9" cy="8.2" r="1.2" fill="#FFFFFF"/><circle cx="10.2" cy="8.3" r="0.55" fill="#111827"/><circle cx="13.8" cy="8.3" r="0.55" fill="#111827"/><polygon points="10.2,10.2 13.8,10.2 12,12.2" fill="#F59E0B"/><ellipse cx="8.4" cy="20.4" rx="2.4" ry="1.1" fill="#F59E0B"/><ellipse cx="15.6" cy="20.4" rx="2.4" ry="1.1" fill="#F59E0B"/></svg></span>`;
	}
	return `<span class="inline-os-svg" aria-hidden="true"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><line x1="8" y1="20" x2="16" y2="20"/><line x1="12" y1="16" x2="12" y2="20"/></svg></span>`;
}


const clientRgeoCache = new Map();

function cleanClientAdminName(name) {
	return String(name || "")
		.replace(/社区发展理事会$/u, "")
		.replace(/\s*Community Development Council$/i, "")
		.trim();
}

/** 是否中国大陆 geo（HK/MO/TW 代码明确时不算，坐标精度口径不同）。 */
export function isMainlandCnGeo(geoObj) {
	if (!geoObj) return false;
	const cc = String(geoObj.countryCode || geoObj.country_code || "").trim().toUpperCase();
	if (cc) return cc === "CN";
	return /^(中国(?!香港|台湾|澳门)|China\b)/.test(
		String(geoObj.country || geoObj.location || "").trim(),
	);
}

/**
 * 浏览器端直调免密钥 BigDataCloud 客户端逆地理编码接口，补全州/省、县/郡、市/区三级精准名称
 * （专门弥补服务端 Cloudflare Worker 共享出口偶发被反查接口限流的情况）
 *
 * 中国大陆 IP 例外：国外库对国内段常给首都默认坐标，拿它反查会造出
 * 「Beijing · Xicheng District · Shichahai Subdistrict」这类假精度区县。
 * CN 只保留上游省/市两级（国内探针归属地由调用方优先覆盖），
 * 不调 BigDataCloud，并清掉已有的县/区/subdivisions 残留。
 */
export async function enrichGeoWithClientRgeo(geoObj, isEn = false) {
	const locLang = isEn ? "en" : "zh-Hans";
	if (!geoObj) return geoObj;
	if (isMainlandCnGeo(geoObj)) {
		geoObj.county = "";
		geoObj.district = "";
		geoObj.subdivisions = [];
		geoObj._clientRgeoDone = false;
		return geoObj;
	}
	if (geoObj._clientRgeoLang === locLang) return geoObj;
	const lat = Number(geoObj.lat ?? geoObj.latitude);
	const lon = Number(geoObj.lon ?? geoObj.longitude);
	if (!Number.isFinite(lat) || !Number.isFinite(lon)) return geoObj;

	if (geoObj._rawCity === undefined) geoObj._rawCity = cleanClientAdminName(geoObj.city || "");
	if (geoObj._rawCountry === undefined) geoObj._rawCountry = String(geoObj.country || "").trim();
	const cacheKey = `${lat.toFixed(2)},${lon.toFixed(2)},${locLang}`;

	try {
		let parsed = clientRgeoCache.get(cacheKey);
		if (!parsed) {
			const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
			const timer = controller ? setTimeout(() => controller.abort(), 2500) : null;
			try {
				const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&localityLanguage=${locLang}`;
				const res = await fetch(url, { signal: controller ? controller.signal : undefined });
				if (!res.ok) return geoObj;
				const data = await res.json();
				if (!data || !data.countryCode) return geoObj;

				const cc = String(data.countryCode || geoObj.countryCode || "").toUpperCase();
				// 上游没给 countryCode、反查才发现是 CN：同样不应用区县级结果
				if (cc === "CN") return geoObj;
				const countryNm = String(data.countryName || "").trim();
				const admins = Array.isArray(data.localityInfo?.administrative)
					? [...data.localityInfo.administrative]
							.filter((a) => a && a.name && Number(a.adminLevel) > 2)
							.filter((a) => !(Number(a.adminLevel) === 3 && cc !== "HK" && cc !== "MO"))
							.sort((a, b) => Number(a.adminLevel) - Number(b.adminLevel))
					: [];

				const subs = [];
				const seenLevels = new Set();
				let state = "";
				let county = "";
				let city = "";
				let district = "";

				for (const item of admins) {
					const lvl = Number(item.adminLevel);
					if (seenLevels.has(lvl)) continue;
					const nm = cleanClientAdminName(item.name);
					if (!nm) continue;
					if (countryNm && (nm === countryNm || nm === "中华人民共和国" || nm === "中国大陆")) continue;
					if (cc === "SG" && /集水|water catchment/i.test(nm)) continue;
					seenLevels.add(lvl);
					if (!subs.some((x) => x.toLowerCase() === nm.toLowerCase())) subs.push(nm);
					if (lvl === 4 && !state) state = nm;
					if (lvl === 6 && !county) county = nm;
					if ((lvl === 5 || lvl === 7 || lvl >= 8) && nm) city = nm;
					if (lvl >= 6) district = nm;
				}
				if (!state && data.principalSubdivision) {
					const s = cleanClientAdminName(data.principalSubdivision);
					if (s && !subs.some((x) => x.toLowerCase() === s.toLowerCase())) {
						state = s;
						subs.unshift(s);
					}
				}
				if (!city && data.city) {
					const c = cleanClientAdminName(data.city);
					if (c && c !== countryNm) {
						city = c;
						if (!subs.some((x) => x.toLowerCase() === c.toLowerCase())) subs.push(c);
					}
				}
				if (subs.length) {
					parsed = { countryName: countryNm, state, county, city, district, subs };
					if (clientRgeoCache.size >= 200) {
						const oldest = clientRgeoCache.keys().next().value;
						if (oldest) clientRgeoCache.delete(oldest);
					}
					clientRgeoCache.set(cacheKey, parsed);
				}
			} finally {
				if (timer) clearTimeout(timer);
			}
		}

		if (parsed && parsed.subs.length) {
			const ctry = parsed.countryName || countryNameForLang(geoObj.countryCode, isEn) || (isEn ? "" : geoObj._rawCountry || "");
			const cc = String(geoObj.countryCode || "").toUpperCase();
			// 若上游已携带 "译名 (English)"，仅提取其中的英文节点名，避免拼成 "达尔斯 (达尔斯 (The Dalles))"
			const parenAsciiMatch = String(geoObj._rawCity || "").match(/\(([A-Za-z][^)]+)\)\s*$/);
			const rawCity = parenAsciiMatch ? parenAsciiMatch[1].trim() : cleanClientAdminName(geoObj._rawCity || "");
			const subs = [...parsed.subs];
			const isCountryAscii =
				(cc === "SG" && /^singapore$/i.test(rawCity)) ||
				(cc === "HK" && /^hong kong$/i.test(rawCity)) ||
				(cc === "MO" && /^macao|macau$/i.test(rawCity));
			// 同卡地名只用当前界面语言：中文模式不再追加英文城市名，避免中英混排。
			void rawCity;
			void isCountryAscii;
			if (ctry) geoObj.country = ctry;
			geoObj.region = parsed.state || subs[0] || "";
			geoObj.county = parsed.county || "";
			geoObj.city = subs[subs.length - 1] || parsed.city || "";
			geoObj.district = parsed.district || "";
			geoObj.subdivisions = subs;
			geoObj.location = [ctry, ...subs].filter(Boolean).join(" · ") || geoObj.location;
			geoObj._clientRgeoLang = locLang;
			geoObj._clientRgeoDone = true;
		}
	} catch {
		// 浏览器端增强失败时保持服务端原结果
	}
	return geoObj;
}

/**
 * 切换中英文界面时，轻量同步「你是谁」报告中的地名语言，避免重跑全部耗时探针
 */

/** 按目标语言取国家名（不依赖当前 document.lang，语言切换中途也准）。 */
export function countryNameForLang(code, isEn) {
	const upper = String(code || "").trim().toUpperCase();
	if (!upper) return "";
	try {
		const name = new Intl.DisplayNames([isEn ? "en" : "zh-Hans"], { type: "region" }).of(upper);
		if (name && name !== upper) return name;
	} catch {}
	return isEn ? upper : COUNTRY_MAP[upper] || upper;
}

const HAS_CJK = /[\u3400-\u9fff]/;
const HAS_LETTER = /[A-Za-z]/;

/**
 * 单个地名片段是否符合界面语言：英文模式不留汉字、中文模式不留纯英文词
 * （已知译名先互译；国家代码/数字等中性片段保留）。不符合返回 ""，宁可少一级也不混排。
 */
export function localizeGeoPart(part, isEn) {
	const raw = String(part || "").trim();
	if (!raw || raw === "-" || /^\([A-Za-z]{2}\)$/.test(raw)) return "";
	const localized = localizePlaceName(raw, isEn);
	if (isEn) return HAS_CJK.test(localized) ? "" : localized;
	if (HAS_CJK.test(localized)) return localized;
	// 中文模式：纯英文地名无已知译名则丢弃；2 字母代码等中性片段保留
	return HAS_LETTER.test(localized) && localized.length > 2 ? "" : localized;
}

/**
 * 把结构化 geo 对象（country/region/city/subdivisions/location 任意组合）拼成
 * 当前语言不混排的归属地字符串。国家名按 countryCode 用 Intl 重算，
 * 省/市优先 subdivisions，其次 region/city，最后拆 location 兜底。
 */
export function localizeGeoDisplay(geo, isEn) {
	if (!geo) return "";
	const cc = String(geo.countryCode || geo.country_code || "").trim().toUpperCase();
	const country = cc ? countryNameForLang(cc, isEn) : localizeGeoPart(geo.country, isEn);
	// CN 封顶省+市两级：县/区只能来自首都质心反查的假精度，不展示
	const isCn = isMainlandCnGeo(geo);
	let subs = [];
	if (isCn && (geo.region || geo.city)) subs = [geo.region, geo.city];
	else if (Array.isArray(geo.subdivisions) && geo.subdivisions.length) subs = geo.subdivisions;
	else if (geo.region || geo.city) subs = [geo.region, geo.county, geo.city, geo.district];
	else if (geo.location) subs = String(geo.location).split(/\s*[·,，]\s*/).slice(cc || geo.country ? 1 : 0);
	if (isCn) subs = subs.slice(0, 2);
	const parts = [];
	for (const part of [country, ...subs]) {
		const localized = localizeGeoPart(part, isEn);
		if (localized && !parts.some((x) => x.toLowerCase() === localized.toLowerCase())) parts.push(localized);
	}
	return parts.join(" · ");
}

/** 只有冻结字符串时的归属地本地化：首段按国家代码重算，其余片段逐个过滤混排。 */
export function localizeGeoText(text, countryCode, isEn) {
	const raw = String(text || "").trim();
	if (!raw || raw === "-") return raw;
	const cc = String(countryCode || "").trim().toUpperCase();
	let segments = raw.split(/\s*[·,，]\s*/).filter(Boolean);
	// 国内探针空格拼地名（"中国 广东 深圳"）：含汉字且无分隔符时按空格拆
	if (segments.length === 1 && HAS_CJK.test(raw) && /\s/.test(raw) && !/\([A-Za-z]{2}\)\s*$/.test(raw)) {
		segments = raw.split(/\s+/).filter(Boolean);
	}
	const parts = [];
	segments.forEach((seg, idx) => {
		if (idx === 0 && cc) {
			const country = countryNameForLang(cc, isEn);
			if (country) parts.push(country);
			return;
		}
		const localized = localizeGeoPart(seg, isEn);
		if (localized && !parts.some((x) => x.toLowerCase() === localized.toLowerCase())) parts.push(localized);
	});
	if (!parts.length && cc) return countryNameForLang(cc, isEn);
	return parts.join(" · ");
}

/**
 * 语言切换/新数据到达时把 geo 对象重算到目标语言：有坐标先按目标语言逆地理，
 * 再用 localizeGeoDisplay 回填 location/country，保证所有展示面同语言不混排。
 */
export async function relocalizeGeoObject(geo, isEn) {
	if (!geo || typeof geo !== "object") return geo;
	await enrichGeoWithClientRgeo(geo, isEn);
	const display = localizeGeoDisplay(geo, isEn);
	if (display) geo.location = display;
	const cc = String(geo.countryCode || geo.country_code || "").trim().toUpperCase();
	if (cc) geo.country = countryNameForLang(cc, isEn);
	if (geo.region) geo.region = localizeGeoPart(geo.region, isEn);
	if (geo.city) geo.city = localizeGeoPart(geo.city, isEn);
	if (Array.isArray(geo.subdivisions)) {
		geo.subdivisions = geo.subdivisions.map((x) => localizeGeoPart(x, isEn)).filter(Boolean);
	}
	return geo;
}

/**
 * 后端错误文案本地化：后端统一返回中文 error，英文界面展示前按已知文案/模式翻译，
 * 未知文案若含汉字则降级为通用英文提示，英文模式不残留中文。
 */
const BACKEND_ERROR_EN = {
	"上游响应过大": "Upstream response too large",
	"ipquery.io 查询失败": "ipquery.io lookup failed",
	"ip.sb 查询失败": "ip.sb lookup failed",
	"ipinfo.io 查询失败": "ipinfo.io lookup failed",
	"proxycheck.io 查询失败": "proxycheck.io lookup failed",
	"Scamalytics 评分不可用": "Scamalytics score unavailable",
	"Scamalytics 评分无效": "Scamalytics score invalid",
	"net.coffee 评分不可用": "net.coffee score unavailable",
	"缺少 target": "Missing target",
	"无效的 IP 或域名": "Invalid IP or domain",
	"域名解析失败": "Domain resolution failed",
	"查询失败": "Lookup failed",
	"请求 URL 过长": "Request URL too long",
	"请求体过大": "Request body too large",
	"未知的 API 路径": "Unknown API path",
	"方法不允许": "Method not allowed",
	"代理地址不能为空": "Proxy address is empty",
	"代理认证格式应为 username:password": "Proxy auth must be username:password",
	"IPv6 地址缺少右括号": "IPv6 address missing closing bracket",
	"缺少代理主机名": "Missing proxy hostname",
	"代理主机名包含空白字符": "Proxy hostname contains whitespace",
	"端口需为 1–65535": "Port must be 1-65535",
	"代理主机为私网/保留地址，已拦截": "Proxy host is a private/reserved address (blocked)",
	"SOCKS5 握手响应超时": "SOCKS5 handshake timed out",
	"SOCKS5 代理提前关闭了连接": "SOCKS5 proxy closed the connection early",
	"连接 SOCKS5 代理超时": "Timed out connecting to SOCKS5 proxy",
	"目标不是 SOCKS5 代理（版本标识不匹配）": "Target is not a SOCKS5 proxy (version mismatch)",
	"SOCKS5 代理拒绝了提供的认证方式": "SOCKS5 proxy rejected the offered auth methods",
	"SOCKS5 代理要求用户名/密码认证": "SOCKS5 proxy requires username/password auth",
	"SOCKS5 用户名或密码过长": "SOCKS5 username or password too long",
	"SOCKS5 用户名/密码认证失败": "SOCKS5 username/password auth failed",
	"目标主机名过长": "Target hostname too long",
	"SOCKS5 CONNECT 响应格式错误": "Malformed SOCKS5 CONNECT response",
	"SOCKS5 CONNECT 响应包含未知地址类型": "SOCKS5 CONNECT response has unknown address type",
	"读取代理隧道数据超时": "Timed out reading proxy tunnel data",
	"当前环境不支持 TLS 密钥交换算法": "TLS key exchange not supported in this environment",
	"等待 TLS ServerHello 时连接被关闭": "Connection closed while waiting for TLS ServerHello",
	"目标服务要求 HelloRetryRequest，当前客户端不支持": "Target requires HelloRetryRequest (unsupported)",
	"目标服务未协商 TLS 1.3": "Target did not negotiate TLS 1.3",
	"TLS ServerHello 缺少 key_share": "TLS ServerHello missing key_share",
	"TLS ServerHello 选择了未提供的密钥交换组": "TLS ServerHello picked an unoffered key group",
	"TLS 握手解密失败（记录校验不通过）": "TLS handshake decryption failed (record check)",
	"TLS 握手校验失败（server Finished 不匹配）": "TLS handshake verification failed (server Finished mismatch)",
	"TLS 数据解密失败": "TLS data decryption failed",
	"出口检测服务未返回数据": "Exit check service returned no data",
	"出口检测服务响应格式错误": "Exit check service response malformed",
	"出口检测服务返回的不是有效 JSON": "Exit check service did not return valid JSON",
	"目标不能为空": "Target is empty",
	"缺少主机名": "Missing hostname",
	"无法解析该域名（或解析结果为私网地址）": "Could not resolve domain (or it resolves to a private address)",
	"SOCKS5 检测失败": "SOCKS5 check failed",
	"SOCKS5 握手超时": "SOCKS5 handshake timed out",
	"通过代理访问出口检测服务超时": "Timed out reaching exit check service via proxy",
	"出口检测服务未返回出口 IP": "Exit check service returned no exit IP",
	"未能从 ping.pe 获取访问 Cookie": "Could not get ping.pe access cookie",
	"缺少 target 参数": "Missing target",
	"不支持的命令": "Unsupported command",
	"无效的 IP / 域名 / 网段": "Invalid IP / domain / CIDR",
	"无效的 dig 主机名": "Invalid dig hostname",
	"无效的 DNS 服务器": "Invalid DNS server",
	"ping.pe 页面未返回检测令牌": "ping.pe page returned no check token",
	"ping.pe 未返回 MTR stream_id": "ping.pe returned no MTR stream_id",
	"ping.pe 未返回 stream_id": "ping.pe returned no stream_id",
	"无效的 stream": "Invalid stream",
	"无效的 origin": "Invalid origin",
	"无效的 MTR stream": "Invalid MTR stream",
	"无效的 MTR origin": "Invalid MTR origin",
	"轮询失败": "Polling failed",
	"MTR 轮询失败": "MTR polling failed",
	"检测任务繁忙，请稍后再试": "Check service busy; retry later",
	"MTR 启动失败": "MTR failed to start",
	"启动失败": "Failed to start",
	"检测失败": "Check failed",
	"缺少 proxyip 参数": "Missing proxyip parameter",
	"请用 POST body 传 proxy，避免密码进 URL 日志": "Send proxy via POST body so the password stays out of URL logs",
	"缺少 action 或请用 POST 检测": "Missing action; use POST to check",
	"无效的 JSON 请求体": "Invalid JSON request body",
	"缺少 proxy": "Missing proxy",
	"不支持的 action": "Unsupported action",
	"缺少 targets": "Missing targets",
	"解析超时": "Resolve timed out",
	"lang 仅支持 zh/en": "lang must be zh/en",
	"缺少 ips": "Missing ips",
	"ips 无合法 IP": "No valid IP in ips",
	"target 需为合法 IP 或域名": "target must be a valid IP or domain",
	"仅支持 IP 或域名": "Only IP or domain supported",
	"RDAP 查询失败": "RDAP lookup failed",
	"randomuser 资料不可用": "randomuser profile unavailable",
	"ipapi.co 坐标不可用": "ipapi.co coordinates unavailable",
	"缺少地址文本": "Missing address text",
	"地址坐标解析失败": "Address geocoding failed",
	"GeoIP 与 ipapi.co 均未提供坐标，地址未生成": "No coordinates from GeoIP or ipapi.co; address not generated",
	"逆地理服务暂不可用，仅回退 GeoIP 城市信息": "Reverse geocoding unavailable; fell back to GeoIP city info",
	"mode 仅支持 ip/address": "mode must be ip/address",
	"nat 需为两位国家码": "nat must be a 2-letter country code",
	"near 需为 lat,lon": "near must be lat,lon",
	"target 过长": "target too long",
	"缺少 address": "Missing address",
	"生成任务繁忙，请稍后再试": "Generator busy; retry later",
	"状态查询失败": "Status lookup failed",
	"官方状态接口无数据": "Official status API returned no data",
	"网络错误": "Network error",
	"TLS 握手期间连接被关闭": "Connection closed during TLS handshake",
	"不支持的 DNS 类型（支持 A/AAAA/CNAME/TXT/MX/NS/PTR/CAA/SOA）": "Unsupported DNS type (supported: A/AAAA/CNAME/TXT/MX/NS/PTR/CAA/SOA)",
};

export function localizeErrorText(message, isEn) {
	const raw = String(message || "").trim();
	if (!raw || !isEn) return raw;
	if (BACKEND_ERROR_EN[raw]) return BACKEND_ERROR_EN[raw];
	let out = raw
		.replace(/^只支持 socks5:\/\/（或 socks:\/\/）代理（收到 (.+):\/\/）$/, "Only socks5:// (or socks://) proxies supported (got $1://)")
		.replace(/^IPv6 地址需用方括号包裹，例如 (.+)$/, "IPv6 address must be bracketed, e.g. $1")
		.replace(/^SOCKS5 代理选择了不支持的认证方式：(.+)$/, "SOCKS5 proxy picked unsupported auth method: $1")
		.replace(/^SOCKS5 连接目标失败：(.+)$/, (m, reason) => `SOCKS5 connect failed: ${localizeErrorText(reason, true)}`)
		.replace(/^错误码 (.+)$/, "error code $1")
		.replace(/^代理返回一般性失败$/, "proxy general failure")
		.replace(/^代理规则不允许该连接$/, "proxy rules deny this connection")
		.replace(/^网络不可达$/, "network unreachable")
		.replace(/^主机不可达$/, "host unreachable")
		.replace(/^连接被拒绝$/, "connection refused")
		.replace(/^TTL 过期$/, "TTL expired")
		.replace(/^代理不支持 CONNECT 命令$/, "proxy does not support CONNECT")
		.replace(/^代理不支持该地址类型$/, "proxy does not support this address type")
		.replace(/^HKDF 扩展次数超出限制$/, "HKDF expansion limit exceeded")
		.replace(/^TLS 握手失败：(.+)$/, "TLS handshake failed: $1")
		.replace(/^TLS 告警：(.+)$/, "TLS alert: $1")
		.replace(/^不支持的 TLS 加密套件：(.+)$/, "Unsupported TLS cipher suite: $1")
		.replace(/^出口检测服务返回异常状态：(.+)$/, "Exit check service returned error status: $1")
		.replace(/^无效响应$/, "invalid response")
		.replace(/^ping\.pe 返回 HTTP (.+)$/, "ping.pe returned HTTP $1")
		.replace(/^ping\.pe 创建检测任务失败（HTTP (.+)）$/, "ping.pe failed to create check task (HTTP $1)")
		.replace(/^不支持的 DNS 类型（支持 (.+)）$/, "Unsupported DNS type (supported: $1)")
		.replace(/^locations 上游 HTTP (.+)$/, "locations upstream HTTP $1")
		.replace(/^批量解析上限为 (.+)$/, "Batch resolve limit is $1");
	if (/[\u3400-\u9fff]/.test(out)) {
		// 未知中文错误：保留其中的英文/数字片段，无则通用提示
		const ascii = out.replace(/[\u3400-\u9fff，。：；、（）【】「」]/g, " ").replace(/\s+/g, " ").trim();
		return ascii.length >= 3 ? ascii : "Request failed; please retry later";
	}
	return out;
}
