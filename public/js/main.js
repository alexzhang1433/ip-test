/**
 * 叮当 × IP Test — 独立分模块 Hash 路由主控与全功能编排
 */

import {
	CF_TIER_TARGETS,
	checkAiRegionSupport,
	checkGeminiRegionSupport,
	clearExitHistory,
	collectBrowserFingerprint,
	evaluateAiLanguageConsistency,
	evaluateAiTimezoneConsistency,
	evaluateAiTrustScore,
	evaluateGeminiTrustScore,
	fetchOfficialStatuses,
	formatColoName,
	inspectAiLeakState,
	isMainlandChinaResolver,
	loadExitHistory,
	recordExitHistory,
	runCfEdgeSpeedtest,
	runCfTierComparison,
} from "./ai-cf.js?v=7dc13b6ad3";
import { CDN_PROVIDERS, runAllCdnChecks } from "./cdn.js?v=7dc13b6ad3";
import { ALL_CLOUD_REGIONS, GCP_REGIONS, OCI_REGIONS, runCloudRegionTests } from "./cloud-regions.js?v=7dc13b6ad3";
import { runDnsChecks } from "./dns.js?v=7dc13b6ad3";
import {
	applyStaticI18n,
	formatRegionBadge,
	getLang,
	initLang,
	setLang,
	t,
} from "./i18n.js?v=7dc13b6ad3";
import { IP_SOURCES, formatWithPrivacy, runAllIpChecks } from "./ip.js?v=7dc13b6ad3";
import {
	BUILTIN_PROBE_GROUPS,
	HOME_QUICK_SITES,
	addCustomSite,
	getAllProbeGroups,
	getAllProbeItems,
	probeSingleSite,
	removeCustomSite,
	runAllProbes,
	runHomeQuickProbes,
	runProbeGroup,
	sampleSiteOnce,
} from "./probe.js?v=7dc13b6ad3";
import { renderSiteIcon } from "./site-icons.js?v=7dc13b6ad3";
import { SPLIT_GROUPS, SPLIT_SITES, runSplitMatrixChecks } from "./split-matrix.js?v=7dc13b6ad3";
import {
	copyToClipboard,
	escapeHtml,
	fetchWithTimeout,
	getPurityScoreStyle,
	maskIpAddress,
	enrichGeoWithClientRgeo,
	localizeGeoDisplay,
	localizeGeoPart,
	localizeGeoText,
	localizeErrorText,
	relocalizeGeoObject,
	countryNameForLang,
	maskLocation,
	renderCountryFlagSvg,
	renderOsIconSvg,
	showToast,
	displayMessage,
} from "./utils.js?v=7dc13b6ad3";
import { runWebRtcCheck } from "./webrtc.js?v=7dc13b6ad3";
import {
	CURATED_TRACE_PROBES,
	buildTraceTextReport,
	fetchGlobalpingLimits,
	fetchGlobalpingProbes,
	mountTraceLeafletMap,
	runGlobalpingMtr,
} from "./trace.js?v=7dc13b6ad3";
import {
	buildRealAddressText,
	loadRealAddressHistory,
	renderRealAddressHistory,
	renderRealAddressResult,
	saveRealAddressHistory,
} from "./real-address.js?v=7dc13b6ad3";
// SOCKS5 页模块懒加载（100KB，首屏不用）
let socks5Mod = null;
const loadSocks5 = () => (socks5Mod ? Promise.resolve(socks5Mod) : import("./socks5.js?v=7dc13b6ad3").then((m) => (socks5Mod = m)));
// 动态资源复用 main.js 自身的 stamp 哈希：发版换版时 CSS/Leaflet/geo 一起换版，可长缓存。
const ASSET_VERSION = new URL(import.meta.url).searchParams.get("v") || "";
const versionedAsset = (path) => (ASSET_VERSION ? `${path}?v=${ASSET_VERSION}` : path);
const stylesheetLoads = new Map();
const loadStylesheetOnce = (path) => {
	if (!stylesheetLoads.has(path)) {
		stylesheetLoads.set(path, new Promise((resolve) => {
			const link = document.createElement("link");
			link.rel = "stylesheet";
			link.href = versionedAsset(path);
			link.onload = () => resolve(true);
			link.onerror = () => resolve(false);
			document.head.appendChild(link);
		}));
	}
	return stylesheetLoads.get(path);
};
const initSocks5Ref = (param) => Promise.all([loadSocks5(), loadStylesheetOnce("/css/socks5-ref.css"), loadLeaflet().catch(() => null)]).then(([m]) => m.initSocks5Ref(param)).catch(() => {});
// 卡片导出/真实地址截图只在点开预览时加载，不进首屏。
let cardExportMod = null;
const loadCardExport = () => (cardExportMod ? Promise.resolve(cardExportMod) : import("./card-export.js?v=7dc13b6ad3").then((m) => (cardExportMod = m)));
let addressSnapshotMod = null;
const loadAddressSnapshot = () => (addressSnapshotMod ? Promise.resolve(addressSnapshotMod) : import("./real-address-snapshot.js?v=7dc13b6ad3").then((m) => (addressSnapshotMod = m)));
const rerenderSocks5Ref = () => { if (socks5Mod) socks5Mod.rerenderSocks5Ref(); };
// blockcheck / whoami 懒加载（各 87KB/140KB，进对应页才加载）
let blockcheckMod = null;
const loadBlockcheck = () => (blockcheckMod ? Promise.resolve(blockcheckMod) : import("./blockcheck.js?v=7dc13b6ad3").then((mod) => (blockcheckMod = mod)));
const stopBlockcheckBackground = () => { if (blockcheckMod) blockcheckMod.stopBlockcheckBackground(); };
const rerenderBlockcheck = () => { if (blockcheckMod) blockcheckMod.rerenderBlockcheck(); };
const getLastBlockcheck = () => (blockcheckMod ? blockcheckMod.getLastBlockcheck() : null);
const runBlockcheckCurrent = (...a) => loadBlockcheck().then((mod) => mod.runBlockcheckCurrent(...a)).catch(() => {});
let whoamiMod = null;
const loadWhoami = () => (whoamiMod ? Promise.resolve(whoamiMod) : import("./whoami.js?v=7dc13b6ad3").then((mod) => (whoamiMod = mod)));
const collectWhoamiReport = (...a) => loadWhoami().then((mod) => mod.collectWhoamiReport(...a));
const syncWhoamiReportGeoLang = (...a) => loadWhoami().then((mod) => mod.syncWhoamiReportGeoLang(...a));
// 以下同步函数只在 whoami 报告已生成（模块已加载）后调用
const evaluateDisguiseScore = (...a) => whoamiMod.evaluateDisguiseScore(...a);
const evaluateTargetSimulation = (...a) => whoamiMod.evaluateTargetSimulation(...a);
const buildPersonaBadges = (...a) => whoamiMod.buildPersonaBadges(...a);
const buildWhoamiStory = (...a) => whoamiMod.buildWhoamiStory(...a);
const buildWhoamiTextReport = (...a) => whoamiMod.buildWhoamiTextReport(...a);
const buildOpenRtbPreview = (...a) => whoamiMod.buildOpenRtbPreview(...a);
const formatHashDot = (...a) => whoamiMod.formatHashDot(...a);

const BASELINE_STORAGE_KEY = "ip-test-baseline";

const ROUTES = {
	"/": "view-home",
	"/ip": "view-intel",
	"/gfw": "view-gfw",
	"/whoami": "view-whoami",
	"/leak": "view-leak",
	"/ai": "view-ai",
	"/trace": "view-trace",
	"/link": "view-link",
	"/cloudflare": "view-cloudflare",
	"/cloud": "view-cloud",
	"/status": "view-status",
	"/whois": "view-whois",
	"/tools": "view-tools",
	"/address": "view-address",
	"/socks5": "view-socks5",
};

const ROUTE_ALIASES = {
	"/intel": "/ip",
	"/dns": "/leak",
	"/webrtc": "/leak",
	"/cdn": "/link",
	"/block": "/gfw",
	"/wall": "/gfw",
};

const NAV_GROUPS = {
	more: new Set(["/leak", "/trace", "/cloudflare", "/cloud", "/status", "/whois", "/address", "/socks5", "/tools"]),
};

const TIER1_ASNS = new Set([
	"AS174",
	"AS701",
	"AS1299",
	"AS2914",
	"AS3257",
	"AS3320",
	"AS3356",
	"AS5511",
	"AS6453",
	"AS6461",
	"AS6762",
	"AS6830",
	"AS7018",
	"AS12956",
]);

const state = {
	currentRoute: "/",
	routeParam: "",
	routeQuery: {},
	privacy: { hideIp: false, hideDomesticGeo: false, hideAllGeo: false },
	edgeProfile: null,
	ipRows: new Map(),
	homeQuickResults: new Map(),
	homeQuickTimer: null,
	homeQuickRolling: false,
	splitFilter: "all",
	splitIpFilter: "",
	splitQuery: "",
	splitResults: new Map(),
	splitGeoMap: {},
	splitAbort: null,
	splitStatus: "running", // running 检测中 / done 已检测
	domesticProbeState: "idle", // idle 未跑 / running 检测中 / done 有结果 / failed 全失败终态
	summary: {
		domesticIp: "",
		domesticGeo: "",
		domesticCode: "",
		overseasV4: "",
		overseasV4Geo: "",
		overseasV4Code: "",
		overseasV4Extra: "",
		overseasV6: "",
		overseasV6Geo: "",
		overseasV6Code: "",
		domesticV6: "",
		domesticV6Geo: "",
		domesticV6Code: "",
		overseasIpType: "",
		routingMode: "detecting",
		routingLabel: "",
	},
	webrtc: null,
	webrtcStarted: false,
	webrtcPromise: null,
	webrtcEpoch: 0,
	dnsItems: [],
	dnsStarted: false,
	dnsDone: false,
	dnsPromise: null,
	dnsEpoch: 0,
	cdnResults: new Map(),
	cdnStarted: false,
	probeResults: new Map(),
	linkStarted: false,
	linkFilter: "all",
	liveProbeTimer: null,
	liveProbeActive: false,
	liveProbeManuallyPaused: false,
	probeRunSeq: 0,
	cdnRunSeq: 0,
	cfRunSeq: 0,
	whoisRunSeq: 0,
	whoisLast: null,
	batchIntelResults: null,
	statusRunSeq: 0,
	cloudStarted: false,
	cloudRunning: false,
	cloudRunSeq: 0,
	cloudProvider: "all",
	cloudContinent: "all",
	cloudResults: new Map(),
	cloudAbort: null,
	aiStarted: false,
	aiMode: "claude",
	aiFingerprint: null,
	aiExtraRtt: new Map(),
	cfStarted: false,
	cfTierResults: new Map(),
	cfSpeedRunning: false,
	cfSpeedAbort: null,
	statusStarted: false,
	statusCategory: "all",
	officialStatuses: [],
	officialStatusState: "idle", // idle/loading/done/failed 终态
	officialStatusError: "",
	expandedStatusIds: new Set(),
	ipIntelLastData: null,
	ipIntelDnsblFilter: "all",
	ipIntelExtExpanded: false,
	ipIntelStarted: false,
	intelLeafletMap: null,
	intelLeafletTileLayer: null,
	intelMapBoundsMode: "focus",
	homeAutoIntelIp: "",
	deepIntelReqId: 0,
	userCustomLookupActive: false,
	homeIntelCache: new Map(),
	homeIntelPending: new Set(),
	homeIntelFailed: new Set(),
	userEditingLookup: false,
	whoamiStarted: false,
	whoamiCollectEpoch: 0,
	whoamiReport: null,
	whoamiGeoDetail: null,
	whoamiLastExitKey: "",
	whoamiRefreshTimer: null,
	whoamiMode: "disguise",
	whoamiSimCountry: "AUTO",
	whoamiOpenRtbExpanded: false,
	realAddressMode: "ip",
	realAddressData: null,
	realAddressHistory: [],
	realAddressLoading: false,
	realAddressReqStamp: 0,
	geoLocations: null,
	traceStarted: false,
	traceDirection: "outbound",
	traceSelectedProbe: { ...CURATED_TRACE_PROBES[0] },
	traceProbesList: [],
	traceProbeFilter: "all",
	traceProbeQuery: "",
	traceRunning: false,
	traceResult: null,
	traceMapHandle: null,
	traceQuota: null,
	baseline: null,
	lastCardDataUrl: "",
	cardModalContext: null,
	cardModalSeq: 0,
	isRunningCore: false,
	coreProbesStartedAt: 0, // 右卡「检测中」等待上限计时，超时落终态不等慢探针
	corePendingTimer: null,
};

/* ==========================================================================
   一、基础工具与格式辅助
   ========================================================================== */
function getRoutingLabel(mode) {
	if (mode === "split") {
		// 有国内出口实测数据才写国内直连；只有海外结果时只写海外代理。
		// domesticIp 有值不算证据：全局代理时国内探针出口也是海外 IP，
		// 必须归属地确为中国才算国内直连
		const hasDomesticEvidence =
			state.summary.domesticCode === "CN" ||
			state.summary.domesticV6Code === "CN" ||
			/中国|China/.test(state.summary.domesticGeo || "") ||
			SPLIT_SITES.filter((site) => site.category === "domestic").some((site) => {
				const res = state.splitResults.get(site.id);
				return res?.ok && (state.splitGeoMap[res.ip]?.countryCode || res.loc) === "CN";
			});
		return t(hasDomesticEvidence ? "statusSplit" : "statusSplitOverseas");
	}
	if (mode === "direct") return t("statusDirect");
	if (mode === "global") return t("statusGlobal");
	if (mode === "overseas") return t("statusOverseasNoDomestic");
	if (mode === "unknown") return t("statusUnknown");
	return t("statusDetecting");
}

function getIpTypeMeta(type) {
	if (type === "residential") return { cls: "residential", label: t("ipTypeResidential") };
	if (type === "business") return { cls: "business", label: t("ipTypeBusiness") };
	if (type === "hosting") return { cls: "hosting", label: t("ipTypeHosting") };
	if (type === "mobile") return { cls: "mobile", label: t("ipTypeMobile") };
	return null;
}

function dedupLocationText(locText) {
	const raw = String(locText || "").trim();
	if (!raw || raw === "-") return raw;
	const parts = raw.split(/\s*·\s*/).filter(Boolean);
	if (parts.length <= 1) return raw;
	const seen = new Set();
	const deduped = [];
	for (const part of parts) {
		const key = part.trim().toLowerCase();
		if (seen.has(key)) continue;
		seen.add(key);
		deduped.push(part.trim());
	}
	return deduped.join(" · ");
}

function renderRegionHtml(code, locText, hideGeo = false) {
	const cleanLoc = dedupLocationText(locText);
	if (hideGeo) return escapeHtml(cleanLoc);
	const badge = formatRegionBadge(code, cleanLoc);
	if (!badge) return escapeHtml(cleanLoc || "-");
	const flagHtml = renderCountryFlagSvg(badge);
	if (!cleanLoc || cleanLoc === "-" || cleanLoc.toUpperCase() === badge) {
		return `<span class="region-inline">${flagHtml}<span class="region-code-text">${escapeHtml(badge)}</span></span>`;
	}
	return `${flagHtml}${escapeHtml(cleanLoc)}`;
}

function renderDeltaBadge(currentMs, baseMs) {
	if (typeof currentMs !== "number" || typeof baseMs !== "number") return null;
	const diff = currentMs - baseMs;
	if (Math.abs(diff) <= 5) return { cls: "same", text: `${diff >= 0 ? "+" : ""}${diff}ms` };
	if (diff < 0) return { cls: "faster", text: `↓ ${diff}ms` };
	return { cls: "slower", text: `↑ +${diff}ms` };
}

function isDomesticIpByGeo(geo) {
	if (!geo) return false;
	return geo.countryCode === "CN" || /中国(?!香港|台湾|澳门)/.test(geo.location || "");
}

/**
 * 国内探针（ipip/腾讯）对该 IP 的归属地原文，如「中国 广西 柳州 电信」。
 * 国内 IP 展示优先用它：国外库对国内段常给首都默认城市/质心坐标，
 * 分流表中国行曾因此显示 Beijing · Xicheng · Shichahai 假精度。
 * 渲染时现查现用，探针与分流 geo 谁先到都不影响最终口径。
 */
// 归属地信息量：段数越多越可信；「中国 (CN)」这类只有国家名的占位最低
function geoRichness(geo) {
	const text = String(geo || "").trim();
	if (!text || text === "-") return 0;
	return text.split(/[\s·,，]+/).filter(Boolean).length;
}

function richestGeo(...candidates) {
	let best = "";
	for (const geo of candidates) {
		const text = String(geo || "").trim();
		if (!text || text === "-") continue;
		if (geoRichness(text) > geoRichness(best)) best = text;
	}
	return best;
}

function domesticProbeGeoForIp(ip) {
	if (!ip) return "";
	const s = state.summary;
	// cf-cn 先到时 domesticGeo 可能只是「中国 (CN)」占位，ipip 后到的
	// 「中国 广西 柳州 电信」段数更多，必须取最富的一份，不能先到先得
	return richestGeo(
		ip === s.domesticIp ? s.domesticGeo : "",
		ip === s.domesticV6 ? s.domesticV6Geo : "",
		...["ipip", "tencent"].map((id) => {
			const row = state.ipRows.get(id);
			return row?.ip === ip ? row.location : "";
		}),
	);
}

function getBestPublicIp() {
	return (
		state.summary.overseasV4 ||
		(!state.edgeProfile?.isLocalPreviewFallback && state.edgeProfile?.ip ? state.edgeProfile.ip : "") ||
		state.summary.domesticIp ||
		""
	);
}

// 「对比本机双栈出口」口径与首页两张出口卡一致：
// IPv4 取海外代理出口，IPv6 取双栈出口（海外 v6 优先，其次国内 v6）；
// 不拿国内直连 domesticIp 冒充第二路，也不拿公共 DNS IP 凑数。
function getDualStackExitPair() {
	const s = state.summary;
	const edge = state.edgeProfile && !state.edgeProfile.failed && !state.edgeProfile.isLocalPreviewFallback ? state.edgeProfile : null;
	const splitOk = Array.from(state.splitResults.values()).filter((r) => r?.ok && r.ip);
	const splitV4 = splitOk.find((r) => !r.ip.includes(":") && (state.splitGeoMap[r.ip]?.countryCode || r.loc) !== "CN");
	const splitV6 = splitOk.find((r) => r.ip.includes(":"));
	const edgeV4 = edge?.ip && !edge.ip.includes(":") && edge.countryCode !== "CN" ? edge.ip : "";
	const edgeV6 = edge?.ip?.includes(":") ? edge.ip : "";
	const ipv4 = [s.overseasV4, edgeV4, splitV4?.ip].find((ip) => ip && !ip.includes(":")) || "";
	const ipv6 = [s.overseasV6, s.domesticV6, edgeV6, splitV6?.ip].find((ip) => ip && ip.includes(":")) || "";
	return { ipv4, ipv6 };
}

function fmtIpPrivacy(ip) {
	if (!ip) return "-";
	return state.privacy.hideIp ? maskIpAddress(ip) : ip;
}

// AI 页中国出口卡：标签按实际 IP 版本动态匹配，探针全失败落终态不无限检测中
function chinaExitCardText(isEn) {
	const ip = state.summary.domesticIp || "";
	if (ip) {
		const ver = ip.includes(":") ? "IPv6" : "IPv4";
		return {
			label: isEn ? `China Direct ${ver}` : `中国出口 ${ver}`,
			meta:
				state.privacy.hideAllGeo || state.privacy.hideDomesticGeo
					? "-"
					: dedupLocationText(localizeGeoText(domesticProbeGeoForIp(ip) || state.summary.domesticGeo, "CN", isEn)) || "-",
		};
	}
	return {
		label: isEn ? "China Direct" : "中国出口",
		meta:
			state.domesticProbeState === "failed"
				? isEn
					? "Not detected (probes unreachable)"
					: "未检出（国内探针无响应）"
				: t("waitDom"),
	};
}

/* ==========================================================================
   二、Hash 路由器（11 个精简视图按需激活 + 旧路由别名平滑跳转）
   ========================================================================== */
function scrollToCard(elementId) {
	if (!elementId) return;
	requestAnimationFrame(() => {
		setTimeout(() => {
			document.getElementById(elementId)?.scrollIntoView({ behavior: "smooth", block: "start" });
		}, 60);
	});
}

function parseHashLocation() {
	let raw = window.location.hash || "#/";
	if (!raw || raw === "#") raw = "#/";
	let clean = raw.replace(/^#/, "");
	if (!clean.startsWith("/")) clean = `/${clean}`;

	let search = "";
	const qIndex = clean.indexOf("?");
	if (qIndex >= 0) {
		search = clean.slice(qIndex + 1);
		clean = clean.slice(0, qIndex);
	}
	const query = {};
	if (search) {
		try {
			new URLSearchParams(search).forEach((value, key) => {
				query[key] = value;
			});
		} catch {
			// 忽略非法查询串
		}
	}

	// 兼容历史 Hash 路径
	if (clean === "/probe") clean = "/link";
	if (clean === "/network") clean = "/cdn";
	if (clean === "/cli") clean = "/tools";
	if (clean === "/tool") clean = "/tools";

	const segments = clean.split("/").filter(Boolean);
	const base = segments.length ? `/${segments[0].toLowerCase()}` : "/";
	const param = segments.length > 1 ? decodeURIComponent(segments.slice(1).join("/")) : "";

	if (ROUTE_ALIASES[base]) {
		return {
			route: base,
			param: param || (base === "/ip" ? "intel" : base.slice(1)),
			query,
		};
	}

	return {
		route: ROUTES[base] ? base : "/",
		param,
		query,
	};
}

function navigateTo(route, param = "", updateHash = true, query = null) {
	try { if ("scrollRestoration" in history) history.scrollRestoration = "manual"; } catch {}
	closeCardModal();
	const aliasTarget = ROUTE_ALIASES[route];
	const safeRoute = aliasTarget || (ROUTES[route] ? route : "/");
	let effectiveParam = param || "";
	if (!effectiveParam && aliasTarget) {
		effectiveParam = route === "/ip" ? "intel" : route.slice(1);
	}

	state.currentRoute = safeRoute;
	state.routeParam = effectiveParam;
	state.routeQuery = query || {};

	// 路由切换后清理残留按钮焦点框，避免顶栏出现双高亮误解
	if (document.activeElement && document.activeElement !== document.body) {
		document.activeElement.blur?.();
	}

	// 切换视图显隐
	Object.entries(ROUTES).forEach(([r, viewId]) => {
		const el = document.getElementById(viewId);
		if (!el) return;
		const active = r === safeRoute;
		el.hidden = !active;
		el.classList.toggle("is-active", active);
	});

	// 更新顶栏 5 组导航与下拉激活态
	document.querySelectorAll(".nav-link[data-route]").forEach((a) => {
		a.classList.toggle("is-active", a.dataset.route === safeRoute);
	});
	document.querySelectorAll(".menu-nav-link[data-route]").forEach((a) => {
		a.classList.toggle("is-active", a.dataset.route === safeRoute);
	});
	document.querySelectorAll("[data-nav-trigger]").forEach((btn) => {
		const groupKey = btn.dataset.navTrigger;
		const groupSet = NAV_GROUPS[groupKey];
		btn.classList.toggle("is-active", Boolean(groupSet && groupSet.has(safeRoute)));
	});

	if (safeRoute !== "/gfw") stopBlockcheckBackground();

	// 更新浏览器 Hash（保留 #/ip/<addr> 深链可分享性）
	if (updateHash) {
		let nextHash;
		if (safeRoute === "/ip" && effectiveParam && effectiveParam !== "intel" && effectiveParam !== "split") {
			nextHash = `#/ip/${encodeURIComponent(effectiveParam)}`;
		} else if (effectiveParam && safeRoute !== "/" && safeRoute !== "/ip") {
			nextHash = `#${safeRoute}/${encodeURIComponent(effectiveParam)}`;
		} else {
			nextHash = `#${safeRoute}`;
		}
		if (window.location.hash !== nextHash) {
			try {
				history.pushState(null, "", nextHash);
			} catch {
				window.location.hash = nextHash;
			}
		}
	}

	// 非当前页自动暂停对应实时轮询与后台测速，避免后台堆积请求/刷控制台
	if (safeRoute !== "/gfw") stopBlockcheckBackground();
	if (safeRoute !== "/cloud" && state.cloudAbort) {
		state.cloudAbort.abort();
		state.cloudAbort = null;
		state.cloudRunning = false;
		state.cloudRunSeq += 1;
	}
	if (safeRoute !== "/link" && state.liveProbeActive) {
		stopContinuousProbe();
	}
	if (safeRoute !== "/link" && state.homeQuickRolling) {
		stopHomeQuickRolling();
	}

	// 触发各独立页面懒加载与参数处理
	const hasInPageTarget =
		(safeRoute === "/" && effectiveParam === "split") ||
		(safeRoute === "/leak" && (effectiveParam === "dns" || effectiveParam === "webrtc")) ||
		(safeRoute === "/link" && (effectiveParam === "cdn" || effectiveParam === "probes"));

	onEnterRoute(safeRoute, effectiveParam);
	if (!hasInPageTarget) {
		window.scrollTo({ top: 0, left: 0, behavior: "instant" });
		requestAnimationFrame(() => {
			if (state.currentRoute === safeRoute) window.scrollTo({ top: 0, left: 0, behavior: "instant" });
		});
	}
}

function onEnterRoute(route, param) {
	if (route === "/") {
		// 回首页时分流表已有国内行结果但探针没跑过：补触发补归属地
		if (SPLIT_SITES.some((s) => s.category === "domestic" && state.splitResults.get(s.id)?.ok)) {
			ensureDomesticProbed();
		}
		renderHomeBridgeSummary();
		if (param === "split") {
			scrollToCard("split-matrix-card");
		}
		return;
	}

	if (route === "/ip") {
		renderHomePurityCard();
		setTimeout(() => state.intelLeafletMap?.invalidateSize?.(), 90);
		if (param && param !== "intel" && param !== "split") {
			const input = document.getElementById("lookup-input");
			if (input) input.value = param;
			syncLookupClearBtn();
			state.userCustomLookupActive = true;
			state.userEditingLookup = false;
			runDeepIntel(param);
		} else if (!state.ipIntelLastData) {
			const preferredIp = getActiveHomePurityTarget();
			if (preferredIp) {
				state.homeAutoIntelIp = preferredIp;
				const input = document.getElementById("lookup-input");
				if (input && !state.userEditingLookup && document.activeElement !== input) {
					input.value = preferredIp;
					syncLookupClearBtn();
				}
				runDeepIntel(preferredIp, { isAuto: true });
			}
		}
		return;
	}

	if (route === "/gfw") {
		const query = state.routeQuery || {};
		loadBlockcheck().then((mod) => {
			if (state.currentRoute !== "/gfw") return;
			mod.initBlockcheckSection();
			mod.resumeBlockcheckSection?.();
			if (query.target) {
				mod.applyBlockcheckRouteParams(query);
			} else {
				mod.prefillBlockcheckTarget(getBestPublicIp());
			}
		}).catch(() => {});
		return;
	}

	if (route === "/ai") {
		ensureDomesticProbed();
		if (param === "claude" || param === "gpt" || param === "gemini") {
			state.aiMode = param;
		}
		syncAiModeButtons();
		if (!state.aiStarted) {
			state.aiStarted = true;
			runAiSection();
		} else {
			renderAiDedicatedSummary();
			renderAiConsistency();
			renderAiHistory();
		}
		return;
	}

	if (route === "/link") {
		renderLinkStatusFilterBar();
		if (!state.homeQuickStarted) {
			state.homeQuickStarted = true;
			runHomeQuickChecks();
		} else {
			renderHomeQuickGrid();
			if (!state.homeQuickRolling) startHomeQuickRolling();
		}
		if (!state.linkStarted) {
			state.linkStarted = true;
			runProbesOnly();
		} else if (!state.liveProbeActive && !state.liveProbeManuallyPaused) {
			startContinuousProbe();
		}
		if (!state.cdnStarted) {
			state.cdnStarted = true;
			runCdnOnly();
		}
		if (param === "cdn") {
			scrollToCard("link-cdn-card");
		} else if (param === "probes") {
			scrollToCard("link-probes-card");
		}
		return;
	}

	if (route === "/leak") {
		ensureDomesticProbed();
		ensureDnsProbed(false);
		renderDnsList();
		ensureWebRtcProbed(false);
		renderWebRtcView();
		if (param === "dns") {
			scrollToCard("leak-dns-card");
		} else if (param === "webrtc") {
			scrollToCard("leak-webrtc-card");
		}
		return;
	}

	if (route === "/cloudflare") {
		if (!state.cfStarted) {
			state.cfStarted = true;
			runCfSection();
		} else {
			renderCfOverview();
			renderCfTierRows();
			renderCfHistory();
		}
		return;
	}

	if (route === "/cloud") {
		if (!state.cloudStarted) {
			state.cloudStarted = true;
			startCloudTests(ALL_CLOUD_REGIONS);
		} else if (!state.cloudRunning && ALL_CLOUD_REGIONS.some((r) => !state.cloudResults.has(r.key))) {
			// 离页中断后回页：只补测未完成机房，不再冻结在「检测中」
			startCloudTests(ALL_CLOUD_REGIONS.filter((r) => !state.cloudResults.has(r.key)));
		} else {
			renderCloudSection();
		}
		return;
	}

	if (route === "/status") {
		if (!state.statusStarted) {
			state.statusStarted = true;
			runStatusSection(false);
		} else {
			renderOfficialStatusBoard();
		}
		return;
	}

	if (route === "/whois") {
		if (param) {
			const input = document.getElementById("whois-input");
			if (input) input.value = param;
			runWhoisLookup(param);
		}
		return;
	}

	if (route === "/whoami") {
		state.whoamiStarted = true;
		runWhoamiDiagnostics();
		return;
	}

	if (route === "/address") {
		const seen = new Set();
		state.realAddressHistory = loadRealAddressHistory().filter((item) => {
			const key = `${item.mode || "ip"}|${item.target || ""}`;
			if (seen.has(key)) return false;
			seen.add(key);
			return true;
		});
		saveRealAddressHistory(state.realAddressHistory);
		renderRealAddressResultPanel();
		renderRealAddressHistoryPanel();
		if (!state.realAddressLoading) runRealAddressGenerate();
		return;
	}

	if (route === "/socks5") {
		initSocks5Ref(param || "");
		return;
	}

	if (route === "/trace") {
		setTimeout(() => state.traceMapHandle?.map?.invalidateSize?.(), 80);
		if (!state.traceStarted) {
			state.traceStarted = true;
			initTraceSection();
		} else {
			renderTraceView();
		}
		return;
	}

	if (route === "/tools") {
		renderDiagnosticReport();
	}
}

function initRouter() {
	document.addEventListener("click", (e) => {
		const link = e.target.closest("a[data-route], a[data-route-link]");
		if (!link) return;
		const route = link.dataset.route || link.dataset.routeLink || "/";
		e.preventDefault();
		closeDropdownMenus();
		navigateTo(route, link.dataset.routeParam || "", true);
	});

	window.addEventListener("hashchange", () => {
		closeDropdownMenus();
		const { route, param, query } = parseHashLocation();
		navigateTo(route, param, false, query);
	});

	const { route, param, query } = parseHashLocation();
	navigateTo(route, param, false, query);
}

/* ==========================================================================
   三、基准对比、皮肤、语言与隐私保护
   ========================================================================== */
function loadBaseline() {
	try {
		const raw = sessionStorage.getItem(BASELINE_STORAGE_KEY);
		if (raw) state.baseline = JSON.parse(raw);
	} catch {
		state.baseline = null;
	}
	updateBaselineUi();
}

function saveCurrentAsBaseline() {
	const probes = {};
	for (const [id, res] of state.probeResults.entries()) {
		if (res?.ok && typeof res.latency === "number") probes[id] = res.latency;
	}
	const groupAvg = {};
	for (const group of BUILTIN_PROBE_GROUPS) {
		const okList = group.items
			.map((i) => state.probeResults.get(i.id))
			.filter((r) => r?.ok && typeof r.latency === "number");
		if (okList.length) {
			groupAvg[group.id] = Math.round(
				okList.reduce((acc, r) => acc + r.latency, 0) / okList.length,
			);
		}
	}

	state.baseline = {
		savedAt: new Date().toLocaleTimeString(),
		domesticIp: state.summary.domesticIp,
		overseasV4: state.summary.overseasV4,
		v6: state.summary.overseasV6 || state.summary.domesticV6,
		probes,
		groupAvg,
	};
	try {
		sessionStorage.setItem(BASELINE_STORAGE_KEY, JSON.stringify(state.baseline));
	} catch {
		// 忽略
	}
	updateBaselineUi();
	renderSummaryCards();
	refreshAllProbeCards();
	showToast(t("baselineSaved"));
}

function clearBaseline() {
	state.baseline = null;
	try {
		sessionStorage.removeItem(BASELINE_STORAGE_KEY);
	} catch {
		// 忽略
	}
	updateBaselineUi();
	renderSummaryCards();
	refreshAllProbeCards();
	showToast(t("baselineCleared"));
}

function updateBaselineUi() {
	const btn = document.getElementById("btn-toggle-baseline");
	const btnText = document.getElementById("btn-baseline-text");
	const banner = document.getElementById("baseline-banner");
	const timeEl = document.getElementById("baseline-time");

	const active = Boolean(state.baseline);
	btn?.classList.toggle("is-active", active);
	if (btnText) btnText.textContent = active ? t("btnPinnedBaseline") : t("btnPinBaseline");
	banner?.classList.toggle("is-active", active);
	if (timeEl && state.baseline?.savedAt) timeEl.textContent = `Pinned @ ${state.baseline.savedAt}`;
}

function syncLangButton() {
	const label = document.getElementById("lang-btn-label");
	if (label) label.textContent = getLang() === "en" ? "中" : "EN";
}

function closeDropdownMenus() {
	const privacyBtn = document.getElementById("btn-privacy-menu");
	const privacyMenu = document.getElementById("privacy-menu");

	privacyMenu?.classList.remove("is-open");
	privacyBtn?.setAttribute("aria-expanded", "false");

	document.querySelectorAll("[data-nav-trigger]").forEach((btn) => {
		const id = btn.getAttribute("aria-controls");
		if (id) document.getElementById(id)?.classList.remove("is-open");
		btn.setAttribute("aria-expanded", "false");
	});
}

/** intel 对象连同多源对照行一起重算到当前语言（坐标逆地理 + 混排过滤）。 */
async function relocalizeIntelGeo(data, isEn) {
	if (!data) return data;
	await relocalizeGeoObject(data, isEn);
	const sources = data.geoCompare?.sources || [];
	await Promise.all(sources.map((src) => relocalizeGeoObject(src, isEn)));
	return data;
}

/**
 * 语言切换后把所有已缓存 geo 重算到新语言：home intel、分流表、IP 体检、
 * whoami 详情，并回填首页右卡/双栈卡的冻结字符串，最后重绘各动态区。
 * 静态 data-i18n 只换标题，动态行（纯净度预览、归属地）必须靠这里刷新。
 */
async function relocalizeAllGeo() {
	const isEn = getLang() === "en";
	const jobs = [];
	for (const intel of state.homeIntelCache.values()) jobs.push(relocalizeIntelGeo(intel, isEn));
	for (const geo of state.splitGeoMap ? Object.values(state.splitGeoMap) : []) jobs.push(relocalizeGeoObject(geo, isEn));
	if (state.whoamiGeoDetail) jobs.push(relocalizeIntelGeo(state.whoamiGeoDetail, isEn));
	if (state.ipIntelLastData?.data && !state.homeIntelCache.has(state.ipIntelLastData.data.ip)) {
		jobs.push(relocalizeIntelGeo(state.ipIntelLastData.data, isEn));
	}
	await Promise.all(jobs);
	if (getLang() !== (isEn ? "en" : "zh")) return; // 切换途中又切回，丢弃过期回填
	const s = state.summary;
	const overIntel = s.overseasV4 ? state.homeIntelCache.get(s.overseasV4) : null;
	if (overIntel?.location) s.overseasV4Geo = overIntel.location;
	// 国内归属地保留国内探针原文，展示时按语言翻译地名；
	// 不用 intel 国外库结果覆盖（国内段常是首都默认定位的假精度）
	for (const [ipKey, geoKey] of [["overseasV6", "overseasV6Geo"], ["domesticV6", "domesticV6Geo"]]) {
		const ip = s[ipKey];
		const geo = ip ? state.splitGeoMap?.[ip] || state.homeIntelCache.get(ip) : null;
		// 国内 v6 已有探针归属地时同样不被国外库覆盖，只在为空时兜底
		if (geo?.location && (ipKey !== "domesticV6" || !String(s[geoKey] || "").trim() || s[geoKey] === "-")) {
			s[geoKey] = geo.location;
		}
	}
	renderHero();
	renderSummaryCards();
	renderHomeBridgeSummary();
	renderSplitMatrixRows();
	renderUniqueExitPills();
	if (state.batchIntelResults) renderBatchIntelResult(state.batchIntelResults);
	else if (state.ipIntelLastData) renderIpIntelResult(state.ipIntelLastData.data, state.ipIntelLastData.rdap);
	if (state.aiStarted) {
		renderAiDedicatedSummary();
		renderAiConsistency();
	}
	if (state.whoamiReport) {
		syncWhoamiReportGeoLang(state.whoamiReport, state, isEn).then(() => renderWhoamiView());
	}
	renderDiagnosticReport();
}

function rerenderDynamicLanguageViews() {
	updateBaselineUi();
	renderHero();
	renderSummaryCards();
	renderHomePurityCard();
	renderHomeBridgeSummary();
	renderHomeQuickGrid();
	renderUniqueExitPills();
	renderSplitFilterBar();
	renderSplitMatrixRows();
	IP_SOURCES.forEach((src) => {
		const row = document.getElementById(`ip-row-${src.id}`);
		const nameEl = row?.querySelector(".ip-source-name");
		if (nameEl) nameEl.textContent = getLang() === "en" ? src.nameEn || src.name : src.name;
		const data = state.ipRows.get(src.id);
		if (data) updateIpRowDom(src, data);
		else {
			const tagEl = row?.querySelector(".ip-source-tag");
			if (tagEl) tagEl.textContent = getLang() === "en" ? src.tagEn || src.tag : src.tag;
		}
	});
	renderIntelHistoryBar();
	if (state.batchIntelResults) {
		renderBatchIntelResult(state.batchIntelResults);
	} else if (state.ipIntelLastData) {
		renderIpIntelResult(state.ipIntelLastData.data, state.ipIntelLastData.rdap);
	}
	// address 结果/历史、whois 结果、CDN 卡片都是动态渲染，切语言必须重绘，
	// 否则静态标题已切英文、结果区还留上一语言（address 页中文残留根因）
	renderRealAddressResultPanel();
	renderRealAddressHistoryPanel();
	if (state.whoisLast) renderWhoisResult(state.whoisLast);
	CDN_PROVIDERS.forEach((provider) => {
		const res = state.cdnResults.get(provider.id);
		if (res) updateCdnCardDom(provider, res);
	});
	// 已缓存 geo（右卡/分流表/多源对照/whoami/纯净度行）按新语言重算后重绘
	void relocalizeAllGeo();
	if (state.aiStarted) {
		renderAiDedicatedSummary();
		renderAiConsistency();
		renderAiHistory();
	}
	if (state.linkStarted) {
		renderLinkStatusFilterBar();
		rebuildProbeGroupsDom();
		refreshAllProbeCards();
	}
	if (state.dnsStarted) renderDnsList();
	if (state.webrtcStarted) renderWebRtcView();
	if (state.cfStarted) {
		renderCfOverview();
		renderCfTierRows();
		renderCfHistory();
	}
	if (state.cloudStarted) renderCloudSection();
	if (state.statusStarted) renderOfficialStatusBoard();
	updateStatusNavBadge();
	if (state.whoamiReport) {
		renderWhoamiView();
		syncWhoamiReportGeoLang(state.whoamiReport, state, getLang() === "en").then(() => {
			renderWhoamiView();
		});
	}
	updateProbeCountLabels();
	if (state.traceStarted) {
		renderTraceProbeSummary();
		renderTraceProbeDrawerList();
		const quotaPill = document.getElementById("trace-quota-pill");
		if (quotaPill && state.traceQuota) {
			quotaPill.textContent = getLang() === "en" ? `Globalping: ${state.traceQuota.remaining}/${state.traceQuota.limit} left this hour` : `Globalping 剩余 ${state.traceQuota.remaining}/${state.traceQuota.limit} 次/小时`;
		}
		const traceStartBtn = document.getElementById("btn-trace-start");
		if (traceStartBtn && !state.traceRunning) traceStartBtn.textContent = t("traceStartBtn");
		renderTraceView();
	}
	rerenderBlockcheck();
	rerenderSocks5Ref();
	renderDiagnosticReport();
}

function initMenus() {
	const privacyBtn = document.getElementById("btn-privacy-menu");
	const privacyMenu = document.getElementById("privacy-menu");
	const langBtn = document.getElementById("btn-lang-toggle");

	const toggleMenu = (btn, menu) => {
		const willOpen = !menu?.classList.contains("is-open");
		closeDropdownMenus();
		if (willOpen && menu) {
			menu.classList.add("is-open");
			btn?.setAttribute("aria-expanded", "true");
		}
	};

	privacyBtn?.addEventListener("click", (e) => {
		e.stopPropagation();
		toggleMenu(privacyBtn, privacyMenu);
	});

	document.querySelectorAll("[data-nav-trigger]").forEach((btn) => {
		btn.addEventListener("click", (e) => {
			e.stopPropagation();
			const menuId = btn.getAttribute("aria-controls");
			const menu = menuId ? document.getElementById(menuId) : null;
			toggleMenu(btn, menu);
		});
	});

	privacyMenu?.addEventListener("click", (e) => e.stopPropagation());

	langBtn?.addEventListener("click", () => {
		const next = getLang() === "zh" ? "en" : "zh";
		setLang(next);
		syncLangButton();
		rerenderDynamicLanguageViews();
	});

	document.addEventListener("click", closeDropdownMenus);
	document.addEventListener("keydown", (e) => {
		if (e.key === "Escape") {
			closeDropdownMenus();
			closeCardModal();
		}
	});

	document.documentElement.dataset.theme = "light";
	document.documentElement.dataset.skin = "plus";
	initLang();
	applyStaticI18n();
	updateProbeCountLabels();
	syncLangButton();
}

function initPrivacyToggles() {
	const ipToggle = document.getElementById("toggle-hide-ip");
	const aiIpToggle = document.getElementById("ai-hide-ip-toggle");
	const domGeoToggle = document.getElementById("toggle-hide-domestic-geo");
	const allGeoToggle = document.getElementById("toggle-hide-all-geo");
	const privacyBtn = document.getElementById("btn-privacy-menu");

	const syncPrivacy = () => {
		state.privacy.hideIp = Boolean(ipToggle?.checked);
		if (aiIpToggle) aiIpToggle.checked = state.privacy.hideIp;
		state.privacy.hideDomesticGeo = Boolean(domGeoToggle?.checked);
		state.privacy.hideAllGeo = Boolean(allGeoToggle?.checked);

		const hasAny =
			state.privacy.hideIp || state.privacy.hideDomesticGeo || state.privacy.hideAllGeo;
		privacyBtn?.classList.toggle("has-badge", hasAny);

		renderHero();
		renderSummaryCards();
		renderUniqueExitPills();
		renderSplitMatrixRows();
		renderHomeBridgeSummary();
		IP_SOURCES.forEach((src) => {
			const data = state.ipRows.get(src.id);
			if (data) updateIpRowDom(src, data);
		});
		if (state.dnsStarted) renderDnsList();
		if (state.webrtcStarted) renderWebRtcView();
		if (state.cfStarted) {
			renderCfOverview();
			renderCfTierRows();
			renderCfHistory();
		}
		if (state.aiStarted) {
			renderAiDedicatedSummary();
			renderAiConsistency();
			renderAiHistory();
		}
		renderDiagnosticReport();
	};

	ipToggle?.addEventListener("change", syncPrivacy);
	aiIpToggle?.addEventListener("change", () => {
		if (ipToggle) ipToggle.checked = Boolean(aiIpToggle.checked);
		syncPrivacy();
	});
	domGeoToggle?.addEventListener("change", syncPrivacy);
	allGeoToggle?.addEventListener("change", syncPrivacy);
}

/* ==========================================================================
   四、首页 (#/)：Hero、3 站快览条、去重出口汇总、20 站分流透视表
   ========================================================================== */
function getRouteColorMap() {
	const uniqueIps = [];
	const pushIp = (ip) => {
		if (ip && !uniqueIps.includes(ip) && !ip.includes("检测") && !ip.includes("失败")) {
			uniqueIps.push(ip);
		}
	};

	pushIp(state.summary.domesticIp);
	pushIp(state.summary.overseasV4);
	pushIp(state.summary.overseasV6 || state.summary.domesticV6);

	for (const site of SPLIT_SITES) {
		const res = state.splitResults.get(site.id);
		if (res?.ok && res.ip) pushIp(res.ip);
	}
	for (const src of IP_SOURCES) {
		const r = state.ipRows.get(src.id);
		if (r?.ok && r.ip) pushIp(r.ip);
	}

	const map = new Map();
	uniqueIps.forEach((ip, idx) => {
		map.set(ip, idx % 5);
	});
	return { uniqueIps, colorMap: map };
}

function buildSparklineHtml(history = [], jitter = null, maxDots = 10) {
	const padded = [];
	const slice = history.slice(-maxDots);
	for (const v of slice) padded.push(v);
	for (let i = slice.length; i < maxDots; i += 1) padded.push(undefined);

	const lastMeasuredIdx = slice.length > 0 ? slice.length - 1 : -1;

	const dots = padded
		.map((ms, idx) => {
			const latestCls = idx === lastMeasuredIdx ? " is-latest" : "";
			if (ms === undefined) return `<span class="spark-dot is-empty"></span>`;
			if (ms === null) return `<span class="spark-dot is-bad${latestCls}"></span>`;
			if (ms < 120) return `<span class="spark-dot is-good${latestCls}" title="${ms}ms"></span>`;
			if (ms < 350) return `<span class="spark-dot is-warn${latestCls}" title="${ms}ms"></span>`;
			return `<span class="spark-dot is-bad${latestCls}" title="${ms}ms"></span>`;
		})
		.join("");

	const jitterHtml =
		typeof jitter === "number" ? `<span class="spark-jitter num">±${jitter}ms</span>` : "";

	return `<span class="sparkline-dots">${dots}</span>${jitterHtml}`;
}

function renderHomeQuickGrid() {
	const grid = document.getElementById("home-quick-grid");
	if (!grid) return;
	const isEn = getLang() === "en";

	grid.innerHTML = HOME_QUICK_SITES.map((site) => {
		const res = state.homeQuickResults.get(site.id);
		const name = isEn ? site.nameEn : site.name;
		let badgeHtml = `<span class="latency-badge loading is-loading-pulse">...</span>`;
		if (res) {
			if (!res.ok || res.latency === null) {
				badgeHtml = `<span class="latency-badge bad">${escapeHtml(t("timeout"))}</span>`;
			} else {
				const lvl = res.latency < 120 ? "good" : res.latency < 350 ? "warn" : "bad";
				badgeHtml = `<span class="latency-badge ${lvl}">${res.latency} ms</span>`;
			}
		}
		return `
			<div class="home-quick-tile">
				<div class="home-quick-top">
					${renderSiteIcon(site.icon, name, "is-sm")}
					<span class="home-quick-name">${escapeHtml(name)}</span>
				</div>
				<div class="home-quick-bottom">
					<span class="home-quick-dots">${buildSparklineHtml(res?.history || [], null, 6)}</span>
					${badgeHtml}
				</div>
			</div>
		`;
	}).join("");
}

function renderUniqueExitPills() {
	const container = document.getElementById("unique-exits-list");
	if (!container) return;

	const { uniqueIps, colorMap } = getRouteColorMap();
	if (!uniqueIps.length) {
		container.innerHTML = `<span class="card-subtitle is-loading-pulse">${escapeHtml(t("uniqueExitsLoading"))}</span>`;
		return;
	}

	const isEn = getLang() === "en";
	const splitIpCounts = new Map();
	for (const r of state.splitResults.values()) {
		if (r?.ok && r.ip) {
			splitIpCounts.set(r.ip, (splitIpCounts.get(r.ip) || 0) + 1);
		}
	}

	container.innerHTML = "";
	for (const ip of uniqueIps) {
		const geo = state.splitGeoMap[ip];
		const cc =
			geo?.countryCode ||
			(ip === state.summary.domesticIp
				? state.summary.domesticCode
				: ip === state.summary.overseasV4
					? state.summary.overseasV4Code
					: ip === state.summary.overseasV6
						? state.summary.overseasV6Code
						: ip === state.summary.domesticV6
							? state.summary.domesticV6Code
							: "");
		const displayIp = fmtIpPrivacy(ip);
		const colorIdx = colorMap.get(ip) ?? 0;
		const hitCount = splitIpCounts.get(ip) || 0;
		const isFiltered = state.splitIpFilter === ip;

		const wrap = document.createElement("div");
		wrap.className = `unique-exit-pill-wrap${isFiltered ? " is-filtered" : ""}`;

		const inspectBtn = document.createElement("button");
		inspectBtn.type = "button";
		inspectBtn.className = "unique-exit-pill";
		inspectBtn.title = isEn ? `Inspect ${displayIp}` : `点击查看 ${displayIp} 的 IP 评分详情`;
		inspectBtn.innerHTML = `
			<span class="route-dot route-color-${colorIdx}"></span>
			${cc ? `<span class="region-inline">${renderCountryFlagSvg(cc)}<span class="region-code-text">${escapeHtml(cc)}</span></span>` : ""}
			<span class="mono">${escapeHtml(displayIp)}</span>
			${hitCount > 0 ? `<span class="unique-exit-count num">${hitCount}${isEn ? (hitCount === 1 ? " site" : " sites") : " 站"}</span>` : `<span class="unique-exit-count">${isEn ? "Probe" : "探针"}</span>`}
		`;
		inspectBtn.addEventListener("click", () => {
			navigateTo("/ip", ip, true);
		});
		wrap.appendChild(inspectBtn);

		if (hitCount > 0) {
			const filterBtn = document.createElement("button");
			filterBtn.type = "button";
			filterBtn.className = `unique-exit-filter-btn${isFiltered ? " is-active" : ""}`;
			filterBtn.textContent = isFiltered ? (isEn ? "All" : "取消") : (isEn ? "Filter" : "筛选");
			filterBtn.title = isEn ? "Filter split table by this exit IP" : "按此出口 IP 筛选下方分流表";
			filterBtn.addEventListener("click", () => {
				state.splitIpFilter = isFiltered ? "" : ip;
				renderUniqueExitPills();
				renderSplitMatrixRows();
			});
			wrap.appendChild(filterBtn);
		}

		container.appendChild(wrap);
	}
}

function renderSplitFilterBar() {
	const bar = document.getElementById("split-filter-bar");
	if (!bar) return;
	const isEn = getLang() === "en";

	bar.innerHTML = SPLIT_GROUPS.map((g) => {
		const count =
			g.id === "all"
				? SPLIT_SITES.length
				: SPLIT_SITES.filter((s) => s.category === g.id).length;
		const active = state.splitFilter === g.id ? "is-active" : "";
		return `<button type="button" class="filter-chip ${active}" data-split-cat="${g.id}">${escapeHtml(isEn ? g.labelEn : g.labelZh)} (${count})</button>`;
	}).join("");

	bar.querySelectorAll("[data-split-cat]").forEach((btn) => {
		btn.addEventListener("click", () => {
			state.splitFilter = btn.dataset.splitCat;
			renderSplitFilterBar();
			renderSplitMatrixRows();
		});
	});
}

function renderSplitMatrixRows() {
	const tbody = document.getElementById("split-matrix-body");
	if (!tbody) return;

	const isEn = getLang() === "en";
	const { colorMap } = getRouteColorMap();
	const q = state.splitQuery.trim().toLowerCase();
	const sites = SPLIT_SITES.filter((s) => {
		if (state.splitFilter !== "all" && s.category !== state.splitFilter) return false;
		if (q) {
			const hay = `${s.name} ${s.nameEn} ${s.domain}`.toLowerCase();
			if (!hay.includes(q)) return false;
		}
		if (state.splitIpFilter) {
			const res = state.splitResults.get(s.id);
			if (!res?.ok || res.ip !== state.splitIpFilter) return false;
		}
		return true;
	});

	const catLabelMap = new Map(SPLIT_GROUPS.map((g) => [g.id, isEn ? g.labelEn : g.labelZh]));

	tbody.innerHTML = "";
	for (const site of sites) {
		const tr = document.createElement("tr");
		tr.id = `split-row-${site.id}`;
		const res = state.splitResults.get(site.id);
		const catName = catLabelMap.get(site.category) || site.category;
		const siteName = isEn ? site.nameEn : site.name;

		let ipHtml = `<span class="ip-value is-muted is-loading-pulse">${escapeHtml(t("loading"))}</span>`;
		let coloHtml = `<span class="card-subtitle">-</span>`;
		let geoHtml = `<span class="card-subtitle">-</span>`;

		if (res) {
			if (!res.ok) {
				const reasonText =
					res.error && res.error.startsWith("HTTP ")
						? (isEn ? `Restricted (${res.error})` : `受限 (${res.error})`)
						: t("timeout");
				ipHtml = `<span class="ip-value is-error">${escapeHtml(reasonText)}</span>`;
			} else {
				const colorIdx = colorMap.get(res.ip) ?? 0;
				const displayIp = fmtIpPrivacy(res.ip);
				ipHtml = `
					<span class="route-ip-tag">
						<span class="route-dot route-color-${colorIdx}"></span>
						<span class="ip-value" data-copy-ip="${escapeHtml(res.ip)}">${escapeHtml(displayIp)}</span>
					</span>
				`;
				coloHtml = `<span class="colo-pill">${escapeHtml(res.colo)}</span> <span class="card-subtitle num">${res.rtt}ms</span>`;

				const geo = state.splitGeoMap[res.ip];
				// 国内 IP 归属地以国内探针为准（英文翻译地名），不用国外库首都默认定位
				const probeGeo = domesticProbeGeoForIp(res.ip);
				const isDom = site.category === "domestic" || isDomesticIpByGeo(geo) || Boolean(probeGeo);
				const hideGeo = state.privacy.hideAllGeo || (state.privacy.hideDomesticGeo && isDom);
				if (geo || probeGeo) {
					const localizedLoc =
						(probeGeo ? localizeGeoText(probeGeo, "CN", isEn) : "") ||
						localizeGeoDisplay(geo, isEn) ||
						localizeGeoText(geo?.location, geo?.countryCode || res.loc, isEn);
					// 国内探针归属地尾巴的运营商拆到第二行 ISP 专用位置（同 HostPapa），
					// 第一行只留国家·省·市；中文补全称（电信→中国电信）
					const carrierMap = {
						电信: ["中国电信", "China Telecom"],
						中国电信: ["中国电信", "China Telecom"],
						"China Telecom": ["中国电信", "China Telecom"],
						联通: ["中国联通", "China Unicom"],
						中国联通: ["中国联通", "China Unicom"],
						"China Unicom": ["中国联通", "China Unicom"],
						移动: ["中国移动", "China Mobile"],
						中国移动: ["中国移动", "China Mobile"],
						"China Mobile": ["中国移动", "China Mobile"],
						广电: ["中国广电", "China Broadnet"],
						"China Broadnet": ["中国广电", "China Broadnet"],
						铁通: ["中国铁通", "China Tietong"],
						"China Tietong": ["中国铁通", "China Tietong"],
					};
					const locParts = localizedLoc.split(" · ");
					const carrier = probeGeo && locParts.length >= 3 ? carrierMap[locParts[locParts.length - 1]] : null;
					const locOnly = carrier ? locParts.slice(0, -1).join(" · ") : localizedLoc;
					const locText = hideGeo ? maskLocation(locOnly, isDom) : locOnly;
					// 探针归属地已含运营商时不再叠国外库的 CHINANET BACKBONE 第二行
					const ispText = hideGeo ? "" : carrier ? carrier[isEn ? 1 : 0] : probeGeo && locParts.length >= 3 ? "" : geo?.isp;
					geoHtml = `
						<div>${renderRegionHtml(probeGeo ? "CN" : geo?.countryCode || res.loc, locText, hideGeo)}</div>
						${ispText ? `<div class="ip-extra">${escapeHtml(ispText)}</div>` : ""}
					`;
				} else if (res.loc) {
					geoHtml = renderRegionHtml(res.loc, hideGeo ? maskLocation(res.loc, isDom) : res.loc, hideGeo);
				}
			}
		}

		tr.innerHTML = `
			<td>
				<div class="site-cell">
					${renderSiteIcon(site.icon, siteName, "is-sm")}
					<span class="site-name-text">${escapeHtml(siteName)}</span>
					<span class="site-cat-pill ${escapeHtml(site.category)}">${escapeHtml(catName)}</span>
				</div>
				<div class="ip-extra mono">${escapeHtml(site.domain)}</div>
			</td>
			<td>${ipHtml}</td>
			<td>${coloHtml}</td>
			<td>${geoHtml}</td>
		`;

		tr.querySelector("[data-copy-ip]")?.addEventListener("click", (e) => {
			const rawIp = e.currentTarget.dataset.copyIp;
			if (rawIp) copyToClipboard(rawIp, `${siteName} IP`);
		});

		tbody.appendChild(tr);
	}

	const okCount = Array.from(state.splitResults.values()).filter((r) => r.ok).length;
	const sumEl = document.getElementById("split-matrix-summary");
	if (sumEl) sumEl.textContent = `${okCount}/${SPLIT_SITES.length}`;
}

function renderHero() {
	const p = state.edgeProfile;
	const ipEl = document.getElementById("hero-ip");
	const locEl = document.getElementById("hero-location");
	const asnEl = document.getElementById("hero-asn");
	const rttEl = document.getElementById("hero-rtt");
	const coloEl = document.getElementById("hero-colo-badge");
	const protoEl = document.getElementById("hero-proto-badge");
	const labelEl = document.getElementById("hero-label");
	const typeBadgeEl = document.getElementById("hero-ip-type-badge");

	if (!p) {
		if (ipEl) {
			ipEl.textContent = t("loading");
			ipEl.classList.add("is-loading-pulse");
		}
		return;
	}

	const isDomesticEdge = p.countryCode === "CN" || p.country === "CN" || /中国/.test(p.location || "");
	const cachedEdgeIntel = !p.isLocalPreviewFallback && !p.failed && p.ip ? state.homeIntelCache.get(p.ip) : null;
	const heroIsEn = getLang() === "en";
	const edgeLocResolved = cachedEdgeIntel
		? localizeGeoDisplay(cachedEdgeIntel, heroIsEn) || cachedEdgeIntel.location
		: localizeGeoText(p.location, p.countryCode, heroIsEn) || p.location;
	// 直连判定必须本站出口归属地在中国：全局代理时本站出口是海外 v6，
	// 国内探针也被代理带出同一海外 IP（domesticV6 与本站出口相等），
	// 只比 IP 相等会误报「当前命中直连分流」
	const isDirectSplitEdge = Boolean(
		!p.isLocalPreviewFallback &&
			!p.failed &&
			p.ip &&
			isDomesticEdge &&
			state.summary.overseasV4 &&
			p.ip !== state.summary.overseasV4,
	);
	const shouldHideGeo =
		state.privacy.hideAllGeo || (state.privacy.hideDomesticGeo && isDomesticEdge);
	const { displayIp, displayLocation } = formatWithPrivacy(
		{ ip: p.ip, location: edgeLocResolved, isDomestic: isDomesticEdge },
		state.privacy,
	);

	if (labelEl) {
		const baseLabel = p.isLocalPreviewFallback
			? `${t("heroEdgeLabel")} (${t("heroLocalPreview")})`
			: `${t("heroEdgeLabel")} (${window.location.host})`;
		labelEl.textContent = isDirectSplitEdge ? `${baseLabel} · ${t("heroDirectRuleHit")}` : baseLabel;
	}
	if (ipEl) {
		ipEl.textContent = displayIp || "-";
		ipEl.classList.remove("is-loading-pulse");
	}
	if (locEl) locEl.innerHTML = renderRegionHtml(p.countryCode, displayLocation, shouldHideGeo);
	if (asnEl) asnEl.textContent = p.asn || "-";
	if (rttEl) rttEl.textContent = typeof p.rtt === "number" ? `${p.rtt} ms` : "-";
	if (coloEl) coloEl.textContent = p.colo && p.colo !== "-" ? `CF ${p.colo}` : "CF Edge";
	if (protoEl) {
		const parts = [p.httpProtocol, p.tlsVersion].filter((v) => v && v !== "-");
		protoEl.textContent = parts.length ? parts.join(" · ") : p.version || "-";
	}

	if (typeBadgeEl) {
		const resolvedType =
			cachedEdgeIntel?.ipType ||
			(p.ip === state.summary.overseasV4 || p.isLocalPreviewFallback ? state.summary.overseasIpType : "");
		const typeMeta = getIpTypeMeta(resolvedType);
		if (typeMeta) {
			typeBadgeEl.hidden = false;
			typeBadgeEl.className = `ip-type-badge ${typeMeta.cls}`;
			typeBadgeEl.textContent = typeMeta.label;
		} else {
			typeBadgeEl.hidden = true;
		}
	}
}

function renderSummaryCards() {
	const overIpEl = document.getElementById("summary-overseas-v4");
	const overGeoEl = document.getElementById("summary-overseas-v4-geo");
	const v6IpEl = document.getElementById("summary-v6");
	const v6GeoEl = document.getElementById("summary-v6-geo");
	const pill = document.getElementById("routing-status-pill");
	const pillText = document.getElementById("routing-status-text");

	const s = state.summary;
	s.routingLabel = getRoutingLabel(s.routingMode);

	// 右卡兜底：海外探针全失败时，用本站边缘 /api/me 或分流表已检出的非 CN 出口填充，不空白
	const edge = state.edgeProfile && !state.edgeProfile.failed ? state.edgeProfile : null;
	const splitOk = Array.from(state.splitResults.values()).filter((r) => r?.ok && r.ip);
	const splitV4 = splitOk.find((r) => !r.ip.includes(":") && (state.splitGeoMap[r.ip]?.countryCode || r.loc) !== "CN");
	const splitV6 = splitOk.find((r) => r.ip.includes(":"));
	const edgeV4 = edge?.ip && !edge.ip.includes(":") && edge.countryCode !== "CN" ? edge : null;
	const edgeV6 = edge?.ip?.includes(":") ? edge : null;
	const cardV4 = s.overseasV4 || edgeV4?.ip || splitV4?.ip || "";
	const cardV4Geo =
		s.overseasV4Geo ||
		(edgeV4 ? [edgeV4.location, edgeV4.asn].filter(Boolean).join(" · ") : "") ||
		(splitV4 ? state.splitGeoMap[splitV4.ip]?.location || splitV4.loc || "" : "");
	const cardV4Code =
		s.overseasV4Code || edgeV4?.countryCode || state.splitGeoMap[splitV4?.ip]?.countryCode || splitV4?.loc || "";

	const bestV6 = s.overseasV6 || s.domesticV6 || edgeV6?.ip || splitV6?.ip || "";
	const bestV6Geo = s.overseasV6
		? s.overseasV6Geo
		: s.domesticV6
			? s.domesticV6Geo
			: edgeV6
				? [edgeV6.location, edgeV6.asn].filter(Boolean).join(" · ")
				: splitV6
					? state.splitGeoMap[splitV6.ip]?.location || splitV6.loc || ""
					: "";
	const bestV6Code = s.overseasV6
		? s.overseasV6Code
		: s.domesticV6
			? s.domesticV6Code
			: edgeV6?.countryCode || state.splitGeoMap[splitV6?.ip]?.countryCode || splitV6?.loc || "";
	// domesticV6 有值不等于国内：全局代理时国内探针 v6 出口也在海外
	const bestV6IsDomestic = bestV6Code === "CN";

	// 右卡等待有上限：分流表慢站重试可拖几十秒（手机无 IPv6 时 v6 探针全超时），
	// 超过 20 秒还没检出就落终态「无 IPv6 出口」，迟到结果到达仍会覆盖终态
	const PENDING_CAP_MS = 20000;
	const probesRunning = state.isRunningCore || state.splitStatus === "running";
	const pendingElapsed = state.coreProbesStartedAt ? Date.now() - state.coreProbesStartedAt : 0;
	const probesPending = probesRunning && pendingElapsed < PENDING_CAP_MS;
	if (probesRunning && !state.corePendingTimer && state.coreProbesStartedAt) {
		state.corePendingTimer = setTimeout(() => {
			state.corePendingTimer = null;
			renderSummaryCards();
		}, Math.max(0, PENDING_CAP_MS - pendingElapsed) + 50);
	}
	if (overIpEl) {
		overIpEl.classList.toggle("is-loading-pulse", !cardV4 && probesPending);
		overIpEl.textContent = cardV4 ? fmtIpPrivacy(cardV4) : probesPending ? t("loading") : t("notDetected");
	}
	const cardIsEn = getLang() === "en";
	const cardV4Intel = cardV4 ? state.homeIntelCache.get(cardV4) : null;
	const cardV4GeoLocalized = cardV4Intel
		? localizeGeoDisplay(cardV4Intel, cardIsEn) || localizeGeoText(cardV4Geo, cardV4Code, cardIsEn)
		: localizeGeoText(cardV4Geo, cardV4Code, cardIsEn);
	const bestV6GeoLocalized = localizeGeoText(bestV6Geo, bestV6Code, cardIsEn);
	if (overGeoEl) {
		const hideAll = state.privacy.hideAllGeo;
		const geoText = [cardV4GeoLocalized, s.overseasV4 ? s.overseasV4Extra : ""].filter(Boolean).join(" · ") || t("waitOver");
		overGeoEl.innerHTML = cardV4GeoLocalized
			? renderRegionHtml(cardV4Code, hideAll ? maskLocation(geoText, false) : geoText, hideAll)
			: escapeHtml(geoText);
	}

	if (v6IpEl) {
		v6IpEl.classList.toggle("is-loading-pulse", !bestV6 && probesPending);
		v6IpEl.textContent = bestV6 ? fmtIpPrivacy(bestV6) : probesPending ? t("loading") : t("noV6");
	}
	if (v6GeoEl) {
		const rawGeo = bestV6 ? bestV6GeoLocalized || "-" : probesPending ? (getLang() === "en" ? "Waiting for IPv6 probes..." : "等待 IPv6 探针返回...") : t("noV6Sub");
		const hideV6 = state.privacy.hideAllGeo || (state.privacy.hideDomesticGeo && bestV6IsDomestic);
		v6GeoEl.innerHTML = bestV6
			? renderRegionHtml(bestV6Code, hideV6 ? maskLocation(rawGeo, bestV6IsDomestic) : rawGeo, hideV6)
			: escapeHtml(rawGeo);
	}

	const showChanged = (elId, curIp, baseIp) => {
		const el = document.getElementById(elId);
		if (!el) return;
		if (state.baseline && baseIp && curIp && curIp !== baseIp) {
			el.hidden = false;
			el.textContent = t("changedBadge");
		} else {
			el.hidden = true;
		}
	};
	showChanged("diff-overseas-v4", s.overseasV4, state.baseline?.overseasV4);
	showChanged("diff-v6", bestV6, state.baseline?.v6);

	if (pill && pillText) {
		pill.classList.remove("is-blue", "is-warn");
		if (s.routingMode === "global" || s.routingMode === "overseas") pill.classList.add("is-blue");
		if (s.routingMode === "direct") pill.classList.add("is-warn");
		const coloSuffix =
			state.edgeProfile?.colo && state.edgeProfile.colo !== "-"
				? ` · CF ${state.edgeProfile.colo}`
				: "";
		pillText.textContent = `${s.routingLabel}${coloSuffix}`;
	}

	renderHero();
	renderUniqueExitPills();
}

/* ==========================================================================
   五、VIEW 2：IP 评分 (#/ip) — 场景评估 / RPKI / 多源对比 / SVG BGP / 外部黑名单
   ========================================================================== */
const ASN_SHORT_NAMES = {
	AS174: "Cogent",
	AS701: "Verizon",
	AS1299: "Arelion",
	AS2914: "NTT",
	AS3257: "GTT",
	AS3320: "DTAG",
	AS3356: "Lumen",
	AS3491: "PCCW",
	AS4134: "ChinaNet",
	AS4809: "CN2",
	AS4837: "CUII",
	AS5511: "Orange",
	AS6453: "TATA",
	AS6461: "Zayo",
	AS6762: "Sparkle",
	AS6830: "Liberty",
	AS6939: "HE",
	AS7018: "AT&T",
	AS9002: "RETN",
	AS9929: "CU-9929",
	AS12956: "Telxius",
	AS13335: "Cloudflare",
	AS15169: "Google",
	AS58453: "CMI",
	AS58807: "CMIN2",
};

function renderBgpSvgTopology(bgp, ispText) {
	if (!bgp?.ok) return "";
	const isEn = getLang() === "en";
	const upstreams = Array.isArray(bgp.upstreams) ? bgp.upstreams : [];
	const maxPower = Math.max(1, ...upstreams.map((u) => u.power || 1));
	const rowH = 32;
	const pillH = 24;
	const listH = upstreams.length > 0 ? (upstreams.length - 1) * rowH + pillH : 0;
	const height = Math.max(128, listH + 28);
	const centerY = Math.round(height / 2);
	const startY = Math.round((height - listH) / 2);

	const leftX = 14;
	const boxW = 248;
	const x1 = leftX + boxW;
	const rightX = 562;
	const originW = 304;
	const originH = 98;
	const originY = Math.round((height - originH) / 2);

	const nodesHtml = upstreams
		.map((u, idx) => {
			const y = startY + idx * rowH;
			const py = Math.round(y + pillH / 2);
			const targetY =
				upstreams.length <= 1
					? centerY
					: Math.round(originY + 16 + (idx / (upstreams.length - 1)) * (originH - 32));
			const isTier1 = TIER1_ASNS.has(u.asn);
			const strokeCol = isTier1 ? "#3a6d9c" : "#859f3d";
			const strokeW = Math.max(1.4, Math.min(3.4, 1.4 + ((u.power || 1) / maxPower) * 2.0));
			const pct = bgp.counts?.upstreams ? Math.round(((u.power || 0) / maxPower) * 100) : 0;
			const shortName = ASN_SHORT_NAMES[u.asn] ? ` · ${ASN_SHORT_NAMES[u.asn]}` : "";
			return `
				<path d="M ${x1} ${py} C ${x1 + 120} ${py}, ${rightX - 120} ${targetY}, ${rightX} ${targetY}"
					fill="none" stroke="${strokeCol}" stroke-width="${strokeW.toFixed(1)}" stroke-opacity="0.7" stroke-linecap="round" />
				<circle cx="${x1}" cy="${py}" r="2.8" fill="${strokeCol}" fill-opacity="0.88" />
				<circle cx="${rightX}" cy="${targetY}" r="2.8" fill="${strokeCol}" fill-opacity="0.88" />
				<rect x="${leftX}" y="${y}" width="${boxW}" height="${pillH}" rx="7" fill="var(--surface-soft)" stroke="${strokeCol}" stroke-width="1.2" />
				<text x="${leftX + 10}" y="${y + 16}" font-family="var(--font-mono)" font-size="12" font-weight="700" fill="var(--text)">${escapeHtml(`${u.asn}${shortName}`)}</text>
				<text x="${leftX + boxW - 10}" y="${y + 16}" text-anchor="end" font-family="var(--font-mono)" font-size="11" font-weight="700" fill="${isTier1 ? "#3a6d9c" : "var(--text-faint)"}">${isTier1 ? "Tier-1" : `${pct}%`}</text>
			`;
		})
		.join("");

	const emptyLeftHtml = `
		<path d="M ${x1} ${centerY} L ${rightX} ${centerY}" fill="none" stroke="var(--line)" stroke-width="1.5" stroke-dasharray="5 5" />
		<rect x="${leftX}" y="${centerY - 17}" width="${boxW}" height="34" rx="8" fill="var(--surface-soft)" stroke="var(--line)" stroke-dasharray="4 3" />
		<text x="${leftX + boxW / 2}" y="${centerY + 4}" text-anchor="middle" font-family="var(--font-ui)" font-size="12" fill="var(--text-faint)">${isEn ? "No upstream neighbours reported" : "暂未收录上游邻居路由"}</text>
	`;

	const originLabel = bgp.asn || "Origin";
	const rawPrefix = bgp.prefix || "-";
	const prefixLabel = rawPrefix.length > 34 ? `${rawPrefix.slice(0, 33)}…` : rawPrefix;
	const countText = bgp.counts
		? `Up ${bgp.counts.upstreams} · Down ${bgp.counts.downstreams} · Peer ${bgp.counts.peers}`
		: "";
	const rawIsp = String(ispText || "").trim();
	const shortIsp = rawIsp.length > 34 ? `${rawIsp.slice(0, 33)}…` : rawIsp;

	return `
		<div class="bgp-svg-card">
			<div class="bgp-svg-head">
				<span class="intel-subtitle">${isEn ? "BGP Upstream Routing Topology (RIPE Stat)" : "BGP 上游路由拓扑图 (RIPE Stat)"}</span>
				<span class="card-subtitle">${isEn ? "Blue = Tier-1 Backbone · Width = Path Weight" : "蓝色 = Tier-1 骨干网 · 线宽 = 路径权重"}</span>
			</div>
			<div class="bgp-svg-wrap">
				<svg class="bgp-graph" viewBox="0 0 880 ${height}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${isEn ? "BGP upstream topology" : "BGP 上游拓扑"}">
					${nodesHtml || emptyLeftHtml}
					<rect x="${rightX}" y="${originY}" width="${originW}" height="${originH}" rx="12" fill="var(--olive-soft)" stroke="var(--olive-accent)" stroke-width="1.5" />
					<text x="${rightX + 16}" y="${originY + 26}" font-family="var(--font-mono)" font-size="16" font-weight="800" fill="var(--olive-ink)">${escapeHtml(originLabel)}</text>
					<rect x="${rightX + originW - 86}" y="${originY + 11}" width="72" height="20" rx="10" fill="var(--surface)" stroke="var(--olive-line)" stroke-width="1" />
					<text x="${rightX + originW - 50}" y="${originY + 24}" text-anchor="middle" font-family="var(--font-mono)" font-size="10" font-weight="700" fill="var(--olive-ink)">Origin ASN</text>
					<text x="${rightX + 16}" y="${originY + 50}" font-family="var(--font-mono)" font-size="12.5" font-weight="700" fill="var(--text)">${escapeHtml(prefixLabel)}</text>
					<text x="${rightX + 16}" y="${originY + 70}" font-family="var(--font-ui)" font-size="11.5" font-weight="600" fill="var(--text-soft)">${escapeHtml(countText || (isEn ? "Routing Neighbours" : "BGP 邻居拓扑"))}</text>
					<text x="${rightX + 16}" y="${originY + 86}" font-family="var(--font-ui)" font-size="11" fill="var(--text-faint)">${escapeHtml(shortIsp || "-")}</text>
				</svg>
			</div>
		</div>
	`;
}

// 黑名单统一口径：总计 6 路 = DNSBL 5 路 + 外部黑名单 1 路（Scamalytics）；命中数同口径
function blacklistBreakdown(data) {
	const summary = data?.nq?.blacklistSummary || null;
	const dnsbl = data?.dnsbl || null;
	const dnsChecked = dnsbl?.checks?.filter((c) => !c.error).length ?? dnsbl?.total ?? 0;
	const dnsHits = dnsbl?.listedCount ?? dnsbl?.checks?.filter((c) => c.listed).length ?? 0;
	const total = summary?.total ?? dnsChecked;
	const hits = summary?.listedCount ?? dnsHits;
	const extChecked = Math.max(0, total - dnsChecked);
	const extHits = Math.max(0, hits - dnsHits);
	return { total, hits, dnsChecked, dnsHits, extChecked, extHits };
}
function formatBlacklistText(data, isEn) {
	const b = blacklistBreakdown(data);
	if (!b.total) return isEn ? "Not checked" : "未检测";
	const ext = b.extChecked ? (isEn ? `external ${b.extHits}/${b.extChecked}` : `外部 ${b.extHits}/${b.extChecked}`) : (isEn ? "external not checked" : "外部未检测");
	return isEn
		? `${b.hits}/${b.total} listed (DNSBL ${b.dnsHits}/${b.dnsChecked} · ${ext})`
		: `命中 ${b.hits}/${b.total} 路（DNSBL ${b.dnsHits}/${b.dnsChecked} · ${ext}）`;
}

function renderIpIntelDnsblItems() {
	const pack = state.ipIntelLastData;
	const grid = document.getElementById("intel-dnsbl-grid");
	if (!pack?.data?.dnsbl?.applicable || !grid) return;

	const isEn = getLang() === "en";
	const cleanText = isEn ? "Clean" : "纯净未命中";
	const hitText = isEn ? "Listed" : "黑名单命中";
	const errText = isEn ? "Timeout" : "超时";
	const restrictedText = isEn ? "Query restricted" : "查询受限";
	const policyText = isEn ? "Clean · PBL policy" : "纯净未命中 · PBL 策略";

	const list = pack.data.dnsbl.checks.filter((c) => {
		if (state.ipIntelDnsblFilter === "all") return true;
		return c.categoryKey === state.ipIntelDnsblFilter;
	});

	grid.innerHTML = list
		.map((c) => {
			const badgeCls = c.listed ? "danger" : c.error ? "neutral" : "good";
			const code = c.code && c.code !== "undefined" ? ` (${escapeHtml(String(c.code))})` : "";
			const statusTxt = c.listed ? `${hitText}${code}` : c.error === "restricted" ? restrictedText : c.error ? errText : c.policy ? policyText : cleanText;
			const rttTxt = Number.isFinite(c.rtt) ? `${c.rtt}ms` : "-";
			return `
				<div class="dnsbl-item ${c.listed ? "listed" : ""}">
					<div>
						<div class="dnsbl-name">${escapeHtml(c.name)}</div>
						<div class="dnsbl-cat">${escapeHtml(isEn ? (c.categoryEn || c.category) : (c.category || "-"))} · ${rttTxt}</div>
					</div>
					<span class="status-chip ${badgeCls}">${escapeHtml(statusTxt)}</span>
				</div>
			`;
		})
		.join("");
}

const INTEL_HISTORY_KEY = "ip-test-intel-history";

function loadIntelHistory() {
	try {
		const raw = localStorage.getItem(INTEL_HISTORY_KEY);
		const arr = JSON.parse(raw || "[]");
		return Array.isArray(arr) ? arr : [];
	} catch {
		return [];
	}
}

function saveIntelHistoryItem(data, meta = {}) {
	if (!data?.ip) return;
	const prev = loadIntelHistory();
	const source = meta.source || "manual";
	const query = meta.query || data.ip;
	const existing = prev.find((item) => item.ip === data.ip && (item.source || "manual") === source && (item.query || item.ip) === query);
	const list = prev.filter((item) => item.ip !== data.ip);
	list.unshift({
		ip: data.ip,
		countryCode: data.countryCode || "",
		riskScore: typeof data.nq?.riskScore === "number" ? data.nq.riskScore : Math.max(0, 100 - (data.score ?? 100)),
		source,
		query,
		// 纯语言重渲染不刷新时间；同来源同查询沿用原时间
		ts: existing?.ts || Date.now(),
	});
	try {
		localStorage.setItem(INTEL_HISTORY_KEY, JSON.stringify(list.slice(0, 6)));
	} catch {
		// 忽略存储限制
	}
}

function renderIntelHistoryBar() {
	const bar = document.getElementById("intel-history-bar");
	if (!bar) return;
	const list = loadIntelHistory();
	const isEn = getLang() === "en";
	if (!list.length) {
		bar.hidden = true;
		bar.innerHTML = "";
		return;
	}
	bar.hidden = false;
	bar.innerHTML = `
		<span class="intel-history-label">${escapeHtml(t("recentIntelLabel"))}</span>
		${list
			.map(
				(item) =>
					`<span class="history-chip" data-history-ip="${escapeHtml(item.ip)}"><button type="button" class="preset-btn mono history-chip-main" data-history-open="${escapeHtml(item.ip)}" title="${escapeHtml(new Date(item.ts || Date.now()).toLocaleString())}">${item.countryCode ? renderCountryFlagSvg(item.countryCode) : ""}${escapeHtml(fmtIpPrivacy(item.ip))} · ${item.riskScore}% · ${escapeHtml(item.source === "auto" ? (isEn ? "Auto pre-check" : "自动预检") : item.query && item.query !== item.ip ? `${isEn ? "Domain" : "域名"} ${item.query}` : isEn ? "Manual" : "手动")}</button><button type="button" class="history-chip-del" data-history-del="${escapeHtml(item.ip)}" aria-label="${isEn ? "Remove from history" : "删除该历史记录"}" title="${isEn ? "Remove from history" : "删除该历史记录"}">×</button></span>`,
			)
			.join("")}
		<button type="button" id="btn-intel-history-clear" class="intel-history-clear" title="${isEn ? "Clear history" : "清空全部历史"}">${isEn ? "Clear all" : "清空"}</button>
	`;
	bar.querySelector("#btn-intel-history-clear")?.addEventListener("click", () => {
		try {
			localStorage.removeItem(INTEL_HISTORY_KEY);
		} catch {
			// 忽略存储限制
		}
		renderIntelHistoryBar();
		showToast(isEn ? "History cleared" : "已清空最近体检记录");
	});
	bar.querySelectorAll("[data-history-open]").forEach((btn) => {
		btn.addEventListener("click", () => {
			const ip = btn.dataset.historyOpen;
			const input = document.getElementById("lookup-input");
			if (input && ip) input.value = ip;
			if (ip) runDeepIntel(ip);
		});
	});
	bar.querySelectorAll("[data-history-del]").forEach((btn) => {
		btn.addEventListener("click", (ev) => {
			ev.stopPropagation();
			const ip = btn.dataset.historyDel;
			if (!ip) return;
			const next = loadIntelHistory().filter((item) => item.ip !== ip);
			try {
				localStorage.setItem(INTEL_HISTORY_KEY, JSON.stringify(next));
			} catch {
				// 忽略存储限制
			}
			renderIntelHistoryBar();
		});
	});
}

function classifyRiskClient(riskScore, tierObj) {
	const v = Math.max(0, Math.min(100, Number(riskScore) || 0));
	const isEn = getLang() === "en";
	if (tierObj?.tone) {
		return {
			score: v,
			tone: tierObj.tone,
			label: isEn ? tierObj.en : tierObj.zh,
		};
	}
	if (v < 15) return { score: v, tone: "ultra", label: isEn ? "Ultra Clean" : "极度纯净" };
	if (v < 25) return { score: v, tone: "clean", label: isEn ? "Clean" : "纯净" };
	if (v < 40) return { score: v, tone: "neutral", label: isEn ? "Neutral" : "中性" };
	if (v < 50) return { score: v, tone: "mild", label: isEn ? "Low Risk" : "轻度风险" };
	if (v < 70) return { score: v, tone: "warn", label: isEn ? "Moderate Risk" : "中度风险" };
	return { score: v, tone: "danger", label: isEn ? "Extreme Risk" : "极度风险" };
}

function renderRiskRulerHtml(riskScore, title, subtitle = "", tierObj = null, compact = false) {
	const meta = classifyRiskClient(riskScore, tierObj);
	// 气泡半宽约 56px：用 clamp 夹住，手机上 0%/100% 也不溢出卡片
	const leftCss = `clamp(56px, ${meta.score}%, calc(100% - 56px))`;
	const ticks = [0, 15, 25, 40, 50, 70, 100];
	return `
		<div class="risk-ruler-block${compact ? " is-compact" : ""}">
			<div class="risk-ruler-head">
				<span class="risk-ruler-title">${escapeHtml(title)}</span>
				${subtitle ? `<span class="risk-ruler-sub">${escapeHtml(subtitle)}</span>` : ""}
			</div>
			<div class="risk-ruler-stage">
				<div class="risk-ruler-bubble tone-${meta.tone}" style="left: ${leftCss}">
					<span class="num">${meta.score}%</span> ${escapeHtml(meta.label)}
				</div>
				<div class="risk-ruler-bar" aria-hidden="true">
					<span class="r-seg seg-1"></span>
					<span class="r-seg seg-2"></span>
					<span class="r-seg seg-3"></span>
					<span class="r-seg seg-4"></span>
					<span class="r-seg seg-5"></span>
					<span class="r-seg seg-6"></span>
				</div>
				<div class="risk-ruler-ticks" aria-hidden="true">
					${ticks
						.map((tick) => {
							const alignCls = tick === 0 ? "is-start" : tick === 100 ? "is-end" : "";
							return `<span class="risk-tick ${alignCls}" style="left: ${tick}%">${tick}</span>`;
						})
						.join("")}
				</div>
			</div>
		</div>
	`;
}

function renderOriginBadgesHtml(data) {
	const isEn = getLang() === "en";
	const orig = data.origin || {};
	const chips = [];

	if (orig.isBroadcast) {
		const routeText = orig.registeredCountry && orig.usageCountry
			? ` (${isEn ? "Registered" : "注册地"} ${orig.registeredCountry} → ${isEn ? "In use" : "使用地"} ${orig.usageCountry}${orig.registeredCountry === orig.usageCountry ? (isEn ? ", same" : "，同地") : ""})`
			: "";
		chips.push(
			`<span class="origin-pill is-broadcast">${escapeHtml(t("ipOriginBroadcast"))}${escapeHtml(routeText)}</span>`,
		);
	} else if (orig.isNative) {
		chips.push(
			`<span class="origin-pill is-native">${escapeHtml(t("ipOriginNative"))}${orig.registeredCountry ? ` (${escapeHtml(orig.registeredCountry)})` : ""}</span>`,
		);
	} else {
		chips.push(`<span class="origin-pill is-unknown">${escapeHtml(t("ipOriginUnknown"))}</span>`);
	}

	const typeMeta = getIpTypeMeta(data.ipType);
	if (typeMeta) {
		chips.push(`<span class="ip-type-badge ${typeMeta.cls}">${escapeHtml(typeMeta.label)}</span>`);
	}
	if (orig.anycast) {
		chips.push(`<span class="mini-badge">Anycast</span>`);
	}
	if (orig.rir) {
		chips.push(`<span class="mini-badge">${escapeHtml(orig.rir)}</span>`);
	}
	const typeConsensus = isEn ? data.nq?.ipTypeConsensus?.summaryEn : data.nq?.ipTypeConsensus?.summaryZh;
	if (typeConsensus && typeConsensus !== "-") {
		chips.push(`<span class="mini-badge" title="Multi-DB Usage Votes">${escapeHtml(typeConsensus)}</span>`);
	}
	const rpkiState = data.rpki?.state || "unknown";
	if (rpkiState === "valid") {
		chips.push(`<span class="status-chip good">RPKI Valid ✓</span>`);
	} else if (rpkiState === "invalid") {
		chips.push(`<span class="status-chip danger">RPKI Invalid ✕</span>`);
	} else {
		chips.push(`<span class="status-chip neutral">${isEn ? "RPKI Unknown" : "RPKI 未知"}</span>`);
	}
	return chips.join("");
}

function renderSecurityFlagsHtml(securityFlags, isEn, compact = false, blSummary = null) {
	const sec = securityFlags || {};
	const blChecked = typeof blSummary?.total === "number" ? blSummary.total > 0 : typeof blSummary?.listedCount === "number";
	const highBlHit = blChecked && typeof blSummary?.listedCount === "number" ? blSummary.listedCount > 0 : null;
	const mailBlHit = blChecked && typeof blSummary?.mailCount === "number" ? blSummary.mailCount > 0 : null;
	const items = [
		{ flag: typeof sec.datacenter === "boolean" ? sec.datacenter : null, zh: "机房 / 服务器", en: "Datacenter", severity: "warn" },
		{ flag: highBlHit, zh: "高危黑名单", en: "Threat Blacklist", severity: "danger" },
		{ flag: mailBlHit, zh: "邮件策略名单", en: "Mail Blocklist", severity: "warn" },
		{ flag: typeof sec.abuser === "boolean" ? sec.abuser : null, zh: "历史滥用记录", en: "Abuse Record", severity: "danger" },
		{ flag: typeof sec.bot === "boolean" ? sec.bot : null, zh: "爬虫 / 僵尸机", en: "Bot / Crawler", severity: "warn" },
		{ flag: typeof sec.tor === "boolean" ? sec.tor : null, zh: "Tor 匿名出口", en: "Tor Exit", severity: "danger" },
	];
	return `
		<div class="nq-sec-grid${compact ? " is-compact" : ""}">
			${items
				.map((d) => {
					const cls = d.flag === null ? "is-unknown" : d.flag ? `is-${d.severity}` : "is-safe";
					const valText = d.flag === null ? (isEn ? "Not Checked" : "未检测") : d.flag ? (isEn ? "Detected" : "检出") : (isEn ? "Clean" : "安全");
					return `
						<div class="nq-sec-item ${cls}">
							<span class="nq-sec-dot" aria-hidden="true"></span>
							<span class="nq-sec-name">${escapeHtml(isEn ? d.en : d.zh)}</span>
							<span class="nq-sec-val">${escapeHtml(valText)}</span>
						</div>
					`;
				})
				.join("")}
		</div>
	`;
}

function getIntelMapTileConfig() {
	return {
		url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
		subdomains: "abc",
		attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
		fallbackUrl: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
	};
}

let leafletLoadPromise = null;
function loadLeaflet() {
	if (window.L) return Promise.resolve(window.L);
	if (!leafletLoadPromise) {
		leafletLoadPromise = new Promise((resolve, reject) => {
			const css = document.createElement("link");
			css.rel = "stylesheet"; css.href = versionedAsset("/vendor/leaflet/leaflet.css");
			document.head.appendChild(css);
			const s = document.createElement("script");
			s.src = versionedAsset("/vendor/leaflet/leaflet.js");
			s.onload = () => resolve(window.L);
			s.onerror = reject;
			document.head.appendChild(s);
		});
	}
	return leafletLoadPromise;
}

function renderLeafletMapShell(data) {
	const lat = typeof data.lat === "number" ? data.lat : null;
	const lon = typeof data.lon === "number" ? data.lon : null;
	if (lat === null || lon === null) return "";

	const coordStr = `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
	const osmUrl = `https://www.openstreetmap.org/?mlat=${encodeURIComponent(lat)}&mlon=${encodeURIComponent(lon)}#map=7/${encodeURIComponent(lat)}/${encodeURIComponent(lon)}`;

	return `
		<div class="geo-map-card">
			<div class="intel-subhead">
				<span class="intel-subtitle">${escapeHtml(t("secGeoMap"))}</span>
				<div class="header-actions">
					<button type="button" id="btn-map-focus" class="action-chip-btn">${escapeHtml(t("mapFocusPrimary"))}</button>
					<button type="button" id="btn-map-fitall" class="action-chip-btn">${escapeHtml(t("mapFitAll"))}</button>
					<span class="geo-map-coords mono">${escapeHtml(coordStr)}</span>
					<a class="ext-link-btn" href="${osmUrl}" target="_blank" rel="noopener noreferrer">OpenStreetMap ↗</a>
				</div>
			</div>
			<div class="geo-map-wrap">
				<div id="intel-leaflet-map" class="intel-leaflet-map" role="region" aria-label="${escapeHtml(t("secGeoMap"))}"></div>
			</div>
		</div>
	`;
}

function mountIntelLeafletMap(data, isEn) {
	if (!window.L) { loadLeaflet().then(() => mountIntelLeafletMap(data, isEn)).catch(() => {}); return; }
	const el = document.getElementById("intel-leaflet-map");
	const lat = typeof data?.lat === "number" ? data.lat : null;
	const lon = typeof data?.lon === "number" ? data.lon : null;
	if (!el || lat === null || lon === null || !window.L) return;

	if (state.intelLeafletMap) {
		state.intelLeafletMap.remove();
		state.intelLeafletMap = null;
		state.intelLeafletTileLayer = null;
	}

	const L = window.L;
	const map = L.map(el, {
		center: [lat, lon],
		zoom: 5,
		zoomControl: true,
		scrollWheelZoom: false, // 默认不劫持页面滚动，点击地图后才启用滚轮缩放
		wheelPxPerZoomLevel: 90,
		attributionControl: true,
	});
	state.intelLeafletMap = map;
	el.title = isEn ? "Click map to enable scroll zoom" : "点击地图后可用滚轮缩放";
	map.on("click focus", () => map.scrollWheelZoom.enable());
	el.addEventListener("mouseleave", () => map.scrollWheelZoom.disable());

	const cfg = getIntelMapTileConfig();
	let zoomCtrl = map.zoomControl;
	if (!zoomCtrl) {
		zoomCtrl = L.control.zoom().addTo(map);
	}
	const resetBtn = L.DomUtil.create("a", "leaflet-control-zoom-reset", zoomCtrl.getContainer());
	resetBtn.href = "#";
	resetBtn.title = isEn ? "Reset map view" : "重置地图初始大小";
	resetBtn.setAttribute("aria-label", resetBtn.title);
	resetBtn.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>`;
	L.DomEvent.disableClickPropagation(resetBtn);
	L.DomEvent.on(resetBtn, "click", (ev) => {
		L.DomEvent.preventDefault(ev);
		state.intelMapBoundsMode = "focus";
		map.closePopup();
		map.setView([lat, lon], 5, { animate: true });
	});

	let tileErrors = 0;
	let fallbackApplied = false;
	const tileLayer = L.tileLayer(cfg.url, {
		subdomains: cfg.subdomains,
		attribution: cfg.attribution,
		maxZoom: 18,
	});
	tileLayer.on("tileerror", () => {
		tileErrors += 1;
		if (!fallbackApplied && tileErrors >= 4 && cfg.fallbackUrl) {
			fallbackApplied = true;
			map.removeLayer(tileLayer);
			const arcFallback = L.tileLayer(cfg.fallbackUrl, {
				attribution: "&copy; Esri / OpenStreetMap",
				maxZoom: 18,
			});
			arcFallback.addTo(map);
			state.intelLeafletTileLayer = arcFallback;
		}
	});
	tileLayer.addTo(map);
	state.intelLeafletTileLayer = tileLayer;

	const pulseIcon = L.divIcon({
		className: "leaflet-pulse-icon",
		html: '<span class="l-pulse-ring"></span><span class="l-pulse-dot"></span>',
		iconSize: [28, 28],
		iconAnchor: [14, 14],
		popupAnchor: [0, -14],
	});

	const regCc = data.origin?.registeredCountry || "-";
	const useCc = data.origin?.usageCountry || data.countryCode || "-";
	const popupHtml = `
		<div class="leaflet-ip-popup">
			<strong class="mono">${escapeHtml(fmtIpPrivacy(data.ip))}</strong>
			<div>${escapeHtml(localizeGeoDisplay(data, getLang() === "en") || data.location || "-")}</div>
			<div>${escapeHtml(t("registeredPlace"))}: ${escapeHtml(regCc)} → ${escapeHtml(t("usagePlace"))}: ${escapeHtml(useCc)}</div>
			<div class="mono">${escapeHtml(data.asn || "-")} (${lat.toFixed(3)}, ${lon.toFixed(3)})</div>
		</div>
	`;

	const primaryMarker = L.marker([lat, lon], { icon: pulseIcon }).addTo(map).bindPopup(popupHtml);
	primaryMarker.openPopup();

	const boundsPoints = [[lat, lon]];
	const approxKm = (la1, lo1, la2, lo2) => Math.hypot(la1 - la2, (lo1 - lo2) * 0.8) * 111;

	const consensusCc = data.geoCompare?.consensusCountry || data.origin?.usageCountry || data.countryCode || "";
	for (const s of data.geoCompare?.sources || []) {
		if (typeof s.lat !== "number" || typeof s.lon !== "number") continue;
		const dist = approxKm(lat, lon, s.lat, s.lon);
		const isIntlDrift = !s.isBilibili && ((consensusCc && s.countryCode && s.countryCode !== consensusCc) || dist > 500);
		if (dist < 40 && !isIntlDrift) continue;

		boundsPoints.push([s.lat, s.lon]);
		const color = isIntlDrift ? "#ea580c" : "#3b74a8";
		const m = L.circleMarker([s.lat, s.lon], {
			radius: isIntlDrift ? 7 : 5,
			color: "#ffffff",
			weight: 1.5,
			fillColor: color,
			fillOpacity: 0.9,
		}).addTo(map);

		const locText = localizeGeoDisplay(s, getLang() === "en") || "-";
		m.bindTooltip(`${s.provider}${s.isBilibili ? (getLang() === "en" ? " (CN ref)" : " (国内参考)") : ""}: ${locText}`, { direction: "top" });

		if (isIntlDrift) {
			L.polyline(
				[
					[lat, lon],
					[s.lat, s.lon],
				],
				{ color: "#ea580c", weight: 2, dashArray: "6 5", opacity: 0.85 },
			).addTo(map);
		}
	}

	document.getElementById("btn-map-focus")?.addEventListener("click", () => {
		state.intelMapBoundsMode = "focus";
		map.setView([lat, lon], 5, { animate: true });
		primaryMarker.openPopup();
	});

	document.getElementById("btn-map-fitall")?.addEventListener("click", () => {
		state.intelMapBoundsMode = "fitall";
		if (boundsPoints.length > 1) {
			map.fitBounds(L.latLngBounds(boundsPoints), { padding: [42, 42], maxZoom: 6 });
		} else {
			map.setView([lat, lon], 4, { animate: true });
		}
	});

	setTimeout(() => map.invalidateSize(), 60);
}

const IPQ_TYPE_META = {
	residential: { cls: "is-res", zh: "家宽", en: "Residential" },
	business: { cls: "is-biz", zh: "商宽", en: "Business" },
	hosting: { cls: "is-dc", zh: "机房", en: "Hosting" },
	mobile: { cls: "is-mob", zh: "移动", en: "Mobile" },
	education: { cls: "is-edu", zh: "教育", en: "Education" },
	unknown: { cls: "is-none", zh: "无", en: "-" },
};

function renderIpTypePillHtml(typeKey, isEn, rawTitle = "") {
	const meta = IPQ_TYPE_META[typeKey] || IPQ_TYPE_META.unknown;
	const label = isEn ? meta.en : meta.zh;
	const tip = rawTitle ? ` title="${escapeHtml(rawTitle)}"` : "";
	return `<span class="ipq-type-pill ${meta.cls}"${tip}>${escapeHtml(label)}</span>`;
}

function renderIpTypeMatrixHtml(nq, isEn) {
	const cols = Array.isArray(nq?.ipTypeMatrix) ? nq.ipTypeMatrix : [];
	if (!cols.length) return "";
	const consensusText = isEn ? nq.ipTypeConsensus?.summaryEn : nq.ipTypeConsensus?.summaryZh;

	return `
		<div class="intel-subsection">
			<div class="intel-subhead">
				<span class="intel-subtitle">${escapeHtml(t("secIpTypeMatrix"))}</span>
				${consensusText && consensusText !== "-" ? `<span class="status-chip neutral">${escapeHtml(consensusText)}</span>` : ""}
			</div>
			<div class="ipq-matrix-scroll">
				<table class="ipq-matrix-table" id="ip-type-matrix-table">
					<thead>
						<tr>
							<th class="ipq-row-head">${isEn ? "Database" : "数据库"}</th>
							${cols.map((c) => `<th>${escapeHtml(c.name)}</th>`).join("")}
						</tr>
					</thead>
					<tbody>
						<tr>
							<th class="ipq-row-head">${isEn ? "Usage Type" : "使用类型"}</th>
							${cols.map((c) => `<td>${renderIpTypePillHtml(c.usageType, isEn, c.rawUsage)}</td>`).join("")}
						</tr>
						<tr>
							<th class="ipq-row-head">${isEn ? "Company Type" : "公司类型"}</th>
							${cols.map((c) => `<td>${renderIpTypePillHtml(c.companyType, isEn, c.rawCompany)}</td>`).join("")}
						</tr>
					</tbody>
				</table>
			</div>
		</div>
	`;
}

function renderIpqRiskBarsHtml(nq, isEn) {
	const bars = Array.isArray(nq?.riskBars) ? nq.riskBars : [];
	if (!bars.length) return "";

	const tierLabels = isEn
		? [
				{ cls: "t-vlow", txt: "Ultra Clean" },
				{ cls: "t-low", txt: "Clean" },
				{ cls: "t-med", txt: "Neutral" },
				{ cls: "t-high", txt: "Low Risk" },
				{ cls: "t-mod", txt: "Moderate" },
				{ cls: "t-vhigh", txt: "Extreme" },
			]
		: [
				{ cls: "t-vlow", txt: "极度纯净" },
				{ cls: "t-low", txt: "纯净" },
				{ cls: "t-med", txt: "中性" },
				{ cls: "t-high", txt: "轻度" },
				{ cls: "t-mod", txt: "中度" },
				{ cls: "t-vhigh", txt: "极度风险" },
			];

	const getBarTone = (score) => {
		if (score < 15) return { cls: "good", color: "#15803d", zh: "极度纯净", en: "Ultra Clean" };
		if (score < 25) return { cls: "good", color: "#22c55e", zh: "纯净", en: "Clean" };
		if (score < 40) return { cls: "warn", color: "#eab308", zh: "中性", en: "Neutral" };
		if (score < 50) return { cls: "warn", color: "#f97316", zh: "轻度风险", en: "Low Risk" };
		if (score < 70) return { cls: "warn", color: "#ea580c", zh: "中度风险", en: "Moderate Risk" };
		return { cls: "danger", color: "#ef4444", zh: "极度风险", en: "Extreme Risk" };
	};

	return `
		<div class="ipq-risk-bars-card">
			<div class="intel-subhead">
				<span class="intel-subtitle">${escapeHtml(t("secRiskBars"))}</span>
				<div class="ipq-risk-legend">
					${tierLabels.map((l) => `<span class="ipq-legend-seg ${l.cls}">${escapeHtml(l.txt)}</span>`).join("")}
				</div>
			</div>
			<div class="ipq-risk-rows">
				${bars
					.map((b) => {
						const name = isEn && b.nameEn ? b.nameEn : b.name;
						const sc = Math.max(0, Math.min(100, Number(b.score) || 0));
						const tone = getBarTone(sc);
						const pctW = Math.max(5, sc);
						return `
							<div class="ipq-risk-bar-row">
								<span class="ipq-risk-name">${escapeHtml(name)}</span>
								<div class="ipq-risk-track">
									<div class="ipq-risk-fill" style="width:${pctW}%;background:${tone.color}"></div>
								</div>
								<span class="ipq-risk-val mono">${escapeHtml(b.display || `${sc}%`)}</span>
								<span class="status-chip ${tone.cls}">${escapeHtml(isEn ? tone.en : tone.zh)}</span>
							</div>
						`;
					})
					.join("")}
			</div>
		</div>
	`;
}

function renderRiskFactorMatrixHtml(nq, isEn) {
	const allCols = Array.isArray(nq?.riskFactorMatrix) ? nq.riskFactorMatrix : [];
	const factorRows = [
		{ key: "server", zh: "服务器 / 机房", en: "Server / DC" },
		{ key: "abuser", zh: "历史滥用", en: "Abuser" },
		{ key: "bot", zh: "爬虫 / 僵尸机", en: "Bot / Crawler" },
		{ key: "tor", zh: "Tor 节点", en: "Tor Exit" },
	];
	const cols = allCols.filter((c) => c.ok && factorRows.some((r) => typeof c[r.key] === "boolean"));
	if (!cols.length) return "";

	const renderFlagCell = (val) => {
		if (val === true) return `<span class="ipq-flag-cell is-yes">${isEn ? "Yes" : "是"}</span>`;
		if (val === false) return `<span class="ipq-flag-cell is-no">${isEn ? "No" : "否"}</span>`;
		return `<span class="ipq-flag-cell is-na">${isEn ? "-" : "无"}</span>`;
	};

	return `
		<div class="intel-subsection">
			<div class="intel-subhead">
				<span class="intel-subtitle">${escapeHtml(t("secRiskFactorMatrix"))}</span>
				<span class="card-subtitle">${isEn ? "Green = Clean · Red = Flagged · Gray = N/A" : "绿 = 否 · 红 = 是 · 灰 = 库未提供"}</span>
			</div>
			<div class="ipq-matrix-scroll">
				<table class="ipq-matrix-table" id="ip-risk-factor-table">
					<thead>
						<tr>
							<th class="ipq-row-head">${isEn ? "Database" : "数据库"}</th>
							${cols.map((c) => `<th>${escapeHtml(c.name)}</th>`).join("")}
						</tr>
					</thead>
					<tbody>
						<tr>
							<th class="ipq-row-head">${isEn ? "Region" : "地区"}</th>
							${cols
								.map((c) => {
									if (!c.country) {
										return `<td><span class="ipq-flag-cell is-na mono">${isEn ? "-" : "无"}</span></td>`;
									}
									return `<td><span class="region-inline">${renderCountryFlagSvg(c.country)}<span class="region-code-text">${escapeHtml(c.country)}</span></span></td>`;
								})
								.join("")}
						</tr>
						${factorRows
							.map(
								(r) => `
							<tr>
								<th class="ipq-row-head">${escapeHtml(isEn ? r.en : r.zh)}</th>
								${cols.map((c) => `<td>${renderFlagCell(c[r.key])}</td>`).join("")}
							</tr>
						`,
							)
							.join("")}
					</tbody>
				</table>
			</div>
		</div>
	`;
}

function buildNqTextReport(data, rdap) {
	const orig = data.origin || {};
	const nq = data.nq || {};
	const sec = nq.securityFlags || {};
	const blSummary = nq.blacklistSummary || {
		listedCount: data.dnsbl?.total ? (data.dnsbl.listedCount || 0) : null,
		mailCount: data.dnsbl?.total ? (data.dnsbl.mailCount || 0) : null,
		total: data.dnsbl?.total || 0,
	};
	const tri = (v) => (typeof v === "boolean" ? (v ? "Y" : "N") : "未检测");
	const riskTier = nq.riskLevel?.zh || classifyRiskClient(nq.riskScore).label;
	const regText = orig.registeredCountry ? `${orig.registeredCountryZh || orig.registeredCountry} (${orig.registeredCountry})` : "-";
	const useText = orig.usageCountry ? `${orig.usageCountryZh || orig.usageCountry} (${orig.usageCountry})` : data.countryCode || "-";
	const origLabel = orig.isBroadcast
		? `广播 IP (${regText} -> ${useText})`
		: orig.isNative
			? `原生 IP (${regText})`
			: "未知";
	const yesNo = (v) => (v ? "Yes [!]" : "No");
	const typeVotesLine = Array.isArray(nq.ipTypeMatrix)
		? nq.ipTypeMatrix
				.filter((c) => c.ok)
				.map((c) => `${c.name}(${(IPQ_TYPE_META[c.usageType] || IPQ_TYPE_META.unknown).zh}/${(IPQ_TYPE_META[c.companyType] || IPQ_TYPE_META.unknown).zh})`)
				.join(" | ")
		: "-";
	const riskBarsLine = Array.isArray(nq.riskBars)
		? nq.riskBars.map((b) => `${b.name}:${b.display}`).join(" | ")
		: "-";
	const factorLine = Array.isArray(nq.riskFactorMatrix)
		? nq.riskFactorMatrix
				.filter((c) => c.ok)
				.map((c) => `${c.name}[${c.country || "-"}:S=${c.server ? "Y" : c.server === false ? "N" : "-"},A=${c.abuser ? "Y" : c.abuser === false ? "N" : "-"},B=${c.bot ? "Y" : c.bot === false ? "N" : "-"},T=${c.tor ? "Y" : c.tor === false ? "N" : "-"}]`)
				.join(" ")
		: "-";

	const lines = [
		`================ 叮当 × IP Test · IP 纯净度深度体检报告 ================`,
		`检测目标   : ${fmtIpPrivacy(data.ip)} (${data.version})`,
		`ASN / 组织 : ${data.asn || "-"} (${data.isp || "-"})`,
		`注册 / 使用: 注册地 ${regText} [${orig.rirFull || orig.rir || "-"}] -> 使用地 ${useText}`,
		`分配网段   : ${orig.ipRange || data.bgp?.prefix || "-"} | RPKI: ${data.rpki?.state || "unknown"}`,
		`IP 来源    : ${origLabel} | 综合属性: ${data.ipType || "-"} (${nq.ipTypeConsensus?.summaryZh || "-"})`,
		`多库类型   : ${typeVotesLine}`,
		`------------------------------------------------------------------`,
		`纯净度系数 : 风险 ${nq.riskScore ?? 100 - data.score}% (${riskTier}) | 纯净度 ${data.score}/100`,
		...(data.trafficMix ? [`人机流量比 : human ${Number(data.trafficMix.human).toFixed(2)}% | bot ${Number(data.trafficMix.bot).toFixed(2)}% (${data.trafficMix.asn || "-"} · ASN 级统计)`] : []),
		`多库评分   : ${riskBarsLine}`,
		`多库因子   : ${factorLine}`,
		`威胁黑名单 : ${formatBlacklistText(data, false)} (邮件政策: ${typeof blSummary.mailCount === "number" ? blSummary.mailCount : "未检测"})`,
		`纯净指标   : DC=${tri(sec.datacenter)} | ThreatBL=${tri(typeof blSummary.listedCount === "number" ? blSummary.listedCount > 0 : null)} | MailBL=${tri(typeof blSummary.mailCount === "number" ? blSummary.mailCount > 0 : null)} | Abuser=${tri(sec.abuser)} | Bot=${tri(sec.bot)} | Tor=${tri(sec.tor)}`,
		`------------------------------------------------------------------`,
		`多源定位   : ${(data.geoCompare?.sources || []).map((s) => `${s.provider}[${s.countryCode || s.country || "-"}]`).join(" | ")}`,
		`送中判定   : ${data.geoCompare?.googleCnRisk?.titleZh || "-"} (最大坐标差 ${data.geoCompare?.maxDistanceKm ?? 0} km)`,
		...(rdap?.name ? [`RDAP 归属  : ${rdap.name} (${rdap.cidr || rdap.handle || "-"})`] : []),
		`==================================================================`,
	];
	return lines.join("\n");
}

// 首页主出口统一口径：海外 IPv4 优先，其次本站边缘，最后国内出口；来源必须标注
function getPrimaryEgress() {
	const edgeIp = state.edgeProfile && !state.edgeProfile.isLocalPreviewFallback && !state.edgeProfile.failed
		? state.edgeProfile.ip
		: "";
	if (state.summary.overseasV4) return { ip: state.summary.overseasV4, source: "overseas" };
	if (edgeIp) return { ip: edgeIp, source: "edge" };
	if (state.summary.domesticIp) return { ip: state.summary.domesticIp, source: "domestic" };
	return { ip: "", source: "" };
}
function getActiveHomePurityTarget() {
	return getPrimaryEgress().ip;
}

function renderHomeBridgeSummary() {
	const el = document.getElementById("home-bridge-purity");
	if (!el) return;
	const isEn = getLang() === "en";
	const primary = getPrimaryEgress();
	const ip = primary.ip;
	const intel = ip ? state.homeIntelCache.get(ip) : null;
	const sourceLabel = primary.source === "edge" ? (isEn ? "site-edge fallback" : "本站边缘兜底") : primary.source === "domestic" ? (isEn ? "domestic fallback" : "国内出口兜底") : "";

	if (!intel) {
		if (ip && state.homeIntelFailed.has(ip)) {
			el.className = "home-bridge-v";
			el.textContent = isEn ? "Purity pre-check failed · open IP Check to retry" : "主出口纯净度预热失败 · 点 IP 体检可重试";
		} else {
			el.className = ip ? "home-bridge-v is-loading-pulse" : "home-bridge-v";
			el.textContent = ip
				? isEn ? "Pre-checking primary egress purity & risk DBs..." : "正在预热主出口 IP 纯净度与多库属性..."
				: isEn ? "Waiting for egress probes..." : "等待出口探针返回...";
		}
		return;
	}

	el.className = "home-bridge-v";
	const scoreStyle = getPurityScoreStyle(intel.score, isEn);
	const consensus = isEn ? intel.nq?.ipTypeConsensus?.summaryEn : intel.nq?.ipTypeConsensus?.summaryZh;
	const regCc = intel.origin?.registeredCountry || "-";
	const useCc = intel.origin?.usageCountry || intel.countryCode || "-";
	el.innerHTML = `
		<span class="mono" style="font-weight:700">${escapeHtml(fmtIpPrivacy(intel.ip))}</span>
		<span class="status-chip ${scoreStyle.score >= 76 ? "good" : scoreStyle.score >= 51 ? "warn" : "danger"} num">${scoreStyle.score}/100 · ${escapeHtml(scoreStyle.label)}</span>
		${consensus && consensus !== "-" ? `<span class="mini-badge">${escapeHtml(consensus)}</span>` : ""}
		<span class="card-subtitle mono">${isEn ? "Registered" : "注册地"} ${regCc !== "-" ? renderCountryFlagSvg(regCc) : ""}${escapeHtml(regCc)} → ${isEn ? "In use" : "使用地"} ${useCc !== "-" ? renderCountryFlagSvg(useCc) : ""}${escapeHtml(useCc)}${regCc === useCc && regCc !== "-" ? (isEn ? " (same)" : "（同地）") : ""}</span>
		${sourceLabel ? `<span class="mini-badge">${escapeHtml(sourceLabel)}</span>` : ""}
	`;
}

function syncLookupClearBtn() {
	const input = document.getElementById("lookup-input");
	const clearBtn = document.getElementById("btn-lookup-clear");
	if (!clearBtn) return;
	clearBtn.hidden = !input || !input.value.trim();
}

function triggerHomePurityAutoFetch() {
	const overIp =
		state.summary.overseasV4 ||
		(state.edgeProfile && !state.edgeProfile.isLocalPreviewFallback && !state.edgeProfile.failed ? state.edgeProfile.ip : "");
	const domIp = state.summary.domesticIp || "";
	const langParam = getLang() === "en" ? "en" : "zh";

	// 仅在处于 #/ip 板块且用户未曾手动检索/未在编辑输入框时，才自动填充当前出口并检测
	const preferredIp = getActiveHomePurityTarget();
	const isInputFocused = typeof document !== "undefined" && document.activeElement?.id === "lookup-input";
	if (
		state.currentRoute === "/ip" &&
		!state.userCustomLookupActive &&
		!state.userEditingLookup &&
		!isInputFocused &&
		preferredIp &&
		preferredIp !== state.homeAutoIntelIp
	) {
		state.homeAutoIntelIp = preferredIp;
		const input = document.getElementById("lookup-input");
		if (input) {
			input.value = preferredIp;
			syncLookupClearBtn();
		}
		runDeepIntel(preferredIp, { isAuto: true });
	}

	// 后台静默预热双出口情报缓存，同时刷新「我的 IP」快捷接驳摘要，点击切换 #/ip 秒出
	for (const ip of [overIp, domIp]) {
		if (!ip || state.homeIntelCache.has(ip) || state.homeIntelPending.has(ip) || state.homeIntelFailed.has(ip)) continue;
		if (state.currentRoute === "/ip" && ip === preferredIp) continue;
		state.homeIntelPending.add(ip);
		fetchWithTimeout(`/api/intel?target=${encodeURIComponent(ip)}&lang=${langParam}`, { cache: "no-store" }, 10000)
			.then((r) => r.json())
			.then(async (json) => {
				if (!json?.ok) {
					state.homeIntelFailed.add(ip);
					renderHomeBridgeSummary();
					return;
				}
				if (json?.ok) {
					state.homeIntelFailed.delete(ip);
					await relocalizeIntelGeo(json, getLang() === "en");
					state.homeIntelCache.set(ip, json);
					if (ip === state.summary.overseasV4 && json.location) {
						state.summary.overseasV4Geo = json.location;
						renderSummaryCards();
					} else if (ip === state.summary.domesticIp && json.location) {
						// 国内归属地以国内探针（ipip/腾讯）为准，intel 国外库对国内段
						// 常给首都默认坐标的假精度，只在探针无归属地时兜底填
						const curGeo = (state.summary.domesticGeo || "").trim();
						if (!curGeo || curGeo === "-") {
							state.summary.domesticGeo = json.location;
							renderSummaryCards();
							if (state.aiStarted) {
								renderAiDedicatedSummary();
								renderAiConsistency();
							}
						}
					}
					if (state.currentRoute === "/whoami" && state.whoamiStarted) {
						refreshWhoamiSnapshot();
					}
					renderHomeBridgeSummary();
					renderDiagnosticReport();
				}
			})
			.catch(() => {
				state.homeIntelFailed.add(ip);
				renderHomeBridgeSummary();
			})
			.finally(() => {
				state.homeIntelPending.delete(ip);
				renderHomeBridgeSummary();
			});
	}
	renderHomeBridgeSummary();
}

function renderHomePurityCard(activeIp = "") {
	const curIp = activeIp || state.ipIntelLastData?.data?.ip || "";
	const overTarget =
		state.summary.overseasV4 ||
		(state.edgeProfile && !state.edgeProfile.isLocalPreviewFallback && !state.edgeProfile.failed ? state.edgeProfile.ip : "") ||
		"";
	document.querySelectorAll("[data-home-intel]").forEach((btn) => {
		btn.classList.toggle("is-active", !curIp || Boolean(overTarget && curIp === overTarget));
	});
}

function renderIpIntelResult(data, rdap) {
	const resultBox = document.getElementById("lookup-result");
	if (!resultBox || !data) return;

	saveIntelHistoryItem(data, { source: state.ipIntelLastData?.source, query: state.ipIntelLastData?.query });
	renderIntelHistoryBar();

	const isEn = getLang() === "en";
	const orig = data.origin || {};
	const nq = data.nq || {};
	const riskScore = typeof nq.riskScore === "number" ? nq.riskScore : Math.max(0, 100 - (data.score ?? 100));
	const riskMeta = classifyRiskClient(riskScore, nq.riskLevel);
	const blSummary = nq.blacklistSummary || {
		listedCount: data.dnsbl?.total ? (data.dnsbl.listedCount || 0) : null,
		mailCount: data.dnsbl?.total ? (data.dnsbl.mailCount || 0) : null,
		total: data.dnsbl?.total || 0,
	};

	const scoreStyle = getPurityScoreStyle(data.score, isEn);
	const mix = data.trafficMix || null;
	const trafficMixHtml = mix && Number.isFinite(Number(mix.human))
		? `<div class="traffic-mix-row">
				<div class="traffic-mix-figure">
					<div class="traffic-mix-head"><span class="traffic-mix-label">${isEn ? "Human / Bot Traffic" : "人机流量比"}</span><small>${escapeHtml(mix.asn || data.asn || "")} · ${isEn ? "ASN-level" : "ASN 级统计"}</small></div>
					<div class="traffic-mix-bar"><span class="traffic-mix-human" style="width:${Math.max(0, Math.min(100, Number(mix.human)))}%"></span></div>
					<div class="traffic-mix-vals"><span class="is-human">human ${Number(mix.human).toFixed(2)}%</span><span class="is-bot">bot ${Number(mix.bot).toFixed(2)}%</span></div>
				</div>
			</div>`
		: `<div class="traffic-mix-row is-unknown">
				<div class="traffic-mix-figure">
					<div class="traffic-mix-head"><span class="traffic-mix-label">${isEn ? "Human / Bot Traffic" : "人机流量比"}</span></div>
					<div class="traffic-mix-vals">${isEn ? "Insufficient data" : "统计数据不足"}</div>
				</div>
			</div>`;

	// 评分构成说明条
	const factors = Array.isArray(data.scoreFactors) ? data.scoreFactors : [];
	const factorsHtml = factors.length
		? `<div class="score-factors-row">
				${factors
					.map((f) => {
						const cls = f.ok ? "is-ok" : "is-deduct";
						const lbl = isEn ? f.textEn : f.textZh;
						const deltaText = f.delta < 0 ? ` (${f.delta})` : " ✓";
						return `<span class="score-factor-pill ${cls}">${escapeHtml(lbl)}${escapeHtml(deltaText)}</span>`;
					})
					.join("")}
			</div>`
		: "";

	// 辅助欺诈参考标尺（Scamalytics 纯净欺诈分，不再放大单库 ProxyCheck 猜测分）
	const subRulers = [];
	if (typeof nq.scamalyticsScore === "number") {
		subRulers.push(
			renderRiskRulerHtml(
				nq.scamalyticsScore,
				isEn ? "Scamalytics Fraud Score" : "Scamalytics 欺诈风险系数",
				nq.scamalyticsRisk ? `Level: ${nq.scamalyticsRisk}` : "",
				null,
				true,
			),
		);
	}
	const subRulersHtml = subRulers.length ? `<div class="risk-subrulers-grid">${subRulers.join("")}</div>` : "";

	// NQ 多库风险横向对比矩阵
	const libs = Array.isArray(nq.libraries) ? nq.libraries : [];
	const nqLibsHtml = libs.length
		? `
			<div class="intel-subsection">
				<div class="intel-subhead">
					<span class="intel-subtitle">${escapeHtml(t("secNqLibs"))}</span>
					<span class="status-chip ${riskScore < 25 ? "good" : riskScore < 50 ? "warn" : "danger"}">${riskScore}% · ${escapeHtml(riskMeta.label)}</span>
				</div>
				<div class="table-scroll">
					<table class="data-table" id="nq-libs-table">
						<thead>
							<tr>
								<th>${isEn ? "Risk Library" : "评测风控库"}</th>
								<th>${isEn ? "Risk Score" : "风险系数"}</th>
								<th>${isEn ? "Detected Type" : "属性判定"}</th>
								<th>${isEn ? "Summary" : "库内结论明细"}</th>
							</tr>
						</thead>
						<tbody>
							${libs
								.map((lib) => {
									const name = isEn && lib.nameEn ? lib.nameEn : lib.name;
									const meta = lib.ok && lib.riskScore !== null ? classifyRiskClient(lib.riskScore, lib.riskLevel) : null;
									const chipCls = !meta ? "neutral" : meta.score < 25 ? "good" : meta.score < 50 ? "warn" : "danger";
									const scoreBadge = meta
										? `<span class="status-chip ${chipCls} num">${meta.score}% · ${escapeHtml(meta.label)}</span>`
										: `<span class="status-chip neutral">-</span>`;
									return `
										<tr>
											<td><strong>${escapeHtml(name)}</strong></td>
											<td>${scoreBadge}</td>
											<td class="mono">${escapeHtml(lib.ipType || "-")}</td>
											<td class="card-subtitle">${escapeHtml(isEn ? lib.summaryEn : lib.summaryZh)}</td>
										</tr>
									`;
								})
								.join("")}
						</tbody>
					</table>
				</div>
			</div>
		`
		: "";

	const ipTypeMatrixHtml = renderIpTypeMatrixHtml(nq, isEn);
	const riskBarsHtml = renderIpqRiskBarsHtml(nq, isEn);
	const riskFactorMatrixHtml = renderRiskFactorMatrixHtml(nq, isEn);

	// 纯净度安全矩阵
	const securityHtml = `
		${riskFactorMatrixHtml}
		<div class="intel-subsection">
			<div class="intel-subhead">
				<span class="intel-subtitle">${escapeHtml(t("secSecurityMatrix"))}</span>
			</div>
			${renderSecurityFlagsHtml(nq.securityFlags, isEn, false, blSummary)}
		</div>
	`;

	// 多库地理对比 + Google / YouTube 防送中判定与实时核验入口
	let geoCompareHtml = "";
	if (data.geoCompare?.sources?.length) {
		const dist = data.geoCompare.maxDistanceKm || 0;
		const consensusCc = data.geoCompare.consensusCountry || data.origin?.usageCountry || data.countryCode || "";
		const distBadge =
			dist > 500
				? `<span class="status-chip warn">${isEn ? `Max offset ${dist} km` : `最大坐标差 ${dist} km`}</span>`
				: `<span class="status-chip good">${isEn ? `Consistent (${dist} km)` : `多库坐标一致 (${dist} km)`}</span>`;

		const gRisk = data.geoCompare.googleCnRisk || {
			level: data.countryCode === "CN" ? "cn" : "clean",
			titleZh: data.countryCode === "CN" ? "中国大陆直连 IP" : "Google / YouTube 未见送中特征",
			titleEn: data.countryCode === "CN" ? "Mainland China Direct" : "Google / YouTube Geo Clean",
			summaryZh: "国际主流 IP 库定位一致",
			summaryEn: "Consistent international IP databases",
		};
		const gChipCls = gRisk.level === "clean" ? "good" : gRisk.level === "warn" ? "warn" : gRisk.level === "high" ? "danger" : "neutral";
		const ytProbe = state.homeQuickResults.get("q-youtube") || state.probeResults.get("us-yt") || null;
		const ggProbe = state.homeQuickResults.get("q-google") || state.probeResults.get("us-google") || null;
		const liveRttBadges = [
			ggProbe?.ok ? `<span class="status-chip good num">Google ${ggProbe.latency}ms</span>` : "",
			ytProbe?.ok ? `<span class="status-chip good num">YouTube ${ytProbe.latency}ms</span>` : "",
		]
			.filter(Boolean)
			.join("");

		geoCompareHtml = `
			<div class="geo-compare-box">
				<div class="intel-subhead">
					<span class="intel-subtitle">${isEn ? `Multi-Source Geolocation & Google / YouTube Anti-CN Check (${data.geoCompare.sources.length} DBs)` : `多源地理位置交叉对比 · Google / YouTube 防送中判定 (${data.geoCompare.sources.length} 库)`}</span>
					<div class="header-actions">${liveRttBadges}${distBadge}</div>
				</div>
				<div class="geo-cn-drift-card level-${escapeHtml(gRisk.level)}">
					<div class="geo-cn-drift-top">
						<div class="geo-cn-drift-head">
							<span class="status-chip ${gChipCls}">${escapeHtml(isEn ? gRisk.titleEn : gRisk.titleZh)}</span>
							<span class="geo-cn-drift-desc">${escapeHtml(isEn ? gRisk.summaryEn : gRisk.summaryZh)}</span>
						</div>
						<div class="geo-cn-drift-actions">
							<a class="geo-verify-link" href="https://www.youtube.com/premium" target="_blank" rel="noopener noreferrer">${isEn ? "YouTube Premium Check ↗" : "测 YouTube Premium 防送中 ↗"}</a>
							<a class="geo-verify-link" href="https://www.youtube.com/" target="_blank" rel="noopener noreferrer">${isEn ? "YouTube Country Code ↗" : "看 YT 地区码 ↗"}</a>
							<a class="geo-verify-link" href="https://www.google.com/search?q=my+location" target="_blank" rel="noopener noreferrer">${isEn ? "Google My Location ↗" : "看 Google 定位 ↗"}</a>
						</div>
					</div>
				</div>
				<div class="table-scroll">
					<table class="data-table" id="geo-compare-table">
						<thead>
							<tr>
								<th>${isEn ? "Source" : "数据源"}</th>
								<th>${isEn ? "Country / Region / City" : "国家 / 地区 / 城市"}</th>
								<th>${isEn ? "ISP / Organization" : "ISP / 组织"}</th>
							</tr>
						</thead>
						<tbody>
							${data.geoCompare.sources
								.map((s) => {
									const isIntlDrift = !s.isBilibili && consensusCc && s.countryCode && s.countryCode !== consensusCc;
									const driftCls = isIntlDrift ? ' class="is-drift-row"' : "";
									const refTag = s.isBilibili
										? ` <span class="geo-ref-tag">${isEn ? "CN Ref" : "国内参考"}</span>`
										: isIntlDrift
											? ` <span class="status-chip ${s.countryCode === "CN" ? "danger" : "warn"}">${escapeHtml(s.countryCode)}</span>`
											: "";
									return `
										<tr${driftCls}>
											<td><span class="colo-pill">${escapeHtml(s.provider)}</span>${refTag}</td>
											<td>${renderRegionHtml(s.countryCode, localizeGeoDisplay(s, isEn) || "-", false)}</td>
											<td class="card-subtitle">${escapeHtml(s.isp || "-")}</td>
										</tr>
									`;
								})
								.join("")}
						</tbody>
					</table>
				</div>
			</div>
		`;
	}

	// 外部黑名单与风控矩阵按实际成功返回的源展示，未接入项显示「未检测」
	const extBls = Array.isArray(nq.extBlacklists) ? nq.extBlacklists : [];
	const extBlHtml = extBls.length
		? `
			<div class="ext-bl-box">
				<div class="ext-bl-title">${escapeHtml(t("secExtBlacklists"))}</div>
				<div class="ext-bl-grid">
					${extBls
						.map((b) => {
							const cls = b.listed ? "danger" : b.unknown ? "neutral" : "good";
							const lbl = b.listed ? (isEn ? "Listed" : "命中") : b.unknown ? "-" : (isEn ? "Clean" : "未命中");
							return `<span class="ext-bl-chip"><strong>${escapeHtml(b.name)}</strong><span class="status-chip ${cls}">${escapeHtml(lbl)}</span></span>`;
						})
						.join("")}
				</div>
			</div>
		`
		: "";

	let dnsblHtml = "";
	if (data.dnsbl?.applicable) {
		const cats = [
			{ key: "all", zh: "全部", en: "All" },
			{ key: "spam", zh: "垃圾邮件", en: "Spam" },
			{ key: "reputation", zh: "声誉", en: "Reputation" },
			{ key: "botnet", zh: "僵尸网络", en: "Botnet" },
			{ key: "attack", zh: "攻击", en: "Attack" },
			{ key: "abuse", zh: "滥用", en: "Abuse" },
		];
		const filterHtml = cats
			.map((cat) => {
				const cnt =
					cat.key === "all"
						? data.dnsbl.checks.length
						: data.dnsbl.checks.filter((c) => c.categoryKey === cat.key).length;
				if (!cnt) return "";
				const act = state.ipIntelDnsblFilter === cat.key ? "is-active" : "";
				return `<button type="button" class="filter-chip ${act}" data-dnsbl-cat="${cat.key}">${escapeHtml(isEn ? cat.en : cat.zh)} (${cnt})</button>`;
			})
			.join("");

		const blBreak = blacklistBreakdown(data);
		const extDerivedHtml = !extBls.length && blBreak.extChecked
			? `<div class="ext-bl-box"><div class="ext-bl-grid"><span class="ext-bl-chip"><strong>${isEn ? "External blacklist (Scamalytics)" : "外部黑名单（Scamalytics）"}</strong><span class="status-chip ${blBreak.extHits ? "danger" : "good"}">${blBreak.extHits ? (isEn ? "Listed" : "命中") : (isEn ? "Clean" : "未命中")}</span></span></div></div>`
			: "";
		dnsblHtml = `
			<div class="intel-subsection">
				<div class="intel-subhead">
					<span class="intel-subtitle">${isEn ? `${blBreak.total}-Source Blacklist Scan (DNSBL ${blBreak.dnsChecked} + External ${blBreak.extChecked})` : `${blBreak.total} 路黑名单扫描（DNSBL ${blBreak.dnsChecked} 路 + 外部 ${blBreak.extChecked} 路）`}</span>
					<span class="status-chip ${!blBreak.total ? "neutral" : blBreak.hits === 0 ? "good" : "danger"}">${escapeHtml(formatBlacklistText(data, isEn))}</span>
				</div>
				${extBlHtml || extDerivedHtml}
				<div class="filter-bar" id="dnsbl-filter-bar">${filterHtml}</div>
				<div id="intel-dnsbl-grid" class="dnsbl-grid" style="margin-top: 10px"></div>
			</div>
		`;
	}

	// RDAP 卡片
	let rdapHtml = "";
	if (rdap) {
		rdapHtml = `
			<div class="intel-subsection">
				<div class="intel-subhead">
					<span class="intel-subtitle">${isEn ? "RDAP Registry Details" : "RDAP 注册局归属信息"}</span>
					${rdap.handle ? `<span class="site-cat-pill mono">${escapeHtml(rdap.handle)}</span>` : ""}
				</div>
				<div class="lookup-grid">
					<div class="lookup-kv"><span class="lookup-k">${isEn ? "Network / domain name" : "网络/域名名称"}</span><span class="lookup-v">${escapeHtml(rdap.name || "-")}</span></div>
					<div class="lookup-kv"><span class="lookup-k">${isEn ? "Registrar / CIDR" : "注册商 / 网段"}</span><span class="lookup-v mono">${escapeHtml(rdap.registrar || rdap.cidr || "-")}</span></div>
					<div class="lookup-kv"><span class="lookup-k">${isEn ? "Registered / expires / updated" : "注册 / 到期 / 更新"}</span><span class="lookup-v mono">${escapeHtml([rdap.events.registered || "-", rdap.events.expires || "-", rdap.events.changed || "-"].join(" / "))}</span></div>
					${rdap.abuseEmail ? `<div class="lookup-kv"><span class="lookup-k">${isEn ? "Abuse contact" : "Abuse 联系"}</span><span class="lookup-v mono">${escapeHtml(rdap.abuseEmail)}</span></div>` : ""}
				</div>
			</div>
		`;
	}

	const encIp = encodeURIComponent(data.ip);
	const extraToolsHtml = `
		<a class="ext-link-btn" href="https://ipinfo.io/${encIp}" target="_blank" rel="noopener noreferrer">IPinfo</a>
		<a class="ext-link-btn" href="https://check.spamhaus.org/listed/?searchterm=${encIp}" target="_blank" rel="noopener noreferrer">Spamhaus</a>
		<a class="ext-link-btn" href="https://ipdata.co/${encIp}" target="_blank" rel="noopener noreferrer">ipdata.co</a>
		<a class="ext-link-btn" href="https://www.ip2location.com/demo/${encIp}" target="_blank" rel="noopener noreferrer">IP2Location</a>
		<a class="ext-link-btn" href="https://scamalytics.com/ip/${encIp}" target="_blank" rel="noopener noreferrer">Scamalytics</a>
		<a class="ext-link-btn" href="https://ping.pe/${encIp}" target="_blank" rel="noopener noreferrer">ping.pe</a>
		<a class="ext-link-btn" href="https://www.itdog.cn/ping/${encIp}" target="_blank" rel="noopener noreferrer">ITDOG</a>
	`;

	resultBox.innerHTML = `
		<div class="lookup-result-head">
			<div>
				${state.ipIntelLastData?.query && state.ipIntelLastData.query !== data.ip ? `<div class="card-subtitle">${isEn ? "Domain" : "域名"} <strong class="mono">${escapeHtml(state.ipIntelLastData.query)}</strong> → ${isEn ? "resolved IP" : "解析 IP"}</div>` : ""}
				<span class="lookup-ip-big" id="lookup-res-ip" title="${escapeHtml(t("clickCopy"))}">${escapeHtml(fmtIpPrivacy(data.ip))}</span>
				<div class="hero-badges" style="margin-top: 8px">
					<span class="summary-tag tone-blue">${escapeHtml(data.version)}</span>
					${renderOriginBadgesHtml(data)}
				</div>
			</div>
			<div class="lookup-head-actions">
				<div class="score-number-box" style="--score-color:${scoreStyle.color};--score-soft:${scoreStyle.softBg};--score-border:${scoreStyle.border}">
					<span class="score-big num">${scoreStyle.score}</span>
					<span class="card-subtitle">/ 100</span>
					<span class="score-grade-tag">${escapeHtml(scoreStyle.label)}</span>
				</div>
				<button type="button" id="btn-copy-nq-report" class="action-chip-btn">${escapeHtml(t("btnCopyNqReport"))}</button>
				<button type="button" id="btn-export-ip-card" class="action-chip-btn is-active">${escapeHtml(t("btnExportIpCard"))}</button>
			</div>
		</div>

		<div class="ippure-report-shell">
			${renderRiskRulerHtml(riskScore, t("riskMeterComposite"), t("riskMeterSub"), nq.riskLevel, false)}
			${trafficMixHtml}
			${subRulersHtml}
			${factorsHtml}
			<div class="card-subtitle">${isEn ? "Score conversion: purity = 100 − composite risk. Risk blends local traits 25% + IPPure 60% + BotClass 10% + Net.Coffee 5% (renormalized by available sources; Tor exit floors risk at 90). Factor pills above are local deductions and do not sum directly to the final score." : "评分换算：纯净分 = 100 − 综合风险分。风险分按本地属性 25% + IPPure 60% + BotClass 10% + Net.Coffee 5% 加权（缺源时按可用源归一化；Tor 出口风险至少 90）。上方因子是本地扣分项，不直接相加等于最终分。"}</div>
		</div>

		<div class="lookup-grid">
			<div class="lookup-kv"><span class="lookup-k">${isEn ? "Registered Country" : "注册地 (Registered)"}</span><span class="lookup-v">${orig.registeredCountry ? renderRegionHtml(orig.registeredCountry, `${isEn ? orig.registeredCountryEn : orig.registeredCountryZh} (${orig.registeredCountry})${orig.rirFull ? ` · ${orig.rirFull}` : ""}`, false) : "-"}</span></div>
			<div class="lookup-kv"><span class="lookup-k">${isEn ? "Usage Location" : "使用地 (Usage)"}</span><span class="lookup-v">${renderRegionHtml(orig.usageCountry || data.countryCode, localizeGeoDisplay(data, isEn) || data.location, false)}</span></div>
			<div class="lookup-kv"><span class="lookup-k">ASN / ISP</span><span class="lookup-v mono">${escapeHtml([data.asn, data.isp].filter((v) => v && v !== "-").join(" · ") || "-")}</span></div>
			<div class="lookup-kv"><span class="lookup-k">${isEn ? "IP Range" : "分配网段 / IP Range"}</span><span class="lookup-v mono">${escapeHtml(orig.ipRange || data.bgp?.prefix || "-")}</span></div>
			<div class="lookup-kv"><span class="lookup-k">${isEn ? "NetName" : "所属机构 / NetName"}</span><span class="lookup-v">${escapeHtml(orig.netname || data.org || "-")}</span></div>
			<div class="lookup-kv"><span class="lookup-k">rDNS (PTR)</span><span class="lookup-v mono">${escapeHtml(data.reverse || (isEn ? "No PTR record" : "无 PTR / 未检出"))}</span></div>
			<div class="lookup-kv"><span class="lookup-k">${isEn ? "Timezone" : "时区"}</span><span class="lookup-v mono">${escapeHtml(data.timezone || "-")}</span></div>
		</div>

		${ipTypeMatrixHtml}
		${riskBarsHtml}
		${nqLibsHtml}
		${securityHtml}
		${renderLeafletMapShell(data)}
		${geoCompareHtml}
		${dnsblHtml}
		${renderBgpSvgTopology(data.bgp, data.isp)}
		${rdapHtml}

		<div class="intel-subsection">
			<div class="intel-subhead">
				<span class="intel-subtitle">${isEn ? "Quick Tools & External Cross-Validation" : "站内联动与外部权威交叉核验"}</span>
				<button type="button" id="btn-toggle-ext-tools" class="action-chip-btn">${escapeHtml(state.ipIntelExtExpanded ? t("btnCollapseCrossCheck") : t("btnExpandCrossCheck"))}</button>
			</div>
			<div class="ext-links-row">
				<a class="ext-link-btn" href="#/dns" data-route="/dns">🔍 ${escapeHtml(t("navDns"))}</a>
				<a class="ext-link-btn" href="#/webrtc" data-route="/webrtc">🛡️ ${escapeHtml(t("navWebrtc"))}</a>
				<a class="ext-link-btn" href="#/whois/${encIp}">📜 Whois / RDAP</a>
				<a class="ext-link-btn" href="https://www.shodan.io/host/${encIp}" target="_blank" rel="noopener noreferrer">Shodan</a>
				<a class="ext-link-btn" href="https://www.abuseipdb.com/check/${encIp}" target="_blank" rel="noopener noreferrer">AbuseIPDB</a>
				<a class="ext-link-btn" href="https://www.virustotal.com/gui/ip-address/${encIp}" target="_blank" rel="noopener noreferrer">VirusTotal</a>
				<a class="ext-link-btn" href="https://bgp.tools/prefix/${encIp}" target="_blank" rel="noopener noreferrer">BGP.tools</a>
				<div id="ext-tools-extra" class="ext-links-row" ${state.ipIntelExtExpanded ? "" : "hidden"}>${extraToolsHtml}</div>
			</div>
		</div>
	`;

	renderIpIntelDnsblItems();
	mountIntelLeafletMap(data, isEn);

	document.getElementById("lookup-res-ip")?.addEventListener("click", () => {
		copyToClipboard(data.ip, "IP");
	});
	document.getElementById("btn-copy-nq-report")?.addEventListener("click", () => {
		const txt = buildNqTextReport(data, rdap);
		copyToClipboard(txt, "NQ Report");
	});
	document.getElementById("btn-export-ip-card")?.addEventListener("click", () => openCardModalAndGenerate(null));
	document.getElementById("btn-toggle-ext-tools")?.addEventListener("click", () => {
		state.ipIntelExtExpanded = !state.ipIntelExtExpanded;
		const extra = document.getElementById("ext-tools-extra");
		const btn = document.getElementById("btn-toggle-ext-tools");
		if (extra) extra.hidden = !state.ipIntelExtExpanded;
		if (btn) btn.textContent = state.ipIntelExtExpanded ? t("btnCollapseCrossCheck") : t("btnExpandCrossCheck");
	});
	document.querySelectorAll("[data-dnsbl-cat]").forEach((btn) => {
		btn.addEventListener("click", () => {
			state.ipIntelDnsblFilter = btn.dataset.dnsblCat;
			document.querySelectorAll("[data-dnsbl-cat]").forEach((b) =>
				b.classList.toggle("is-active", b === btn),
			);
			renderIpIntelDnsblItems();
		});
	});
}

function renderBatchIntelResult(results) {
	const resultBox = document.getElementById("lookup-result");
	if (!resultBox) return;
	const isEn = getLang() === "en";

	if (state.intelLeafletMap) {
		state.intelLeafletMap.remove();
		state.intelLeafletMap = null;
		state.intelLeafletTileLayer = null;
	}

	resultBox.innerHTML = `
		<div class="intel-subsection">
			<div class="intel-subhead">
				<span class="intel-subtitle">${escapeHtml(t("batchCompareTitle"))}</span>
				<span class="status-chip good">${results.length} ${isEn ? "Targets" : "个目标"}</span>
			</div>
			<div class="table-scroll">
				<table class="data-table" id="nq-batch-table">
					<thead>
						<tr>
							<th>${escapeHtml(t("batchColIp"))}</th>
							<th>${escapeHtml(t("batchColRoute"))}</th>
							<th>${escapeHtml(t("batchColRisk"))}</th>
							<th>${escapeHtml(t("batchColBl"))}</th>
							<th>${escapeHtml(t("batchColMedia"))}</th>
						</tr>
					</thead>
					<tbody>
						${results
							.map((d) => {
								if (!d.ok) {
									return `
										<tr>
											<td class="mono">${escapeHtml(d.target || "-")}</td>
											<td colspan="4" class="card-subtitle">${escapeHtml(localizeErrorText(d.error || t("error"), isEn))}</td>
										</tr>
									`;
								}
								const nq = d.nq || {};
								const risk = typeof nq.riskScore === "number" ? nq.riskScore : Math.max(0, 100 - (d.score ?? 100));
								const meta = classifyRiskClient(risk, nq.riskLevel);
								const riskCls = risk < 25 ? "good" : risk < 50 ? "warn" : "danger";
								const bl = nq.blacklistSummary || { listedCount: null, total: 0 };
								const orig = d.origin || {};
								const reg = orig.registeredCountry || "-";
								const use = orig.usageCountry || d.countryCode || "-";
								const consensusTxt = (isEn ? nq.ipTypeConsensus?.summaryEn : nq.ipTypeConsensus?.summaryZh) || "-";
								const gRisk = d.geoCompare?.googleCnRisk;
								const driftTxt = gRisk ? (isEn ? gRisk.titleEn : gRisk.titleZh) : "-";
								const typeMeta = getIpTypeMeta(d.ipType);
								const bScoreStyle = getPurityScoreStyle(d.score ?? Math.max(0, 100 - risk), isEn);
								return `
									<tr class="batch-click-row" data-inspect-batch-ip="${escapeHtml(d.ip)}">
										<td>
											<div class="mono">
												${d._query && d._query !== d.ip ? `<div class="card-subtitle">${isEn ? "Domain" : "域名"} ${escapeHtml(d._query)} →</div>` : ""}
												<strong>${escapeHtml(fmtIpPrivacy(d.ip))}</strong>
												<span class="batch-score-pill num" style="--score-color:${bScoreStyle.color};--score-soft:${bScoreStyle.softBg};--score-border:${bScoreStyle.border}">${bScoreStyle.score}/100</span>
											</div>
											<div class="batch-sub-pills">
												${orig.isBroadcast ? `<span class="origin-pill is-broadcast">${escapeHtml(t("ipOriginBroadcast"))}</span>` : orig.isNative ? `<span class="origin-pill is-native">${escapeHtml(t("ipOriginNative"))}</span>` : ""}
												${typeMeta ? `<span class="ip-type-badge ${typeMeta.cls}">${escapeHtml(typeMeta.label)}</span>` : ""}
											</div>
										</td>
										<td>${renderRegionHtml(use, `${isEn ? "Registered" : "注册地"} ${reg} → ${isEn ? "In use" : "使用地"} ${use} · ${orig.rirFull || orig.rir || "-"}`, false)}<div class="card-subtitle">${escapeHtml(d.asn || "-")}</div></td>
										<td><span class="status-chip ${riskCls} num">${risk}% · ${escapeHtml(meta.label)}</span></td>
										<td><span class="status-chip ${typeof bl.listedCount !== "number" || !bl.total ? "neutral" : bl.listedCount === 0 ? "good" : "danger"} num">${typeof bl.listedCount === "number" && bl.total ? `${bl.listedCount}/${bl.total}` : isEn ? "Not checked" : "未检测"}</span></td>
										<td class="card-subtitle">${escapeHtml(consensusTxt)} · ${escapeHtml(driftTxt)}</td>
									</tr>
								`;
							})
							.join("")}
					</tbody>
				</table>
			</div>
		</div>
	`;

	resultBox.querySelectorAll("[data-inspect-batch-ip]").forEach((row) => {
		row.addEventListener("click", () => {
			const ip = row.dataset.inspectBatchIp;
			const input = document.getElementById("lookup-input");
			if (input && ip) input.value = ip;
			if (ip) runDeepIntel(ip);
		});
	});
}

async function runDeepIntel(rawTarget, opts = {}) {
	const targetStr = String(rawTarget || "").trim();
	const resultBox = document.getElementById("lookup-result");
	const hintEl = document.getElementById("lookup-hint");
	const btn = document.getElementById("btn-lookup-submit");
	if (!targetStr || !resultBox) return;

	if (!opts.isAuto && !opts.keepAuto) {
		state.userCustomLookupActive = true;
		state.userEditingLookup = false;
	}

	const allTargets = [...new Set(targetStr.split(/[\s,;，；]+/).map((s) => s.trim()).filter(Boolean))];
	const targets = allTargets.slice(0, 5);
	if (!targets.length) return;
	if (allTargets.length > targets.length) showToast(t("batchTruncated"));

	const reqId = ++state.deepIntelReqId;
	const inputEl = document.getElementById("lookup-input");
	if (inputEl && opts.isAuto && !state.userEditingLookup && document.activeElement !== inputEl) {
		inputEl.value = targets.join(", ");
	}
	syncLookupClearBtn();

	if (hintEl) hintEl.hidden = true;
	resultBox.hidden = false;
	resultBox.className = "lookup-result";
	resultBox.innerHTML = `<div class="is-loading-pulse">${escapeHtml(t("loading"))} (${escapeHtml(targets.join(", "))})</div>`;

	const langParam = getLang() === "en" ? "en" : "zh";
	try {
		if (targets.length >= 2) {
			const settled = await Promise.all(
				targets.map(async (itemTarget) => {
					try {
						const res = await fetchWithTimeout(
							`/api/intel?target=${encodeURIComponent(itemTarget)}&lang=${langParam}`,
							{ cache: "no-store" },
							11000,
						).then((r) => r.json());
						if (res?.ok) {
							await relocalizeIntelGeo(res, langParam === "en");
							state.homeIntelCache.set(res.ip, res);
						}
						return res?.ok ? { ...res, _query: itemTarget } : { ok: false, target: itemTarget, error: res?.error || t("error") };
					} catch (e) {
						return { ok: false, target: itemTarget, error: e?.message || t("error") };
					}
				}),
			);
			if (reqId !== state.deepIntelReqId) return;
			state.batchIntelResults = settled;
			renderBatchIntelResult(settled);
			renderHomePurityCard("");
			return;
		}

		const target = targets[0];
		const cached = opts.isManual ? null : state.homeIntelCache.get(target);
		const [intelRes, rdapRes] = await Promise.allSettled([
			cached
				? Promise.resolve(cached)
				: fetchWithTimeout(`/api/intel?target=${encodeURIComponent(target)}&lang=${langParam}`, { cache: "no-store" }, 11000).then((r) => r.json()),
			fetchWithTimeout(`/api/rdap?target=${encodeURIComponent(target)}`, { cache: "no-store" }, 7500).then((r) => r.json()),
		]);

		if (reqId !== state.deepIntelReqId) return;

		if (intelRes.status !== "fulfilled" || !intelRes.value?.ok) {
			throw new Error(intelRes.value?.error || t("error"));
		}

		const data = intelRes.value;
		await relocalizeIntelGeo(data, langParam === "en");
		const rdap = rdapRes.status === "fulfilled" && rdapRes.value?.ok ? rdapRes.value : null;
		state.batchIntelResults = null;
		state.ipIntelLastData = { data, rdap, query: target, source: opts.isAuto ? "auto" : "manual" };
		if (data?.ip) {
			state.homeIntelCache.set(data.ip, data);
			renderHomePurityCard(data.ip);
			renderHomeBridgeSummary();
		}
		state.ipIntelDnsblFilter = "all";
		renderIpIntelResult(data, rdap);
	} catch (err) {
		if (reqId !== state.deepIntelReqId) return;
		resultBox.className = "lookup-result is-error";
		resultBox.textContent = localizeErrorText(err?.message || t("error"), getLang() === "en");
	}
}

/* ==========================================================================
   六、VIEW 3：AI 专项检测 (#/ai)
   ========================================================================== */
function syncAiModeButtons() {
	document.querySelectorAll("[data-ai-mode]").forEach((btn) => {
		btn.classList.toggle("is-active", btn.dataset.aiMode === state.aiMode);
	});
}

function ensureAiIntelFetched(ip) {
	if (!ip || state.homeIntelCache.has(ip) || state.homeIntelPending.has(ip) || state.homeIntelFailed.has(ip)) return;
	const langParam = getLang() === "en" ? "en" : "zh";
	state.homeIntelPending.add(ip);
	fetchWithTimeout(`/api/intel?target=${encodeURIComponent(ip)}&lang=${langParam}`, { cache: "no-store" }, 10000)
		.then((r) => r.json())
		.then(async (json) => {
			if (json?.ok) {
				state.homeIntelFailed.delete(ip);
				await relocalizeIntelGeo(json, getLang() === "en");
				state.homeIntelCache.set(ip, json);
			} else {
				state.homeIntelFailed.add(ip);
			}
		})
		.catch(() => {
			state.homeIntelFailed.add(ip);
		})
		.finally(() => {
			state.homeIntelPending.delete(ip);
			renderHomeBridgeSummary();
			if (state.aiStarted) {
				renderAiDedicatedSummary();
				renderAiConsistency();
			}
		});
}

async function runAiSection(force = false) {
	if (force) {
		state.aiExtraRtt.clear();
	}
	state.aiFingerprint = collectBrowserFingerprint();
	const { ip: resolvedIp, hit } = getAiModeTrace();
	const initialIp = resolvedIp || hit?.ip || state.summary.overseasV4 || "";
	if (initialIp) ensureAiIntelFetched(initialIp);

	renderAiDedicatedSummary();
	renderAiConsistency();
	renderAiHistory();

	// trace 端点实测支持 CORS，可读出口 IP；Google 系端点无 CORS，用 no-cors
	// 不透明响应测可达性（完成=可达，超时/网络失败=不可达），每个 chip 必落终态。
	const extraProbes = [
		{ id: "claude-main", url: "https://claude.ai/cdn-cgi/trace" },
		{ id: "anthropic-docs", url: "https://docs.anthropic.com/cdn-cgi/trace" },
		{ id: "chatgpt-main", url: "https://chatgpt.com/cdn-cgi/trace" },
		{ id: "openai-api", url: "https://api.openai.com/cdn-cgi/trace" },
	];
	const googleProbes = [
		{ id: "ag-web", url: "https://antigravity.google/favicon.ico" },
		{ id: "ag-api", url: "https://cloudcode-pa.googleapis.com/favicon.ico" },
		{ id: "ag-auth", url: "https://accounts.google.com/favicon.ico" },
		{ id: "gemini-web", url: "https://gemini.google.com/favicon.ico" },
		{ id: "gemini-studio", url: "https://aistudio.google.com/favicon.ico" },
		{ id: "gemini-api", url: "https://generativelanguage.googleapis.com/favicon.ico" },
		{ id: "google-search", url: "https://www.google.com/favicon.ico" },
		{ id: "google-youtube", url: "https://www.youtube.com/favicon.ico" },
	];
	// chatgpt/sora 不在 20 站分流表内，AI 页单独探 trace 并写入 splitResults 供出口判定
	const aiSplitTargets = [
		{ id: "chatgpt", domain: "chatgpt.com" },
		{ id: "sora", domain: "sora.chatgpt.com" },
	].filter((t) => force || !state.splitResults.get(t.id)?.ok);

	const splitNeedIds = ["claude", "anthropic", "openai"];
	const missingSplitSites = [
		...SPLIT_SITES.filter((s) => splitNeedIds.includes(s.id) && (force || !state.splitResults.get(s.id)?.ok)),
		...aiSplitTargets,
	];

	await Promise.all([
		...missingSplitSites.map(async (site) => {
			const hosts = [site.domain, ...(site.fallbacks || [])];
			for (const host of hosts) {
				try {
					const start = performance.now();
					const res = await fetchWithTimeout(
						`https://${host}/cdn-cgi/trace`,
						{ referrerPolicy: "no-referrer", credentials: "omit" },
						3800,
					);
					if (!res.ok) continue;
					const parsed = parseTraceText(await res.text());
					if (!parsed.ip) continue;
					state.splitResults.set(site.id, {
						ok: true,
						host,
						ip: parsed.ip,
						colo: parsed.colo || "-",
						loc: parsed.loc || "",
						http: parsed.http || "-",
						rtt: Math.round(performance.now() - start),
					});
					ensureAiIntelFetched(parsed.ip);
					renderAiDedicatedSummary();
					renderAiConsistency();
					break;
				} catch {
					// 尝试回退域名
				}
			}
			if (!state.splitResults.get(site.id)?.ok) {
				state.splitResults.set(site.id, { ok: false, host: site.domain, ip: "", colo: "-", loc: "", http: "-", rtt: null, error: "unreachable" });
				renderAiDedicatedSummary();
			}
		}),
		...extraProbes.map(async (p) => {
			const start = performance.now();
			try {
				const res = await fetchWithTimeout(
					p.url,
					{ cache: "no-store", referrerPolicy: "no-referrer", credentials: "omit" },
					4000,
				);
				state.aiExtraRtt.set(p.id, { ok: res.ok, rtt: res.ok ? Math.round(performance.now() - start) : null });
			} catch {
				state.aiExtraRtt.set(p.id, { ok: false, rtt: null });
			}
			renderAiDedicatedSummary();
		}),
		...googleProbes.map(async (p) => {
			const start = performance.now();
			try {
				await fetchWithTimeout(p.url, { mode: "no-cors", cache: "no-store", referrerPolicy: "no-referrer", credentials: "omit" }, 4500);
				state.aiExtraRtt.set(p.id, { ok: true, rtt: Math.round(performance.now() - start) });
			} catch {
				state.aiExtraRtt.set(p.id, { ok: false, rtt: null });
			}
			renderAiDedicatedSummary();
		}),
		!force && state.officialStatuses.length
			? Promise.resolve()
			: fetchOfficialStatuses(force).then((pack) => {
					if (pack.ok === false || !(pack.items || []).length) {
						state.officialStatusState = "failed";
						state.officialStatusError = pack.error || "";
					} else {
						state.officialStatusState = "done";
						state.officialStatuses = pack.items || [];
					}
					updateStatusNavBadge();
					renderAiDedicatedSummary();
				}),
		ensureDnsProbed(force),
		ensureWebRtcProbed(force),
	]);
}

function getAiModeTrace() {
	// v6 兜底本站边缘与分流表：海外 v6 探针失败不等于没开 IPv6
	const edgeV6 = state.edgeProfile?.ip?.includes(":") ? state.edgeProfile : null;
	const splitV6 = Array.from(state.splitResults.values()).find((r) => r?.ok && r.ip?.includes(":"));
	const v6Ip = state.summary.overseasV6 || state.summary.domesticV6 || edgeV6?.ip || splitV6?.ip || "";
	const v6Code = String(
		state.summary.overseasV6Code || state.summary.domesticV6Code || edgeV6?.countryCode || splitV6?.loc || "",
	).toUpperCase();
	const v6Geo =
		state.summary.overseasV6Geo || state.summary.domesticV6Geo || edgeV6?.location || splitV6?.loc || "";
	const resolveDualStackRisk = (overCode) => {
		if (!v6Ip) return "v4-only";
		// domesticV6 有值不等于国内 v6：全局代理时它也是海外出口，只认归属地 CN
		if (v6Code === "CN") return "cn-v6";
		if (v6Code && overCode && v6Code !== overCode) return "cross-country";
		return "clean";
	};

	if (state.aiMode === "gemini") {
		const splitFallback = state.splitResults.get("claude") || state.splitResults.get("chatgpt");
		const edgeOver = !state.edgeProfile?.isLocalPreviewFallback && state.edgeProfile?.ip ? state.edgeProfile.ip : "";
		const overIp = state.summary.overseasV4 || edgeOver || splitFallback?.ip || "";
		const overCode = String(
			state.summary.overseasV4Code || state.edgeProfile?.countryCode || splitFallback?.loc || "",
		).toUpperCase();
		return {
			service: "gemini",
			primary: splitFallback || null,
			hit: overIp ? { ip: overIp, loc: overCode, colo: state.edgeProfile?.colo || "-" } : null,
			ip: overIp,
			v6Ip,
			v6Code,
			v6Geo,
			dualStackRisk: resolveDualStackRisk(overCode),
		};
	}
	if (state.aiMode === "gpt") {
		const primary = state.splitResults.get("chatgpt");
		const candidates = [
			primary,
			state.splitResults.get("openai"),
			state.splitResults.get("sora"),
			state.cfTierResults.get("openai"),
		];
		const hit = candidates.find((x) => x?.ok && x.ip);
		const overCode = String(hit?.loc || state.summary.overseasV4Code || state.edgeProfile?.countryCode || "").toUpperCase();
		return { service: "gpt", primary, hit, ip: hit?.ip || "", v6Ip, v6Code, v6Geo, dualStackRisk: resolveDualStackRisk(overCode) };
	}
	const primary = state.splitResults.get("claude");
	const candidates = [primary, state.splitResults.get("anthropic")];
	const hit = candidates.find((x) => x?.ok && x.ip);
	const overCode = String(hit?.loc || state.summary.overseasV4Code || state.edgeProfile?.countryCode || "").toUpperCase();
	return { service: "claude", primary, hit, ip: hit?.ip || "", v6Ip, v6Code, v6Geo, dualStackRisk: resolveDualStackRisk(overCode) };
}

function getAiSplitPeers(service) {
	if (service === "gpt") {
		return [
			state.splitResults.get("chatgpt"),
			state.splitResults.get("openai"),
			state.splitResults.get("sora"),
		];
	}
	if (service === "claude") {
		return [state.splitResults.get("claude"), state.splitResults.get("anthropic")];
	}
	return [];
}

function formatAiLeakBadges(leakAudit, stateRef, isEn, pendingText) {
	const dnsMap = {
		pending: ["neutral", pendingText],
		failed: ["warn", isEn ? "Probe Timeout" : "探针超时 / 未响应"],
		cn_leak: ["danger", isEn ? "CN DNS Leak !" : "海外 DNS 回落国内 !"],
		blocked_region: ["danger", isEn ? "Blocked Region DNS !" : "DNS 落入 AI 禁区 !"],
		domestic_only: ["warn", isEn ? "CN DNS Only !" : "仅国内 DNS !"],
		overseas_diff: ["warn", isEn ? "Cross-Border DNS" : "海外 DNS 跨国解析"],
		clean: ["good", isEn ? "No Leak ✓" : "未检测到泄露 ✓"],
	};
	const rtcMap = {
		pending: ["neutral", pendingText],
		cn_leak: ["danger", isEn ? "Leaked Domestic IP !" : "暴露国内真 IP !"],
		public_mismatch: ["danger", isEn ? "Exit IP Mismatch !" : "公网反射 IP 异样 !"],
		tun_exposed: ["warn", isEn ? "Proxy TUN Exposed" : "暴露代理虚拟网卡"],
		lan_leak: ["warn", isEn ? "LAN IP Exposed" : "暴露局域网内网 IP"],
		clean: ["good", isEn ? "Protected / No Leak ✓" : "无公网泄露 ✓"],
	};
	const [dnsCls, dnsTxt] = dnsMap[leakAudit.dnsStatus] || dnsMap.pending;
	const [rtcCls, rtcTxt] = rtcMap[leakAudit.rtcStatus] || rtcMap.pending;
	return { dnsCls, dnsTxt, rtcCls, rtcTxt };
}

// AI 扣分项「直达排查」：按因子 key 映射已核对的页面/锚点/参数（校对 A）
const AI_FACTOR_ROUTES = {
	dns: { route: "/leak", param: "dns" },
	webrtc: { route: "/leak", param: "webrtc" },
	split: { route: "/", param: "split" },
	dualstack: { route: "/", param: "split" },
	tz: { route: "/whoami", param: "" },
	lang: { route: "/whoami", param: "" },
	region: { route: "/cloud", param: "" },
	endpoint: { route: "/link", param: "probes" },
	"geo-drift": { route: "/ip", param: "__AI_IP__" },
	intel: { route: "/ip", param: "__AI_IP__" },
};
function aiFactorKey(f) {
	if (f.key) return f.key;
	const z = f.labelZh || "";
	return /DNS/.test(z) ? "dns" : /WebRTC/.test(z) ? "webrtc" : /时区/.test(z) ? "tz" : /语言|简繁/.test(z) ? "lang"
		: /分流|多出口|跨国混杂/.test(z) ? "split" : /IPv6/.test(z) ? "dualstack" : /送中|地区漂移/.test(z) ? "geo-drift"
		: /非官方|封禁|禁区|欧洲区/.test(z) ? "region" : /不可达|连通异常|核心链路|受阻/.test(z) ? "endpoint" : "intel";
}
function renderAiFactorPills(factors, isEn, aiIp) {
	return factors.map((f) => {
		const label = `${escapeHtml(isEn ? f.labelEn : f.labelZh)}${f.delta < 0 ? ` (${f.delta})` : " ✓"}`;
		if (!(f.delta < 0)) return `<span class="score-factor-pill is-ok">${label}</span>`;
		const target = AI_FACTOR_ROUTES[aiFactorKey(f)] || AI_FACTOR_ROUTES.intel;
		const param = target.param === "__AI_IP__" ? aiIp || "" : target.param;
		return `<button type="button" class="score-factor-pill is-deduct" data-ai-factor-route="${target.route}" data-ai-factor-param="${escapeHtml(param)}" title="${isEn ? "Open the matching check" : "直达对应检测排查"}">${label} ${isEn ? "Check ↗" : "直达排查 ↗"}</button>`;
	}).join("");
}
function bindAiFactorPills(box) {
	box.querySelectorAll("[data-ai-factor-route]").forEach((btn) => {
		btn.addEventListener("click", () => navigateTo(btn.dataset.aiFactorRoute, btn.dataset.aiFactorParam || "", true));
	});
}

function renderGeminiDedicatedView(box, ctx) {
	const {
		isEn,
		trace,
		aiIp,
		aiIntel,
		aiLocCode,
		aiColo,
		cnIpRaw,
		cnIp,
		fp,
		tzCons,
		langCons,
		leakAudit,
		leakBadges,
		dnsOk,
		dnsDetailText,
		rtcDetailText,
		safetyRows,
		aiTypeMeta,
		aiConsensus,
		pendingText,
	} = ctx;

	const support = checkGeminiRegionSupport(aiLocCode);
	if (aiIp) {
		recordExitHistory("ai-gemini", {
			ip: aiIp,
			colo: aiColo,
			loc: aiLocCode,
			supported: support.supported,
		});
	}

	const probe = (id) => state.aiExtraRtt.get(id);
	const agWeb = probe("ag-web");
	const agApi = probe("ag-api");
	const agAuth = probe("ag-auth");
	const gemWeb = probe("gemini-web");
	const gemStudio = probe("gemini-studio");
	const gemApi = probe("gemini-api");
	const gSearch = probe("google-search");
	const gYoutube = probe("google-youtube");

	const googleCnRisk = aiIntel?.geoCompare?.googleCnRisk || aiIntel?.nq?.geoCompare?.googleCnRisk || null;
	const trust = evaluateGeminiTrustScore({
		support,
		aiIntel,
		googleCnRisk,
		dualStackRisk: trace.dualStackRisk,
		agWebOk: agWeb?.ok,
		agApiOk: agApi?.ok,
		geminiWebOk: gemWeb?.ok,
		googleSearchOk: gSearch?.ok,
		googleYtOk: gYoutube?.ok,
		dnsStatus: leakAudit.dnsStatus,
		dnsOk,
		dnsChecked: state.dnsItems.length > 0,
		rtcStatus: leakAudit.rtcStatus,
		rtcLeak: leakAudit.rtcStatus !== "clean" && leakAudit.rtcStatus !== "pending",
		rtcChecked: Boolean(state.webrtc),
		tzStatus: tzCons.status,
		langStatus: langCons.status,
		langTag: fp.rawLanguages?.[0] || "",
	});

	// 后端无 Gemini/Google 官方状态源：直接落终态，不假装查询中
	const statusChip = `<span class="status-chip neutral">${isEn ? "No official status source integrated" : "未接入 Google 官方状态源"}</span>`;

	const probeChip = (label, res) => {
		const cls = !res ? "neutral" : res.ok ? (res.rtt < 500 ? "good" : "warn") : "danger";
		const txt = !res ? "..." : res.ok ? `${res.rtt}ms` : t("timeout");
		return `<span class="status-chip ${cls} num">${escapeHtml(label)}: ${escapeHtml(txt)}</span>`;
	};

	const v6GeoLabel = state.privacy.hideAllGeo
		? "-"
		: dedupLocationText(trace.v6Geo || trace.v6Code || "-");
	const v6CardHtml = trace.v6Ip
		? `<button type="button" class="ai-tri-card ${trace.dualStackRisk === "clean" ? "tone-blue" : "tone-terra"} is-clickable" data-ai-card-ip="${escapeHtml(trace.v6Ip)}">
				<span class="ai-tri-label">${isEn ? "Public IPv6 Dual-Stack" : "公网 IPv6 双栈状态"}</span>
				<span class="ai-tri-ip mono">${escapeHtml(fmtIpPrivacy(trace.v6Ip))}</span>
				<span class="ai-tri-meta">${renderCountryFlagSvg(trace.v6Code)}${escapeHtml(v6GeoLabel)} · ${trace.dualStackRisk === "cn-v6" ? (isEn ? "CN v6 Risk!" : "国内直连 v6 警告") : trace.dualStackRisk === "cross-country" ? (isEn ? "Cross-Country!" : "与 v4 跨国") : (isEn ? "Region Aligned ✓" : "同区正常 ✓")}</span>
			</button>`
		: `<div class="ai-tri-card tone-blue">
				<span class="ai-tri-label">${isEn ? "Public IPv6 Dual-Stack" : "公网 IPv6 双栈状态"}</span>
				<span class="ai-tri-ip">${isEn ? "IPv4 Only" : "未开启公网 IPv6"}</span>
				<span class="ai-tri-meta"><span class="status-chip good">${isEn ? "Zero IPv6 Bypass Risk ✓" : "仅 IPv4 · 无双栈穿帮风险 ✓"}</span></span>
			</div>`;

	const cnBadgeTone =
		googleCnRisk?.level === "high" || googleCnRisk?.level === "cn"
			? "danger"
			: googleCnRisk?.level === "warn"
				? "warn"
				: googleCnRisk?.level === "clean"
					? "good"
					: "neutral";
	const cnBadgeText = googleCnRisk
		? isEn
			? googleCnRisk.titleEn
			: googleCnRisk.titleZh
		: pendingText;

	const googleSelfCheckLinks = [
		{
			url: "https://policies.google.com/country-association-form",
			title: isEn ? "Google Account Country Association (Official)" : "Google 账号地区关联查询 / 改区申诉",
			desc: isEn ? "Check which country Google binds to your account and appeal if stuck in CN" : "最核心：查看 Google 当前判定的账号所属国，若被误绑为 CN 等受限区可申诉改区",
		},
		{
			url: "https://policies.google.com/terms",
			title: isEn ? "Google Terms Region Version" : "Google 服务条款地区版本",
			desc: isEn ? "Scroll to bottom footer to see your active Google Terms country version" : "滑到底部核对页面显示的「国家/地区版本」",
		},
		{
			url: "https://payments.google.com/gp/w/home/settings",
			title: isEn ? "Google Payments Profile Country" : "Google 付款资料与账单国家",
			desc: isEn ? "Verify billing country before subscribing to AI Pro / Ultra or Antigravity quotas" : "订阅 AI Pro / Ultra 与 Antigravity 额度前核对账单国家/地区",
		},
		{
			url: "https://www.google.com/ncr",
			title: isEn ? "Google Search Real-Time Geo (Anti-CN Drift)" : "Google 搜索实时定位 (防送中实测)",
			desc: isEn ? "Check footer location at the bottom of Google Search results" : "直接打开搜索页看页脚定位是否被识别为中国大陆/香港",
		},
		{
			url: "https://www.youtube.com/",
			title: isEn ? "YouTube Region Code Indicator" : "YouTube 左上角地区码实测",
			desc: isEn ? "Verify the 2-letter region suffix next to YouTube logo (e.g. SG / US / JP)" : "看左上角 Logo 旁地区码是否为 SG / US / JP 等支持地区",
		},
	];

	const geminiGeoText = state.privacy.hideAllGeo
		? "-"
		: dedupLocationText((aiIntel ? localizeGeoDisplay(aiIntel, isEn) : "") || aiLocCode || "-");
	const geminiCountryName = aiLocCode ? countryNameForLang(aiLocCode, isEn) : aiLocCode;
	const geminiCityRaw = localizeGeoPart(aiIntel?.city || "", isEn);
	const geminiRegionDisplay = state.privacy.hideAllGeo
		? "-"
		: !geminiCityRaw || geminiCityRaw === "-" || geminiCityRaw.toLowerCase() === String(geminiCountryName || "").toLowerCase()
			? `${geminiCountryName} · ${aiLocCode}`
			: `${geminiCountryName} · ${geminiCityRaw}`;

	box.innerHTML = `
		<div class="ai-tri-grid">
			<button type="button" class="ai-tri-card tone-olive is-clickable" data-ai-card-ip="${escapeHtml(cnIpRaw)}">
				<span class="ai-tri-label">${escapeHtml(chinaExitCardText(isEn).label)}</span>
				<span class="ai-tri-ip mono">${escapeHtml(cnIp)}</span>
				<span class="ai-tri-meta">${renderCountryFlagSvg("CN")}${escapeHtml(chinaExitCardText(isEn).meta)}</span>
			</button>
			<button type="button" class="ai-tri-card tone-terra is-clickable" data-ai-card-ip="${escapeHtml(aiIp)}">
				<span class="ai-tri-label">${isEn ? "Google / Gemini Egress IPv4" : "Google / Gemini 出口 IPv4"}</span>
				<span class="ai-tri-ip mono">${escapeHtml(aiIp ? fmtIpPrivacy(aiIp) : t("loading"))}</span>
				<span class="ai-tri-meta">${aiIp ? `${renderCountryFlagSvg(aiLocCode)}${escapeHtml(geminiGeoText)}${aiIntel?.isp ? ` · ${escapeHtml(aiIntel.isp)}` : ""}` : "-"}</span>
			</button>
			${v6CardHtml}
		</div>

		<div class="ai-golden-grid">
			<div class="ai-panel-card ai-trust-card">
				<div class="ai-panel-head">
					<span class="ai-panel-kicker">GEMINI / ANTIGRAVITY TRUST SCORE</span>
					<span class="status-chip ${trust.tone === "blue" ? "neutral" : trust.tone}">${escapeHtml(isEn ? trust.tierEn : trust.tierZh)}${trust.pending ? (isEn ? " · Preliminary" : " · 初步") : ""}</span>
				</div>
				<div class="ai-trust-hero">
					<span class="ai-trust-num num tone-${escapeHtml(trust.tone)}">${trust.score}</span>
					<div class="ai-trust-verdict">
						<div class="ai-trust-tier">${escapeHtml(isEn ? trust.tierEn : trust.tierZh)}</div>
						<div class="card-subtitle">${escapeHtml(isEn ? trust.summaryEn : trust.summaryZh)}</div>
					</div>
				</div>
				<div class="ai-trust-ruler-wrap">
					<div class="ai-trust-ruler">
						<span class="ai-trust-needle" style="left: ${trust.score}%"></span>
					</div>
					<div class="ai-trust-ticks num">
						<span>0 ${isEn ? "High Risk" : "高危"}</span>
						<span>25</span>
						<span>50</span>
						<span>75</span>
						<span>100 ${isEn ? "Ideal" : "极佳"}</span>
					</div>
				</div>
				<div class="ai-trust-factors">
					${renderAiFactorPills(trust.factors, isEn, aiIp)}
				</div>
				<div class="ai-trust-footer-multi">
					<div class="ai-trust-footer-row">
						<span>${isEn ? "Gemini / Antigravity Tier" : "Gemini / Antigravity 地区分级"}</span>
						<span class="status-chip ${support.supported === false ? "danger" : support.tier === "tier1" || support.tier === "hk_mo" ? "good" : support.supported ? "warn" : "neutral"}">
							${escapeHtml(isEn ? support.labelEn : support.labelZh)}
						</span>
					</div>
					<div class="ai-trust-footer-row">
						<span>${isEn ? "Google / YouTube Geo-Drift" : "Google / YouTube 防送中判定"}</span>
						<span class="status-chip ${cnBadgeTone}">${escapeHtml(cnBadgeText)}</span>
					</div>
					${
						aiLocCode === "HK" || aiLocCode === "MO"
							? `<div class="ai-trust-footer-row">
									<span>${isEn ? "AI Studio Direct API Note" : "AI Studio 直连 API 提示"}</span>
									<span class="card-subtitle">${isEn ? "AGY & Gemini Web/App direct OK; AI Studio API requires Vertex AI or non-HK/MO" : "AGY 与 Gemini 网页/App 直连可用；AI Studio API 需走 Vertex AI 或非港澳节点"}</span>
								</div>`
							: ""
					}
				</div>
			</div>

			<div class="ai-panel-card">
				<div class="ai-panel-head">
					<span class="ai-panel-kicker">${isEn ? "GOOGLE ACCOUNT REGION & GEO-DRIFT TOOLKIT" : "GOOGLE 账号地区归属与防送中自查工具箱"}</span>
				</div>
				<div class="card-subtitle">${isEn ? "Browsers isolate cross-site Google cookies by design; click the official links below to verify your logged-in Google account country & YouTube region:" : "受浏览器同源安全隔离限制，网页无法直接读取你的 Google 登录态；点下方官方入口即可一步核对账号实际所属国家："}</div>
				<div class="ai-google-links-list">
					${googleSelfCheckLinks
						.map(
							(lk) => `
						<a href="${escapeHtml(lk.url)}" target="_blank" rel="noopener noreferrer" class="ai-google-link-item">
							<div class="ai-google-link-main">
								<span class="ai-google-link-title">${escapeHtml(lk.title)}</span>
								<span class="ai-google-link-desc">${escapeHtml(lk.desc)}</span>
							</div>
							<span class="ai-google-link-cta">${isEn ? "Check ↗" : "去核对 ↗"}</span>
						</a>
					`,
						)
						.join("")}
				</div>
			</div>
		</div>

		<div class="ai-mid-grid">
			<div class="ai-panel-card">
				<div class="ai-panel-head">
					<span class="ai-panel-kicker">${isEn ? "ANTIGRAVITY · GEMINI · GOOGLE AVAILABILITY" : "ANTIGRAVITY · GEMINI · GOOGLE 分层可用性实测"}</span>
					<a href="#/status" class="inline-jump-link" data-route="/status">${isEn ? "Status Board →" : "服务状态 →"}</a>
				</div>
				<div class="ai-probe-group">
					<div class="ai-probe-group-title">${isEn ? "1. Antigravity Core Endpoints" : "1. Antigravity 核心环境"}</div>
					<div class="ai-probe-chips">
						${probeChip("antigravity.google", agWeb)}
						${probeChip("cloudcode-pa API", agApi)}
						${probeChip("Google OAuth", agAuth)}
					</div>
				</div>
				<div class="ai-probe-group">
					<div class="ai-probe-group-title">${isEn ? "2. Gemini Web & Developer" : "2. Gemini 网页与开发者"}</div>
					<div class="ai-probe-chips">
						${probeChip("gemini.google.com", gemWeb)}
						${probeChip("AI Studio", gemStudio)}
						${probeChip("Gemini API", gemApi)}
					</div>
				</div>
				<div class="ai-probe-group">
					<div class="ai-probe-group-title">${isEn ? "3. Google Base Services & Official Status" : "3. Google 基础生态与官方状态"}</div>
					<div class="ai-probe-chips">
						${probeChip(isEn ? "Google Search" : "Google 搜索", gSearch)}
						${probeChip("YouTube", gYoutube)}
						${statusChip}
					</div>
				</div>
			</div>

			<div class="ai-panel-card">
				<div class="ai-panel-head">
					<span class="ai-panel-kicker">${isEn ? "GOOGLE EGRESS ATTRIBUTES & LEAK AUDIT" : "GOOGLE 出口属性、安全因子与防泄露审计"}</span>
					${aiIp ? `<button type="button" class="action-chip-btn" id="btn-ai-inspect-ip">${isEn ? "Full Report →" : "去 IP 体检 →"}</button>` : ""}
				</div>
				<div class="ai-kv-rows">
					<div class="ai-kv-row">
						<span class="ai-kv-k">${isEn ? "Region & City" : "地区与城市"}</span>
						<span class="ai-kv-v">${aiLocCode ? `${renderCountryFlagSvg(aiLocCode)}${escapeHtml(geminiRegionDisplay)}` : "-"}</span>
					</div>
					<div class="ai-kv-row">
						<span class="ai-kv-k">${isEn ? "IP Attribute" : "IP 属性"}</span>
						<span class="ai-kv-v">
							${aiTypeMeta ? `<span class="ip-type-badge ${aiTypeMeta.cls}">${escapeHtml(aiTypeMeta.label)}</span>` : `<span class="card-subtitle">${escapeHtml(pendingText)}</span>`}
							${aiConsensus && aiConsensus !== "-" ? `<span class="mini-badge">${escapeHtml(aiConsensus)}</span>` : ""}
						</span>
					</div>
					<div class="ai-kv-row">
						<span class="ai-kv-k">ASN / ISP</span>
						<span class="ai-kv-v mono">${escapeHtml(aiIntel?.asn || (aiIp && aiIp === state.edgeProfile?.ip ? state.edgeProfile?.asn : "") || "-")}${aiIntel?.isp ? ` · ${escapeHtml(aiIntel.isp)}` : ""}</span>
					</div>
					<div class="ai-safety-mini-row">
						${safetyRows
							.map((row) => {
								const cls = row.flag === null ? "neutral" : row.flag ? "danger" : "good";
								const label = row.flag === null ? `${row.label}: ...` : row.flag ? `${row.label}: ${isEn ? "Yes" : "检出"}` : `${row.label} ✓`;
								return `<span class="status-chip ${cls}">${escapeHtml(label)}</span>`;
							})
							.join("")}
					</div>
					<div class="ai-kv-row">
						<span class="ai-kv-k">DNS ${isEn ? "Leak" : "泄露检测"}</span>
						<span class="ai-kv-v">
							<span class="status-chip ${leakBadges.dnsCls}">${escapeHtml(leakBadges.dnsTxt)}</span>
							${dnsDetailText ? `<span class="card-subtitle mono">${escapeHtml(dnsDetailText)}</span>` : ""}
							<a href="#/leak" class="inline-jump-link" data-route="/leak" data-route-param="dns">${isEn ? "Audit ↗" : "详查 ↗"}</a>
						</span>
					</div>
					<div class="ai-kv-row">
						<span class="ai-kv-k">WebRTC UDP</span>
						<span class="ai-kv-v">
							<span class="status-chip ${leakBadges.rtcCls}">${escapeHtml(leakBadges.rtcTxt)}</span>
							${rtcDetailText ? `<span class="card-subtitle mono">${escapeHtml(rtcDetailText)}</span>` : ""}
							<a href="#/leak" class="inline-jump-link" data-route="/leak" data-route-param="webrtc">${isEn ? "Audit ↗" : "详查 ↗"}</a>
						</span>
					</div>
				</div>
			</div>
		</div>
	`;

	document.getElementById("btn-ai-inspect-ip")?.addEventListener("click", () => {
		if (aiIp) navigateTo("/ip", aiIp, true);
	});
	bindAiFactorPills(box);
	box.querySelectorAll("[data-ai-card-ip]").forEach((btn) => {
		btn.addEventListener("click", () => {
			const ip = btn.dataset.aiCardIp;
			if (ip) navigateTo("/ip", ip, true);
		});
	});
}

function renderAiDedicatedSummary() {
	const box = document.getElementById("ai-dedicated-summary");
	if (!box) return;
	const isEn = getLang() === "en";
	const trace = getAiModeTrace();
	const { service, primary, hit } = trace;

	const aiIp = trace.ip || hit?.ip || "";
	if (aiIp) ensureAiIntelFetched(aiIp);

	// 严格同 IP 才用 intel，禁止借海外出口的城市/ISP/安全分冒充 AI 出口（串数据）
	const cachedIntel = aiIp ? state.homeIntelCache.get(aiIp) : null;
	const aiIntel = cachedIntel && (!cachedIntel.ip || cachedIntel.ip === aiIp) ? cachedIntel : null;
	const aiLocCode = hit?.loc || aiIntel?.origin?.usageCountry || aiIntel?.countryCode || (aiIp && aiIp === state.summary.overseasV4 ? state.summary.overseasV4Code : "") || (aiIp && aiIp === state.edgeProfile?.ip ? state.edgeProfile?.countryCode : "") || "";
	const aiColo = hit?.colo || state.edgeProfile?.colo || "-";

	const cnIpRaw = state.summary.domesticIp || "";
	const cfIpRaw =
		!state.edgeProfile?.isLocalPreviewFallback && state.edgeProfile?.ip
			? state.edgeProfile.ip
			: state.summary.overseasV4 || "";
	const cnIp = fmtIpPrivacy(cnIpRaw);
	const cfEdgeIp = fmtIpPrivacy(cfIpRaw);

	const fp = state.aiFingerprint || collectBrowserFingerprint();
	state.aiFingerprint = fp;
	const tzCons = evaluateAiTimezoneConsistency(aiLocCode, fp.timeZone);
	const langCons = evaluateAiLanguageConsistency(
		aiLocCode,
		fp.rawLanguages?.length ? fp.rawLanguages : fp.languages,
		fp.sysLocale,
	);

	const leakAudit = inspectAiLeakState({
		service,
		aiIp,
		aiLocCode,
		domesticIp: state.summary.domesticIp || "",
		domesticV6: state.summary.domesticV6 || "",
		domesticCode: state.summary.domesticCode || "",
		domesticV6Code: state.summary.domesticV6Code || "",
		overseasV4: state.summary.overseasV4 || "",
		overseasV6: state.summary.overseasV6 || "",
		dnsItems: state.dnsItems,
		dnsDone: state.dnsDone,
		webrtc: state.webrtc,
		splitPeers: getAiSplitPeers(service),
	});
	const dnsOk = leakAudit.dnsStatus === "clean";
	const aiTypeMeta = getIpTypeMeta(aiIntel?.ipType || (aiIp && aiIp === state.summary.overseasV4 ? state.summary.overseasIpType : ""));
	const aiConsensus = isEn ? aiIntel?.nq?.ipTypeConsensus?.summaryEn : aiIntel?.nq?.ipTypeConsensus?.summaryZh;
	const sec = aiIntel?.nq?.securityFlags || {};
	const intelFailed = Boolean(aiIp && state.homeIntelFailed.has(aiIp) && !aiIntel);
	const pendingText = intelFailed ? (isEn ? "Intel fetch failed · retry" : "核验失败 · 可重测") : isEn ? "Scanning..." : "核验中...";
	const leakBadges = formatAiLeakBadges(leakAudit, state, isEn, pendingText);

	// 组装 DNS 与 WebRTC 实测明细（脱敏并确保用户能直观看到真实探测依据）
	const dnsItem = leakAudit.dnsHighlightItem;
	const dnsIpMasked = dnsItem?.ip ? fmtIpPrivacy(dnsItem.ip) : "";
	const dnsIspText = dnsItem?.isp && dnsItem.isp !== "未知" && dnsItem.isp !== "Unknown" ? ` · ${dnsItem.isp}` : "";
	const dnsCountText =
		leakAudit.dnsProbeCount > 0
			? ` (${isEn ? `${leakAudit.dnsProbeCount} global` : `实测 ${leakAudit.dnsProbeCount} 路海外`})`
			: "";
	const dnsDetailText = dnsItem
		? `${dnsIpMasked}${dnsIspText}${dnsCountText}`
		: leakAudit.dnsStatus === "pending"
			? isEn
				? "Probing 4 recursive DNS resolvers..."
				: "正在并发探测 4 路递归 DNS..."
			: leakAudit.dnsStatus === "failed"
				? isEn
					? "Global DNS probes timed out; click Retest or Audit"
					: "海外 DNS 探针暂未返回，可点右上角重测或前往详查"
				: "";

	const maskIpsInText = (txt) =>
		!state.privacy.hideIp
			? txt
			: String(txt || "").replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b|(?:[0-9a-fA-F]{0,4}:){2,7}[0-9a-fA-F]{0,4}/g, (m) =>
					maskIpAddress(m),
				);
	const rtcSummaryRaw = isEn ? leakAudit.rtcSummaryEn : leakAudit.rtcSummaryZh;
	const rtcDetailText = rtcSummaryRaw
		? maskIpsInText(rtcSummaryRaw)
		: leakAudit.rtcStatus === "pending"
			? isEn
				? "Running ICE checks on 4 STUN servers..."
				: "正在向 4 组 STUN 发起 ICE 探测..."
			: leakAudit.rtcDetail
				? fmtIpPrivacy(leakAudit.rtcDetail)
				: "";

	const safetyRows = [
		{ label: "VPN", flag: aiIntel ? Boolean(sec.vpn) : null },
		{
			label: isEn ? "Proxy" : "代理 (Proxy)",
			flag: aiIntel ? Boolean(sec.proxyConfirmed || (sec.proxy && sec.proxyConfirmed !== false) || sec.residentialProxy) : null,
		},
		{ label: "Tor", flag: aiIntel ? Boolean(sec.tor) : null },
		{ label: isEn ? "Crawler / Bot" : "机器人 (Bot)", flag: aiIntel ? Boolean(sec.bot) : null },
		{ label: isEn ? "Abuse History" : "滥用 / 黑名单", flag: aiIntel ? Boolean(sec.abuser || (aiIntel.nq?.blacklistSummary?.listedCount || 0) > 0) : null },
	];

	if (service === "gemini") {
		renderGeminiDedicatedView(box, {
			isEn,
			trace,
			aiIp,
			aiIntel,
			aiLocCode,
			aiColo,
			cnIpRaw,
			cnIp,
			fp,
			tzCons,
			langCons,
			leakAudit,
			leakBadges,
			dnsOk,
			dnsDetailText,
			rtcDetailText,
			safetyRows,
			aiTypeMeta,
			aiConsensus,
			pendingText,
		});
		return;
	}

	const support = checkAiRegionSupport(aiLocCode, service);
	if (aiIp) {
		recordExitHistory(`ai-${service}`, {
			ip: aiIp,
			colo: aiColo,
			loc: aiLocCode,
			supported: support.supported,
		});
	}

	const targetDisplayIp = aiIp
		? fmtIpPrivacy(aiIp)
		: primary && !primary.ok
			? (isEn ? `Trace Restricted (${primary.error || "WAF"})` : `Trace 受限 (${primary.error || "WAF"})`)
			: t("loading");

	const rtt1 = service === "gpt" ? state.aiExtraRtt.get("chatgpt-main") : state.aiExtraRtt.get("claude-main");
	const rtt2 = service === "gpt" ? state.aiExtraRtt.get("openai-api") : state.aiExtraRtt.get("anthropic-docs");
	const lbl1 = service === "gpt" ? "chatgpt.com" : "claude.ai";
	const lbl2 = service === "gpt" ? "api.openai.com" : "docs.anthropic.com";

	const trust = evaluateAiTrustScore({
		service,
		support,
		aiIntel,
		dualStackRisk: trace.dualStackRisk,
		splitDiff: leakAudit.splitDiff,
		rtt1Ok: rtt1?.ok,
		rtt2Ok: rtt2?.ok,
		dnsStatus: leakAudit.dnsStatus,
		dnsOk,
		dnsChecked: state.dnsItems.length > 0,
		rtcStatus: leakAudit.rtcStatus,
		rtcLeak: leakAudit.rtcStatus !== "clean" && leakAudit.rtcStatus !== "pending",
		rtcChecked: Boolean(state.webrtc),
		tzStatus: tzCons.status,
		langStatus: langCons.status,
		langTag: fp.rawLanguages?.[0] || "",
	});

	const officialItem = state.officialStatuses.find((s) => s.id === (service === "gpt" ? "openai" : "anthropic"));
	const statusChip = officialItem
		? `<span class="status-chip ${officialItem.indicator === "none" ? "good" : "warn"}">${escapeHtml(officialItem.name)}: ${escapeHtml(officialItem.description)}</span>`
		: state.officialStatusState === "failed"
			? `<span class="status-chip warn">${isEn ? "Official status fetch failed" : "官方状态拉取失败"}</span>`
			: `<span class="status-chip neutral">${isEn ? "Checking..." : "查询中..."}</span>`;

	const svcName = service === "gpt" ? "ChatGPT" : "Claude AI";

	box.innerHTML = `
		<div class="ai-tri-grid">
			<button type="button" class="ai-tri-card tone-olive is-clickable" data-ai-card-ip="${escapeHtml(cnIpRaw)}">
				<span class="ai-tri-label">${escapeHtml(chinaExitCardText(isEn).label)}</span>
				<span class="ai-tri-ip mono">${escapeHtml(cnIp)}</span>
				<span class="ai-tri-meta">${renderRegionHtml("CN", chinaExitCardText(isEn).meta, state.privacy.hideAllGeo || state.privacy.hideDomesticGeo)}</span>
			</button>
			<button type="button" class="ai-tri-card tone-blue is-clickable" data-ai-card-ip="${escapeHtml(cfIpRaw)}">
				<span class="ai-tri-label">${isEn ? "Cloudflare Egress IP" : "Cloudflare 出口 IP"}</span>
				<span class="ai-tri-ip mono">${escapeHtml(cfEdgeIp)}</span>
				<span class="ai-tri-meta">${renderRegionHtml(state.edgeProfile?.countryCode || state.summary.overseasV4Code, formatColoName(state.edgeProfile?.colo, isEn ? "en" : "zh"), state.privacy.hideAllGeo)}</span>
			</button>
			<button type="button" class="ai-tri-card tone-terra is-clickable" data-ai-card-ip="${escapeHtml(aiIp)}">
				<span class="ai-tri-label">${escapeHtml(svcName)} ${isEn ? "Egress IP" : "出口 IP"}</span>
				<span class="ai-tri-ip mono">${escapeHtml(targetDisplayIp)}</span>
				<span class="ai-tri-meta">${aiIp ? renderRegionHtml(aiLocCode, `${formatColoName(aiColo, isEn ? "en" : "zh")}${aiIntel?.isp ? ` · ${aiIntel.isp}` : ""}`, state.privacy.hideAllGeo) : "-"}</span>
			</button>
		</div>

		<div class="ai-golden-grid">
			<div class="ai-panel-card ai-trust-card">
				<div class="ai-panel-head">
					<span class="ai-panel-kicker">${escapeHtml(svcName.toUpperCase())} TRUST SCORE</span>
					<span class="status-chip ${trust.tone === "blue" ? "neutral" : trust.tone}">${escapeHtml(isEn ? trust.tierEn : trust.tierZh)}${trust.pending ? (isEn ? " · Preliminary" : " · 初步") : ""}</span>
				</div>
				<div class="ai-trust-hero">
					<span class="ai-trust-num num tone-${escapeHtml(trust.tone)}">${trust.score}</span>
					<div class="ai-trust-verdict">
						<div class="ai-trust-tier">${escapeHtml(isEn ? trust.tierEn : trust.tierZh)}</div>
						<div class="card-subtitle">${escapeHtml(isEn ? trust.summaryEn : trust.summaryZh)}</div>
					</div>
				</div>
				<div class="ai-trust-ruler-wrap">
					<div class="ai-trust-ruler">
						<span class="ai-trust-needle" style="left: ${trust.score}%"></span>
					</div>
					<div class="ai-trust-ticks num">
						<span>0 ${service === "gpt" ? (isEn ? "Blocked" : "受限") : (isEn ? "High Risk" : "高危")}</span>
						<span>25</span>
						<span>50</span>
						<span>75</span>
						<span>100 ${service === "gpt" ? (isEn ? "Full" : "满血") : (isEn ? "Trusted" : "可信")}</span>
					</div>
				</div>
				<div class="ai-trust-factors">
					${renderAiFactorPills(trust.factors, isEn, aiIp)}
				</div>
				<div class="ai-trust-footer">
					<span>${escapeHtml(svcName)} ${isEn ? "Supported Region" : "支持地区"}</span>
					<span class="status-chip ${support.supported === true ? "good" : support.supported === false ? "danger" : "neutral"}">
						${support.supported === true ? (isEn ? `Normal (${support.cc})` : `正常 (${support.cc})`) : escapeHtml(isEn ? support.labelEn : support.labelZh)}
					</span>
				</div>
			</div>

			<div class="ai-panel-card ai-attr-card">
				<div class="ai-panel-head">
					<span class="ai-panel-kicker">${escapeHtml(svcName.toUpperCase())} ${isEn ? "EGRESS ATTRIBUTES" : "出口 IP 属性"}</span>
					${aiIp ? `<button type="button" class="action-chip-btn" id="btn-ai-inspect-ip">${isEn ? "Full Report →" : "去 IP 体检 →"}</button>` : ""}
				</div>
				<div class="ai-kv-rows">
					<div class="ai-kv-row">
						<span class="ai-kv-k">${isEn ? "Region" : "地区"}</span>
						<span class="ai-kv-v">${aiLocCode ? renderRegionHtml(aiLocCode, countryNameForLang(aiLocCode, isEn), state.privacy.hideAllGeo) : "-"}</span>
					</div>
					<div class="ai-kv-row">
						<span class="ai-kv-k">${isEn ? "City" : "城市"}</span>
						<span class="ai-kv-v">${escapeHtml(state.privacy.hideAllGeo ? "-" : localizeGeoPart(aiIntel?.city || "", isEn) || (aiIntel ? localizeGeoDisplay(aiIntel, isEn) : "") || formatColoName(aiColo, isEn ? "en" : "zh"))}</span>
					</div>
					<div class="ai-kv-row">
						<span class="ai-kv-k">${isEn ? "IP Attribute" : "IP 属性"}</span>
						<span class="ai-kv-v">
							${aiTypeMeta ? `<span class="ip-type-badge ${aiTypeMeta.cls}">${escapeHtml(aiTypeMeta.label)}</span>` : `<span class="card-subtitle">${escapeHtml(pendingText)}</span>`}
							${aiConsensus && aiConsensus !== "-" ? `<span class="mini-badge">${escapeHtml(aiConsensus)}</span>` : ""}
						</span>
					</div>
					<div class="ai-kv-row">
						<span class="ai-kv-k">ASN</span>
						<span class="ai-kv-v mono">${escapeHtml(aiIntel?.asn || (aiIp && aiIp === state.edgeProfile?.ip ? state.edgeProfile?.asn : "") || "-")}</span>
					</div>
					<div class="ai-kv-row">
						<span class="ai-kv-k">${isEn ? "ISP / Org" : "运营商"}</span>
						<span class="ai-kv-v">${escapeHtml(aiIntel?.isp || aiIntel?.org || "-")}</span>
					</div>
				</div>
			</div>
		</div>

		<div class="ai-mid-grid">
			<div class="ai-panel-card">
				<div class="ai-panel-head">
					<span class="ai-panel-kicker">${escapeHtml(svcName.toUpperCase())} ${isEn ? "IP SAFETY CHECK" : "出口 IP 安全检测"}</span>
					<span class="card-subtitle">${aiIntel ? (isEn ? "Live multi-DB verdict" : "多库实测判定") : escapeHtml(pendingText)}</span>
				</div>
				<div class="ai-kv-rows">
					${safetyRows
						.map((row) => {
							const cls = row.flag === null ? "neutral" : row.flag ? "danger" : "good";
							const txt =
								row.flag === null
									? pendingText
									: row.flag
										? isEn ? "Detected" : "已检出"
										: isEn ? "Clean / No" : "未检测到";
							return `
								<div class="ai-kv-row">
									<span class="ai-kv-k">${escapeHtml(row.label)}</span>
									<span class="status-chip ${cls}">${escapeHtml(txt)}</span>
								</div>
							`;
						})
						.join("")}
				</div>
			</div>

			<div class="ai-panel-card">
				<div class="ai-panel-head">
					<span class="ai-panel-kicker">${isEn ? "AVAILABILITY & LEAK AUDIT" : "可用性与防泄露检测"}</span>
					<a href="#/status" class="inline-jump-link" data-route="/status">${isEn ? "Status Board →" : "服务状态 →"}</a>
				</div>
				<div class="ai-kv-rows">
					<div class="ai-kv-row">
						<span class="ai-kv-k">${escapeHtml(lbl1)} / ${escapeHtml(lbl2)}</span>
						<span class="ai-kv-v">
							<span class="status-chip ${rtt1?.ok ? "good" : rtt1 ? "danger" : "neutral"} num">${escapeHtml(lbl1)}: ${rtt1?.ok ? `${rtt1.rtt}ms` : rtt1 ? t("timeout") : "..."}</span>
							<span class="status-chip ${rtt2?.ok ? "good" : rtt2 ? "warn" : "neutral"} num">${escapeHtml(lbl2)}: ${rtt2?.ok ? `${rtt2.rtt}ms` : rtt2 ? t("timeout") : "..."}</span>
						</span>
					</div>
					<div class="ai-kv-row">
						<span class="ai-kv-k">${escapeHtml(svcName)} ${isEn ? "Official" : "官方服务"}</span>
						<span class="ai-kv-v">${statusChip}</span>
					</div>
					<div class="ai-kv-row">
						<span class="ai-kv-k">DNS ${isEn ? "Leak" : "泄露检测"}</span>
						<span class="ai-kv-v">
							<span class="status-chip ${leakBadges.dnsCls}">${escapeHtml(leakBadges.dnsTxt)}</span>
							${dnsDetailText ? `<span class="card-subtitle mono">${escapeHtml(dnsDetailText)}</span>` : ""}
							<a href="#/leak" class="inline-jump-link" data-route="/leak" data-route-param="dns">${isEn ? "Audit ↗" : "详查 ↗"}</a>
						</span>
					</div>
					<div class="ai-kv-row">
						<span class="ai-kv-k">WebRTC UDP</span>
						<span class="ai-kv-v">
							<span class="status-chip ${leakBadges.rtcCls}">${escapeHtml(leakBadges.rtcTxt)}</span>
							${rtcDetailText ? `<span class="card-subtitle mono">${escapeHtml(rtcDetailText)}</span>` : ""}
							<a href="#/leak" class="inline-jump-link" data-route="/leak" data-route-param="webrtc">${isEn ? "Audit ↗" : "详查 ↗"}</a>
						</span>
					</div>
				</div>
			</div>
		</div>
	`;

	document.getElementById("btn-ai-inspect-ip")?.addEventListener("click", () => {
		if (aiIp) navigateTo("/ip", aiIp, true);
	});
	bindAiFactorPills(box);
	box.querySelectorAll("[data-ai-card-ip]").forEach((btn) => {
		btn.addEventListener("click", () => {
			const ip = btn.dataset.aiCardIp;
			if (ip) navigateTo("/ip", ip, true);
		});
	});
}

function renderAiConsistency() {
	const grid = document.getElementById("ai-env-grid");
	const chip = document.getElementById("ai-consistency-chip");
	if (!grid) return;

	const isEn = getLang() === "en";
	const fp = state.aiFingerprint || collectBrowserFingerprint();
	state.aiFingerprint = fp;

	const { hit } = getAiModeTrace();
	const aiLocCode = hit?.loc || state.summary.overseasV4Code || state.edgeProfile?.countryCode || "";
	const tzCons = evaluateAiTimezoneConsistency(aiLocCode, fp.timeZone);
	const langCons = evaluateAiLanguageConsistency(
		aiLocCode,
		fp.rawLanguages?.length ? fp.rawLanguages : fp.languages,
	);

	if (chip) {
		if (tzCons.status === "match" && langCons.status === "match") {
			chip.className = "status-chip good";
			chip.textContent = isEn ? `Timezone & Locale Aligned (${aiLocCode})` : `环境与出口完全一致 (${aiLocCode})`;
		} else if (tzCons.status === "cn_tz") {
			chip.className = "status-chip danger";
			chip.textContent = isEn
				? `Mainland Timezone Exposed (${aiLocCode})`
				: `检出中国大陆时区特征 (${aiLocCode})`;
		} else if (
			tzCons.status === "offset_city_diff" ||
			tzCons.status === "mismatch" ||
			langCons.status === "zh_script_diff" ||
			langCons.status === "mismatch"
		) {
			chip.className = "status-chip warn";
			chip.textContent = isEn
				? `Minor Env Diff Detected (${aiLocCode})`
				: `环境存在轻微差异 (${aiLocCode} · 已计入评估)`;
		} else {
			chip.className = "status-chip neutral";
			chip.textContent = t("aiEnvPill");
		}
	}

	const tzBadge =
		tzCons.status === "match"
			? `<span class="status-chip good">${isEn ? "TZ Match" : "时区一致"}</span>`
			: tzCons.status === "offset_city_diff"
				? `<span class="status-chip warn">${isEn ? "Same Offset · Diff City" : "同区异城"}</span>`
				: tzCons.status === "cn_tz"
					? `<span class="status-chip danger">${isEn ? "Mainland CN TZ" : "大陆时区暴露"}</span>`
					: tzCons.status === "mismatch"
						? `<span class="status-chip warn">${isEn ? "TZ Diff" : "时区跨区"}</span>`
						: "";
	const langBadge =
		langCons.status === "match"
			? `<span class="status-chip good">${isEn ? "Lang Match" : "语言一致"}</span>`
			: langCons.status === "zh_script_diff"
				? `<span class="status-chip warn">${isEn ? "ZH Script Diff" : "简繁不一致"}</span>`
				: langCons.status === "mismatch"
					? `<span class="status-chip warn">${isEn ? "Lang Diff" : "语言不一致"}</span>`
					: "";

	const cards = [
		{ label: isEn ? "Timezone" : "时区 (Timezone)", val: `${fp.timeZone} (${fp.utcOffset})`, badge: tzBadge, mono: true },
		{ label: isEn ? "Languages" : "首选语言 (Languages)", val: fp.languages, badge: langBadge, mono: false },
		{ label: isEn ? "OS & Browser" : "操作系统与浏览器", prefixHtml: renderOsIconSvg(fp.os), val: `${fp.os} · ${fp.browser} (${fp.screenRes})`, mono: false },
		{ label: "Cookies / Hardware", val: `Cookies ${fp.cookieEnabled ? "On" : "Off"} · ${fp.cores}C / ${fp.memory}`, mono: true },
		{ label: isEn ? "Canvas Hash" : "Canvas 指纹哈希", val: fp.canvasHash, mono: true },
		{ label: isEn ? "WebGL Renderer & Hash" : "WebGL 渲染器与哈希", val: `${fp.webglHash} · ${fp.webglRenderer}`, mono: false },
	];

	grid.innerHTML = cards
		.map(
			(c) => `
			<div class="ai-env-card">
				<div class="ai-env-head-row">
					<div class="ai-env-label">${escapeHtml(c.label)}</div>
					${c.badge || ""}
				</div>
				<div class="ai-env-value ${c.mono ? "mono" : ""}">${c.prefixHtml || ""}${escapeHtml(c.val)}</div>
			</div>
		`,
		)
		.join("");
}

function renderAiHistory() {
	const box = document.getElementById("ai-history-list");
	if (!box) return;
	const list = loadExitHistory(`ai-${state.aiMode}`);
	if (!list.length) {
		box.innerHTML = `<div class="card-subtitle">${getLang() === "en" ? "No exit history recorded yet" : "暂无历史出口轨迹，首次探测后自动保存"}</div>`;
		return;
	}
	box.innerHTML = list
		.map((item) => {
			const timeStr = new Date(item.ts || Date.now()).toLocaleString();
			return `
				<div class="history-item">
					<div>
						<span class="mono" style="font-weight:700">${escapeHtml(fmtIpPrivacy(item.ip))}</span>
						<span class="colo-pill" style="margin-left:6px">${escapeHtml(item.colo || "-")}</span>
						${item.loc ? `<span class="region-inline" style="margin-left:6px">${renderCountryFlagSvg(item.loc)}<span class="region-code-text">${escapeHtml(item.loc)}</span></span>` : ""}
					</div>
					<span class="card-subtitle mono">${escapeHtml(timeStr)}</span>
				</div>
			`;
		})
		.join("");
}

/* ==========================================================================
   七、VIEW 4：网络连通性 (#/link) — 35 站 4 大分区
   ========================================================================== */
function renderLinkStatusFilterBar() {
	const bar = document.getElementById("link-status-filter-bar");
	if (!bar) return;
	const options = [
		{ key: "all", label: t("linkFilterAll") },
		{ key: "fast", label: t("linkFilterFast") },
		{ key: "issue", label: t("linkFilterIssue") },
	];
	bar.innerHTML = options
		.map(
			(opt) =>
				`<button type="button" class="filter-pill${state.linkFilter === opt.key ? " is-active" : ""}" data-link-filter="${opt.key}">${escapeHtml(opt.label)}</button>`,
		)
		.join("");
	bar.querySelectorAll("[data-link-filter]").forEach((btn) => {
		btn.addEventListener("click", () => {
			state.linkFilter = btn.dataset.linkFilter || "all";
			renderLinkStatusFilterBar();
			applyLinkCardFilter();
		});
	});
}

function applyLinkCardFilter() {
	const blocks = document.querySelectorAll("#probe-groups-container .probe-group-block");
	for (const block of blocks) {
		let visibleCount = 0;
		const cards = block.querySelectorAll(".probe-card");
		for (const card of cards) {
			const id = card.id.replace("probe-card-", "");
			const res = state.probeResults.get(id);
			let show = true;
			if (state.linkFilter === "fast") {
				show = Boolean(res && res.ok && typeof res.latency === "number" && res.latency < 120);
			} else if (state.linkFilter === "issue") {
				show = Boolean(res && (!res.ok || res.latency === null || res.latency >= 120));
			}
			card.hidden = !show;
			if (show) visibleCount += 1;
		}
		block.hidden = visibleCount === 0 && state.linkFilter !== "all";
	}
}

function updateProbeCountLabels() {
	const total = getAllProbeItems().length;
	const isEn = getLang() === "en";
	const title = document.getElementById("link-probes-title");
	if (title) title.textContent = isEn ? `Global ${total}-Site Connectivity (10-Dot Sparkline)` : `全球 ${total} 站连通性与 10 点波动点阵`;
	const jump = document.querySelector('[data-jump-target="link-probes-section"]');
	if (jump) jump.textContent = isEn ? `${total}-Site Matrix` : `${total} 站连通点阵`;
	const retest = document.getElementById("btn-retest-probes");
	if (retest) retest.textContent = isEn ? `Retest All ${total} Sites` : `重测全部 ${total} 站`;
}

function rebuildProbeGroupsDom() {
	updateProbeCountLabels();
	renderLinkStatusFilterBar();
	const probeContainer = document.getElementById("probe-groups-container");
	if (!probeContainer) return;
	probeContainer.innerHTML = "";
	const isEn = getLang() === "en";

	for (const group of getAllProbeGroups()) {
		const block = document.createElement("div");
		block.className = "probe-group-block";
		const groupTitle = group.titleKey ? t(group.titleKey) : group.title;
		block.innerHTML = `
			<div class="group-heading">
				<div class="probe-head-left">
					<span class="group-label"><span class="accent-dot tone-olive"></span>${escapeHtml(groupTitle)} (${group.items.length})</span>
					<button type="button" class="action-chip-btn" data-refresh-group="${escapeHtml(group.id)}">${escapeHtml(t("btnRefreshGroup"))}</button>
				</div>
				<span class="group-stat num" id="probe-group-stat-${group.id}">0/${group.items.length}</span>
			</div>
			<div class="probe-grid" id="probe-grid-${group.id}"></div>
		`;

		block.querySelector("[data-refresh-group]")?.addEventListener("click", async () => {
			const targetGroup = getAllProbeGroups().find((g) => g.id === group.id);
			targetGroup?.items.forEach((it) => setProbeCardLoading(it.id));
			await runProbeGroup(group.id, (item, res) => {
				state.probeResults.set(item.id, res);
				updateProbeCardDom(item.id, res);
				updateProbeSummary();
			});
			renderDiagnosticReport();
		});

		const grid = block.querySelector(".probe-grid");
		for (const item of group.items) {
			const card = document.createElement("div");
			card.className = "probe-card";
			card.id = `probe-card-${item.id}`;
			card.title = `${item.domain} · ${t("clickToRetest")}`;
			const labelName = isEn && item.nameEn ? item.nameEn : item.name;

			card.innerHTML = `
				${item.isCustom ? `<button type="button" class="probe-del-btn" data-del-custom="${item.id}" title="${isEn ? "Remove custom site" : "移除"}">×</button>` : ""}
				<div class="probe-top">
					<div class="probe-site-id">
						${renderSiteIcon(item.icon, labelName)}
						<div class="probe-site-meta">
							<div class="probe-name">${escapeHtml(labelName)}</div>
							<div class="probe-domain">${escapeHtml(item.domain)}</div>
						</div>
					</div>
					<span class="probe-dot" data-role="dot"></span>
				</div>
				<div class="probe-bottom">
					<span class="latency-badge loading is-loading-pulse" data-role="latency">${t("loading")}</span>
					<span class="diff-badge" data-role="diff" hidden></span>
					<div class="probe-bar"><div class="probe-bar-fill" data-role="bar"></div></div>
				</div>
				<div class="sparkline-row" data-role="sparkline">
					${buildSparklineHtml([], null)}
				</div>
			`;

			card.addEventListener("click", async (e) => {
				if (e.target.closest("[data-del-custom]")) return;
				setProbeCardLoading(item.id);
				const hist = state.probeResults.get(item.id)?.history || [];
				const res = await probeSingleSite(item, hist);
				state.probeResults.set(item.id, res);
				updateProbeCardDom(item.id, res);
				updateProbeSummary();
				renderDiagnosticReport();
			});

			card.querySelector("[data-del-custom]")?.addEventListener("click", (e) => {
				e.stopPropagation();
				removeCustomSite(item.id);
				state.probeResults.delete(item.id);
				rebuildProbeGroupsDom();
				refreshAllProbeCards();
				showToast(t("customRemoved"));
			});

			grid.appendChild(card);
		}

		probeContainer.appendChild(block);
	}
	applyLinkCardFilter();
}

function setProbeCardLoading(id) {
	const card = document.getElementById(`probe-card-${id}`);
	if (!card) return;
	const badge = card.querySelector('[data-role="latency"]');
	const dot = card.querySelector('[data-role="dot"]');
	const bar = card.querySelector('[data-role="bar"]');
	const diffEl = card.querySelector('[data-role="diff"]');
	if (badge) {
		badge.className = "latency-badge loading is-loading-pulse";
		badge.textContent = t("loading");
	}
	if (dot) dot.className = "probe-dot";
	if (bar) {
		bar.className = "probe-bar-fill";
		bar.style.width = "0%";
	}
	if (diffEl) diffEl.hidden = true;
}

function updateProbeCardDom(id, res) {
	const card = document.getElementById(`probe-card-${id}`);
	if (!card) return;
	const badge = card.querySelector('[data-role="latency"]');
	const dot = card.querySelector('[data-role="dot"]');
	const bar = card.querySelector('[data-role="bar"]');
	const diffEl = card.querySelector('[data-role="diff"]');
	const sparkEl = card.querySelector('[data-role="sparkline"]');

	if (sparkEl) sparkEl.innerHTML = buildSparklineHtml(res.history || [], res.jitter);

	if (!res.ok || res.latency === null) {
		if (badge) {
			badge.className = "latency-badge bad";
			badge.textContent = t("timeout");
		}
		if (dot) dot.className = "probe-dot bad";
		if (bar) {
			bar.className = "probe-bar-fill bad";
			bar.style.width = "100%";
		}
		if (diffEl) diffEl.hidden = true;
		applyLinkCardFilter();
		return;
	}

	const level = res.latency < 120 ? "good" : res.latency < 350 ? "warn" : "bad";
	const pct = Math.min(100, Math.max(14, Math.round((res.latency / 480) * 100)));

	if (badge) {
		badge.className = `latency-badge ${level}`;
		badge.textContent = `${res.latency} ms`;
	}
	if (dot) dot.className = `probe-dot ${level}`;
	if (bar) {
		bar.className = `probe-bar-fill ${level}`;
		bar.style.width = `${pct}%`;
	}

	if (diffEl) {
		const delta = renderDeltaBadge(res.latency, state.baseline?.probes?.[id]);
		if (delta) {
			diffEl.hidden = false;
			diffEl.className = `diff-badge ${delta.cls}`;
			diffEl.textContent = delta.text;
		} else {
			diffEl.hidden = true;
		}
	}
	applyLinkCardFilter();
}

function updateProbeSummary() {
	updateProbeCountLabels();
	const allItems = getAllProbeItems();
	const total = allItems.length;
	let done = 0;
	let reachable = 0;
	let cntGood = 0;
	let cntWarn = 0;
	let cntBad = 0;

	for (const item of allItems) {
		const res = state.probeResults.get(item.id);
		if (res) {
			done += 1;
			if (res.ok && typeof res.latency === "number") {
				reachable += 1;
				if (res.latency < 120) cntGood += 1;
				else if (res.latency < 350) cntWarn += 1;
				else cntBad += 1;
			} else {
				cntBad += 1;
			}
		}
	}

	const summaryEl = document.getElementById("probe-summary");
	if (summaryEl) {
		summaryEl.textContent =
			done < total
				? `${done}/${total} · ${t("clickToRetest")}`
				: `${reachable}/${total} ${t("reachableText")} · ${t("clickToRetest")}`;
	}

	const denom = Math.max(1, done);
	const setSeg = (id, count) => {
		const cEl = document.getElementById(`dist-count-${id}`);
		const sEl = document.getElementById(`dist-seg-${id}`);
		if (cEl) cEl.textContent = String(count);
		if (sEl) sEl.style.width = `${Math.round((count / denom) * 100)}%`;
	};
	setSeg("good", cntGood);
	setSeg("warn", cntWarn);
	setSeg("bad", cntBad);

	for (const group of getAllProbeGroups()) {
		const results = group.items.map((i) => state.probeResults.get(i.id)).filter(Boolean);
		const okResults = results.filter((r) => r.ok && typeof r.latency === "number");

		const statEl = document.getElementById(`probe-group-stat-${group.id}`);
		if (statEl) {
			statEl.textContent =
				results.length < group.items.length
					? `${results.length}/${group.items.length}`
					: `${okResults.length}/${group.items.length} ${t("reachableText")}`;
		}

		const subEl = document.getElementById(`metric-sub-${group.id}`);
		const avgEl = document.getElementById(`metric-avg-${group.id}`);
		if (subEl) subEl.textContent = `${okResults.length}/${group.items.length} ${t("reachableText")}`;
		if (avgEl) {
			if (okResults.length > 0) {
				const avg = Math.round(okResults.reduce((s, r) => s + r.latency, 0) / okResults.length);
				avgEl.textContent = `${avg} ms`;
			} else if (results.length === group.items.length) {
				avgEl.textContent = t("timeout");
			} else {
				avgEl.textContent = "-";
			}
		}
	}
}

function refreshAllProbeCards() {
	for (const item of getAllProbeItems()) {
		const res = state.probeResults.get(item.id);
		if (res) updateProbeCardDom(item.id, res);
	}
	updateProbeSummary();
	applyLinkCardFilter();
}

function startContinuousProbe(manual = false) {
	if (manual) state.liveProbeManuallyPaused = false;
	if (state.liveProbeActive) return;
	state.liveProbeActive = true;
	const gen = ++state.probeRunSeq;
	const btn = document.getElementById("btn-live-probe");
	if (btn) {
		btn.classList.add("is-active");
		btn.textContent = t("btnLiveProbeActive");
	}

	const tick = async () => {
		if (!state.liveProbeActive || gen !== state.probeRunSeq || state.currentRoute !== "/link" || document.hidden) return;
		const queue = [...getAllProbeItems()];
		await Promise.all(
			Array.from({ length: 8 }, async () => {
				while (queue.length > 0 && state.liveProbeActive && !document.hidden) {
					const item = queue.shift();
					if (!item) break;
					const nextRes = await sampleSiteOnce(item, state.probeResults.get(item.id));
					if (gen !== state.probeRunSeq || !state.liveProbeActive) return;
					state.probeResults.set(item.id, nextRes);
					updateProbeCardDom(item.id, nextRes);
				}
			}),
		);
		if (gen === state.probeRunSeq) updateProbeSummary();
		if (state.liveProbeActive && gen === state.probeRunSeq && state.currentRoute === "/link" && !document.hidden) {
			state.liveProbeTimer = setTimeout(tick, 3500);
		}
	};

	state.liveProbeTimer = setTimeout(tick, 300);
}

function stopContinuousProbe(manual = false) {
	if (manual) state.liveProbeManuallyPaused = true;
	state.liveProbeActive = false;
	state.probeRunSeq += 1;
	if (state.liveProbeTimer) {
		clearTimeout(state.liveProbeTimer);
		state.liveProbeTimer = null;
	}
	const btn = document.getElementById("btn-live-probe");
	if (btn) {
		btn.classList.remove("is-active");
		btn.textContent = t("btnLiveProbePaused");
	}
}

/* ==========================================================================
   八、VIEW 5 & 6：DNS 泄露 (#/dns) & WebRTC (#/webrtc)
   ========================================================================== */
function renderDnsList() {
	const container = document.getElementById("dns-list");
	const chip = document.getElementById("dns-diagnosis-chip");
	const banner = document.getElementById("dns-verdict-banner");
	const descEl = document.getElementById("dns-verdict-desc");
	if (!container) return;

	const isEn = getLang() === "en";
	if (!state.dnsItems.length) {
		if (state.dnsPromise) {
			container.innerHTML = `<div class="dns-empty is-loading-pulse">${escapeHtml(t("dnsLoading"))}</div>`;
			if (chip) {
				chip.className = "status-chip neutral";
				chip.textContent = t("loading");
			}
		} else {
			container.innerHTML = `<div class="dns-empty">${escapeHtml(t("dnsEmpty"))}</div>`;
			if (chip) {
				chip.className = "status-chip neutral";
				chip.textContent = t("notDetected");
			}
		}
		if (banner) banner.className = "verdict-banner neutral";
		return;
	}

	const hasDomestic = state.dnsItems.some((i) => i.isDomestic);
	const hasOverseas = state.dnsItems.some((i) => !i.isDomestic);
	const overCount = state.dnsItems.filter((i) => !i.isDomestic).length;
	const domInOver = state.dnsItems.some((i) => !i.isDomestic && isMainlandChinaResolver(i, state.summary.domesticIp, state.summary.domesticCode));

	if (chip && banner && descEl) {
		if (domInOver) {
			chip.className = "status-chip danger";
			banner.className = "verdict-banner bad";
			chip.textContent = isEn ? `Possible DNS Leak Detected` : `检测到海外 DNS 疑似泄露`;
			descEl.textContent = isEn
				? "Global DNS resolver appears located in China ISP; proxy client may not be capturing DNS."
				: "部分海外递归探针返回国内运营商解析器，建议检查代理软件的远程 DNS / Fake-IP 设置。";
		} else if (hasDomestic && hasOverseas) {
			chip.className = "status-chip good";
			banner.className = "verdict-banner good";
			chip.textContent = isEn ? `Split DNS Clean (${state.dnsItems.length})` : `太棒了 · 双路分流无泄露 (${state.dnsItems.length} 出口)`;
			descEl.textContent = isEn
				? `China probes resolved domestically while ${overCount} global probes exited via overseas resolvers.`
				: `阿里云走国内递归、海外 ${overCount} 路探针均走海外 DNS 解析，分流隔离良好。`;
		} else if (hasOverseas) {
			chip.className = "status-chip blue";
			banner.className = "verdict-banner good";
			chip.textContent = isEn ? `Global DNS Clean (${state.dnsItems.length})` : `全海外 DNS 解析 (${state.dnsItems.length} 出口)`;
			descEl.textContent = isEn
				? "All detected DNS requests exited outside mainland China."
				: "全部递归解析均在海外完成。";
		} else {
			chip.className = "status-chip warn";
			banner.className = "verdict-banner warn";
			chip.textContent = isEn ? `China DNS Only (${state.dnsItems.length})` : `仅检出国内 DNS (${state.dnsItems.length} 出口)`;
			descEl.textContent = isEn
				? "Only domestic resolver responded; global DNS probes timed out."
				: "仅阿里云国内解析返回，海外递归探针当前未响应。";
		}
		const sumDns = document.getElementById("leak-summary-dns");
		if (sumDns) {
			sumDns.className = chip.className;
			sumDns.textContent = chip.textContent;
		}
	}

	container.innerHTML = "";
	for (const item of state.dnsItems) {
		const row = document.createElement("div");
		row.className = "dns-row";
		const ipDisplay = fmtIpPrivacy(item.ip);
		const shouldHideGeo =
			state.privacy.hideAllGeo || (state.privacy.hideDomesticGeo && item.isDomestic);
		const locDisplay = shouldHideGeo
			? maskLocation(item.location, item.isDomestic)
			: isEn && displayMessage(item.location) === "国内线路"
				? "Domestic route"
				: localizeGeoText(displayMessage(item.location), item.countryCode, getLang() === "en");

		const tagClass = item.isDomestic ? "tone-olive" : "tone-blue";
		const tagText = item.isDomestic ? t("dnsTagDom") : t("dnsTagOver");
		// 国内探针运营商原文是中文（电信/国内递归解析），英文模式映射，不混排
		const ispDisplay = isEn
			? String(displayMessage(item.isp) || "")
				.replace(/中国电信|电信/g, "China Telecom")
				.replace(/中国联通|联通/g, "China Unicom")
				.replace(/中国移动|移动/g, "China Mobile")
				.replace(/中国广电|广电/g, "China Broadnet")
				.replace(/阿里云/g, "Aliyun")
				.replace(/国内递归解析/g, "Domestic recursive resolver")
				.replace(/国内线路/g, "Domestic route")
			: displayMessage(item.isp);

		row.innerHTML = `
			<div class="ip-source">
				<div class="dns-provider-wrap">
					<span class="dns-provider">${escapeHtml(isEn && item.provider === "阿里云 DNS" ? "AliDNS" : item.provider)}</span>
					<span class="summary-tag ${tagClass}">${escapeHtml(tagText)}</span>
				</div>
				<div class="dns-isp" title="${escapeHtml(ispDisplay)}">${escapeHtml(ispDisplay)}</div>
			</div>
			<div class="ip-address-col">
				<span class="ip-value" title="${isEn ? "Click to copy DNS IP" : "点击复制 DNS IP"}">${escapeHtml(ipDisplay)}</span>
			</div>
			<div class="ip-geo-col">
				<div class="ip-geo" title="${escapeHtml(locDisplay)}">${renderRegionHtml("", locDisplay, shouldHideGeo)}</div>
			</div>
		`;

		row.querySelector(".ip-value")?.addEventListener("click", () => {
			copyToClipboard(item.ip, `${isEn && item.provider === "阿里云 DNS" ? "AliDNS" : item.provider} DNS IP`);
		});
		container.appendChild(row);
	}
}

function syncLeakDependentViews({ refreshWhoami = false } = {}) {
	renderDnsList();
	renderWebRtcView();
	if (state.aiStarted) {
		renderAiDedicatedSummary();
	}
	if (refreshWhoami && state.currentRoute === "/whoami" && state.whoamiStarted) {
		refreshWhoamiSnapshot();
	}
}

/**
 * 全站统一 DNS 探测调度：避免跨页竞态丢回调，并支持强制重测
 */
function ensureDnsProbed(force = false) {
	if (!force && state.dnsPromise) {
		return state.dnsPromise;
	}
	if (!force && state.dnsDone && state.dnsItems.length > 0) {
		return Promise.resolve(state.dnsItems);
	}
	const epoch = ++state.dnsEpoch;
	state.dnsStarted = true;
	state.dnsDone = false;
	if (force) {
		state.dnsItems = [];
	}
	syncLeakDependentViews({ refreshWhoami: false });

	const dnsList = document.getElementById("dns-list");
	if (dnsList && !state.dnsItems.length) {
		dnsList.innerHTML = `<div class="dns-empty is-loading-pulse">${escapeHtml(t("dnsLoading"))}</div>`;
	}

	let prevHadLeak = false;
	const p = runDnsChecks((items) => {
		if (epoch !== state.dnsEpoch) return;
		state.dnsItems = items;
		const hasLeakNow = items.some((i) => !i.isDomestic && isMainlandChinaResolver(i, state.summary.domesticIp, state.summary.domesticCode));
		const newlyLeaked = hasLeakNow && !prevHadLeak;
		prevHadLeak = hasLeakNow;
		syncLeakDependentViews({ refreshWhoami: newlyLeaked });
	})
		.then((items) => {
			if (epoch === state.dnsEpoch) {
				state.dnsItems = items;
			}
			return items;
		})
		.finally(() => {
			if (epoch !== state.dnsEpoch) return;
			state.dnsDone = true;
			state.dnsPromise = null;
			syncLeakDependentViews({ refreshWhoami: true });
			renderDiagnosticReport();
		});
	state.dnsPromise = p;
	return p;
}

/**
 * 全站统一 WebRTC 探测调度：复用进行中探测，重测时同步刷新 AI / 泄露 / 你是谁页面
 */
function ensureWebRtcProbed(force = false) {
	if (!force && state.webrtcPromise) {
		return state.webrtcPromise;
	}
	if (!force && state.webrtc) {
		return Promise.resolve(state.webrtc);
	}
	const epoch = ++state.webrtcEpoch;
	state.webrtcStarted = true;
	if (force) {
		state.webrtc = null;
	}
	syncLeakDependentViews({ refreshWhoami: false });

	const p = runWebRtcCheck()
		.then((res) => {
			if (epoch === state.webrtcEpoch) {
				state.webrtc = res;
			}
			return res;
		})
		.finally(() => {
			if (epoch !== state.webrtcEpoch) return;
			state.webrtcPromise = null;
			syncLeakDependentViews({ refreshWhoami: true });
			renderDiagnosticReport();
		});
	state.webrtcPromise = p;
	return p;
}

async function runDnsOnly() {
	return ensureDnsProbed(true);
}

function renderWebRtcView() {
	const badge = document.getElementById("webrtc-status-badge");
	const banner = document.getElementById("webrtc-verdict-banner");
	const desc = document.getElementById("webrtc-verdict-desc");
	const tbody = document.getElementById("webrtc-candidates-body");
	if (!badge || !tbody) return;

	const data = state.webrtc;
	const isEn = getLang() === "en";
	if (!data) {
		badge.className = "status-chip neutral";
		badge.textContent = t("loading");
		if (banner) banner.className = "verdict-banner neutral";
		tbody.innerHTML = `<tr><td colspan="5" class="card-subtitle is-loading-pulse">${escapeHtml(t("loading"))}</td></tr>`;
		return;
	}

	badge.textContent = isEn ? data.statusEn || data.status : data.status;
	const leakedCn = data.entries.some((e) => e.kind === "public" && state.summary.domesticIp && e.address === state.summary.domesticIp);
	if (leakedCn) {
		badge.className = "status-chip danger";
		if (banner) banner.className = "verdict-banner bad";
		if (desc) desc.textContent = isEn ? "Public STUN candidate matches China direct IP (UDP leaked)." : "检测到公网反射 IP 与国内宽带直连一致，UDP 流量可能未进入代理。";
	} else if (data.hasPublic) {
		badge.className = "status-chip warn";
		if (banner) banner.className = "verdict-banner warn";
		if (desc) desc.textContent = isEn ? "Public srflx IP detected via STUN (verify against exit IP)." : "通过 STUN 检出公网反射地址，请核对是否为当前期望代理出口 IP。";
	} else {
		badge.className = "status-chip good";
		if (banner) banner.className = "verdict-banner good";
		if (desc) desc.textContent = isEn ? "No public WebRTC IP leak detected." : "未暴露任何真实公网 IP，mDNS / 本地候选保护良好。";
	}
	const sumRtc = document.getElementById("leak-summary-webrtc");
	if (sumRtc) {
		sumRtc.className = badge.className;
		sumRtc.textContent = badge.textContent;
	}

	const list = data.candidates?.length ? data.candidates : data.entries || [];
	if (!list.length) {
		tbody.innerHTML = `<tr><td colspan="5" class="card-subtitle">${escapeHtml(t("webrtcEmpty"))}</td></tr>`;
		return;
	}

	tbody.innerHTML = list
		.map((c) => {
			const val = state.privacy.hideIp && c.kind !== "mdns" ? maskIpAddress(c.address) : c.address;
			const kindLabel = isEn && c.labelEn ? c.labelEn : c.label;
			const badgeCls = c.kind === "public" ? "warn" : c.kind === "mdns" ? "good" : "neutral";
			return `
				<tr>
					<td class="mono" style="font-weight:700">${escapeHtml(val)}</td>
					<td><span class="status-chip ${badgeCls}">${escapeHtml(kindLabel)}</span></td>
					<td class="mono">${escapeHtml(c.protocol || "UDP")}</td>
					<td class="mono">${escapeHtml(c.candType || "-")}</td>
					<td class="mono">${c.port ? escapeHtml(String(c.port)) : "-"}</td>
				</tr>
			`;
		})
		.join("");
}

async function runWebRtcOnly() {
	return ensureWebRtcProbed(true);
}

/* ==========================================================================
   九、VIEW 7：Cloudflare 全景诊断与边缘测速 (#/cloudflare)
   ========================================================================== */
function renderCfOverview() {
	const grid = document.getElementById("cf-overview-grid");
	if (!grid) return;
	const isEn = getLang() === "en";
	const langKey = isEn ? "en" : "zh";
	const p = state.edgeProfile;

	const selfTier = state.cfTierResults.get("self");
	const ip = (selfTier?.ok && selfTier.ip !== "-" ? selfTier.ip : p?.ip) || state.summary.overseasV4 || "-";
	const colo = (selfTier?.ok && selfTier.colo !== "-" ? selfTier.colo : p?.colo) || "-";
	const proto = [p?.httpProtocol, p?.tlsVersion].filter((v) => v && v !== "-").join(" · ") || "-";
	const oneRes = state.cfTierResults.get("oneoneone");
	const warpText = !oneRes ? (isEn ? "WARP: checking..." : "WARP: 检测中...") : !oneRes.ok ? (isEn ? "WARP: not detected" : "WARP: 未检出") : oneRes.warp && oneRes.warp !== "off" ? `WARP: ${oneRes.warp}` : "WARP: Off";

	const cards = [
		{ label: isEn ? "Cloudflare Egress IP" : "Cloudflare 出口 IP", val: fmtIpPrivacy(ip), mono: true },
		{ label: isEn ? "Hit Edge PoP" : "当前命中边缘机房", val: formatColoName(colo, langKey), mono: false },
		{ label: isEn ? "Transport & Security" : "传输协议与 WARP 状态", val: `${proto} · ${warpText}`, mono: true },
	];

	grid.innerHTML = cards
		.map(
			(c) => `
			<div class="ai-env-card">
				<div class="ai-env-label">${escapeHtml(c.label)}</div>
				<div class="ai-env-value ${c.mono ? "mono" : ""}">${escapeHtml(c.val)}</div>
			</div>
		`,
		)
		.join("");
}

function renderCfTierRows() {
	const tbody = document.getElementById("cf-tier-body");
	if (!tbody) return;
	const langKey = getLang() === "en" ? "en" : "zh";

	tbody.innerHTML = CF_TIER_TARGETS.map((target) => {
		const res = state.cfTierResults.get(target.id);
		if (!res) {
			return `
				<tr>
					<td><div class="site-cell">${renderSiteIcon(target.icon, getLang() === "en" ? target.nameEn || target.name : target.name, "is-sm")}<span class="site-name-text">${escapeHtml(getLang() === "en" ? target.nameEn || target.name : target.name)}</span><span class="site-cat-pill">${escapeHtml(target.tier)}</span></div></td>
					<td class="mono is-loading-pulse">${escapeHtml(t("loading"))}</td>
					<td>-</td>
					<td>-</td>
					<td>-</td>
				</tr>
			`;
		}
		if (!res.ok) {
			return `
				<tr>
					<td><div class="site-cell">${renderSiteIcon(target.icon, getLang() === "en" ? target.nameEn || target.name : target.name, "is-sm")}<span class="site-name-text">${escapeHtml(getLang() === "en" ? target.nameEn || target.name : target.name)}</span><span class="site-cat-pill">${escapeHtml(target.tier)}</span></div></td>
					<td class="ip-value is-error">${escapeHtml(t("timeout"))}</td>
					<td>-</td>
					<td>-</td>
					<td>-</td>
				</tr>
			`;
		}
		const ipText = fmtIpPrivacy(res.ip);
		const protoStr = [res.http, res.tls, res.kex && res.kex !== "-" ? res.kex : ""]
			.filter(Boolean)
			.join(" · ");
		return `
			<tr>
				<td>
					<div class="site-cell">
						${renderSiteIcon(target.icon, getLang() === "en" ? target.nameEn || target.name : target.name, "is-sm")}
						<span class="site-name-text">${escapeHtml(getLang() === "en" ? target.nameEn || target.name : target.name)}</span>
						<span class="site-cat-pill ${target.tier === "Enterprise" ? "ai" : ""}">${escapeHtml(target.tier)}</span>
					</div>
				</td>
				<td class="mono">${escapeHtml(ipText)}</td>
				<td><span class="colo-pill">${escapeHtml(formatColoName(res.colo, langKey))}</span></td>
				<td class="mono card-subtitle">${escapeHtml(protoStr || "-")}</td>
				<td class="mono">${typeof res.rtt === "number" ? `${res.rtt} ms` : "-"}</td>
			</tr>
		`;
	}).join("");
}

function renderCfHistory() {
	const box = document.getElementById("cf-history-list");
	if (!box) return;
	const langKey = getLang() === "en" ? "en" : "zh";
	const list = loadExitHistory("cf-node");
	if (!list.length) {
		box.innerHTML = `<div class="card-subtitle">${getLang() === "en" ? "No Cloudflare PoP history recorded yet" : "暂无 Cloudflare 节点历史，探测后自动记录"}</div>`;
		return;
	}
	box.innerHTML = list
		.map((item) => {
			const timeStr = new Date(item.ts || Date.now()).toLocaleString();
			return `
				<div class="history-item">
					<div>
						<span class="colo-pill">${escapeHtml(formatColoName(item.colo, langKey))}</span>
						<span class="mono" style="margin-left:8px">${escapeHtml(fmtIpPrivacy(item.ip))}</span>
					</div>
					<span class="card-subtitle mono">${escapeHtml(timeStr)}</span>
				</div>
			`;
		})
		.join("");
}

async function runCfSection() {
	const seq = ++state.cfRunSeq;
	renderCfOverview();
	renderCfTierRows();
	renderCfHistory();
	await runCfTierComparison(state.edgeProfile, (target, res) => {
		if (seq !== state.cfRunSeq) return;
		state.cfTierResults.set(target.id, res);
		if (target.id === "self" && res.ok && res.ip !== "-") {
			recordExitHistory("cf-node", { ip: res.ip, colo: res.colo });
		}
		renderCfOverview();
		renderCfTierRows();
		renderCfHistory();
	});
}

async function handleCfSpeedtestToggle() {
	const btn = document.getElementById("btn-cf-speedtest");
	const rttEl = document.getElementById("cf-sp-rtt");
	const jitEl = document.getElementById("cf-sp-jitter");
	const avgEl = document.getElementById("cf-sp-avg");
	const peakEl = document.getElementById("cf-sp-peak");
	const barEl = document.getElementById("cf-sp-bar");
	const statusEl = document.getElementById("cf-sp-status");

	if (state.cfSpeedRunning) {
		state.cfSpeedAbort?.abort();
		state.cfSpeedRunning = false;
		if (btn) btn.textContent = t("btnStartSpeedtest");
		if (statusEl) statusEl.textContent = getLang() === "en" ? "Speedtest stopped" : "已停止边缘测速";
		return;
	}

	state.cfSpeedRunning = true;
	state.cfSpeedAbort = new AbortController();
	if (btn) btn.textContent = t("btnStopSpeedtest");
	if (barEl) barEl.style.width = "4%";

	try {
		const res = await runCfEdgeSpeedtest({
			signal: state.cfSpeedAbort.signal,
			onProgress: (p) => {
				if (rttEl && p.latencyMs !== null) rttEl.textContent = `${p.latencyMs} ms`;
				if (jitEl && p.jitterMs !== null) jitEl.textContent = `±${p.jitterMs} ms`;
				if (avgEl && p.avgMbps !== null) avgEl.textContent = `${p.avgMbps} Mbps`;
				if (peakEl && p.peakMbps !== null) peakEl.textContent = `${p.peakMbps} Mbps`;
				if (barEl) barEl.style.width = `${p.progress}%`;
				if (statusEl) {
					statusEl.textContent =
						p.phase === "latency"
							? (getLang() === "en" ? "Measuring CF edge RTT & jitter..." : "正在测定 Cloudflare 边缘 RTT 与抖动...")
							: (getLang() === "en" ? `Downloading via CF Edge (${p.transferredMb} MB)...` : `正在直连 CF 边缘下载测速 (已完成 ${p.transferredMb} MB)...`);
				}
			},
		});
		if (statusEl) {
			statusEl.textContent =
				getLang() === "en"
					? `Completed · Avg ${res.avgMbps} Mbps · Peak ${res.peakMbps} Mbps (${res.transferredMb} MB)`
					: `测速完成 · 平均 ${res.avgMbps} Mbps · 峰值 ${res.peakMbps} Mbps (共传输 ${res.transferredMb} MB)`;
		}
	} catch (err) {
		if (err?.name !== "AbortError" && statusEl) {
			statusEl.textContent = getLang() === "en" ? `Speedtest failed: ${err?.message || "timeout"}` : `测速失败：${err?.message || "连接超时"}`;
		}
	} finally {
		state.cfSpeedRunning = false;
		if (btn) btn.textContent = t("btnStartSpeedtest");
	}
}

/* ==========================================================================
   十、VIEW 8：GCP 42 + OCI 34 云机房选区 (#/cloud)
   ========================================================================== */
function getFilteredCloudRegions() {
	let list =
		state.cloudProvider === "gcp"
			? GCP_REGIONS
			: state.cloudProvider === "oci"
				? OCI_REGIONS
				: ALL_CLOUD_REGIONS;

	if (state.cloudContinent !== "all") {
		list = list.filter((r) => r.continent === state.cloudContinent);
	}
	return list;
}

function startCloudTests(targetRegions) {
	if (state.cloudAbort) state.cloudAbort.abort();
	state.cloudAbort = new AbortController();
	const seq = ++state.cloudRunSeq;
	state.cloudRunning = true;

	for (const r of targetRegions) {
		state.cloudResults.delete(r.key);
	}
	renderCloudSection();

	runCloudRegionTests(targetRegions, {
		signal: state.cloudAbort.signal,
		onUpdate: (region, res) => {
			if (seq !== state.cloudRunSeq) return;
			state.cloudResults.set(region.key, res);
			renderCloudSection();
		},
		onDone: () => {
			if (seq !== state.cloudRunSeq) return;
			state.cloudRunning = false;
			renderCloudSection();
		},
	});
}

function renderCloudSection() {
	const regions = getFilteredCloudRegions();
	const isEn = getLang() === "en";

	const sorted = [...regions].sort((a, b) => {
		const ra = state.cloudResults.get(a.key);
		const rb = state.cloudResults.get(b.key);
		const aOk = ra?.ok && typeof ra.median === "number";
		const bOk = rb?.ok && typeof rb.median === "number";
		if (aOk && bOk) return ra.median - rb.median;
		if (aOk) return -1;
		if (bOk) return 1;
		const aDone = Boolean(ra);
		const bDone = Boolean(rb);
		if (!aDone && bDone) return -1;
		if (aDone && !bDone) return 1;
		return 0;
	});

	const doneCount = regions.filter((r) => state.cloudResults.has(r.key)).length;
	const okList = sorted.filter((r) => state.cloudResults.get(r.key)?.ok);

	const progEl = document.getElementById("cloud-progress-text");
	if (progEl) {
		progEl.textContent =
			doneCount < regions.length
				? `${t("loading")} ${doneCount}/${regions.length}`
				: `${okList.length}/${regions.length} ${t("reachableText")}`;
	}

	const top3Grid = document.getElementById("cloud-top3-grid");
	if (top3Grid) {
		const top3 = okList.slice(0, 3);
		if (!top3.length) {
			const allDone = doneCount >= regions.length;
			top3Grid.innerHTML = allDone
				? `<div class="cloud-top-card"><div class="cloud-top-name">${escapeHtml(isEn ? "No reachable region" : "暂无可达机房")}</div><div class="card-subtitle">${escapeHtml(isEn ? "All regions timed out; check your network and retest." : "全部机房超时，请检查网络后重测。")}</div></div>`
				: `<div class="cloud-top-card"><div class="cloud-top-name is-loading-pulse">${escapeHtml(t("loading"))}</div></div>`;
		} else {
			top3Grid.innerHTML = top3
				.map((r, idx) => {
					const res = state.cloudResults.get(r.key);
					const name = isEn ? r.nameEn : r.nameZh;
					return `
						<div class="cloud-top-card rank-${idx + 1}">
							<div class="cloud-top-head">
								<span class="rank-badge">TOP ${idx + 1}</span>
								<span class="site-cell">${renderSiteIcon(r.provider, r.provider, "is-sm")}<span class="cloud-provider-tag ${r.provider}">${r.provider.toUpperCase()}</span></span>
							</div>
							<div class="cloud-top-name">${renderRegionHtml(r.code, name)}</div>
							<div class="cloud-top-rtt">${res.median} ms</div>
							<div class="card-subtitle mono">${escapeHtml(r.id)} · Best ${res.min}ms / ±${res.jitter}ms</div>
						</div>
					`;
				})
				.join("");
		}
	}

	const maxMedian = Math.max(300, ...okList.map((r) => state.cloudResults.get(r.key)?.median || 0));
	const tbody = document.getElementById("cloud-regions-body");
	if (tbody) {
		tbody.innerHTML = sorted
			.map((r, idx) => {
				const res = state.cloudResults.get(r.key);
				const name = isEn ? r.nameEn : r.nameZh;
				let rttHtml = `<span class="latency-badge loading is-loading-pulse">${escapeHtml(t("loading"))}</span>`;
				let detailHtml = `<span class="card-subtitle">-</span>`;

				if (res) {
					if (!res.ok) {
						rttHtml = `<span class="latency-badge bad">${escapeHtml(t("timeout"))}</span>`;
					} else {
						const level = res.median < 120 ? "good" : res.median < 300 ? "warn" : "bad";
						const pct = Math.min(100, Math.max(8, Math.round((res.median / maxMedian) * 100)));
						rttHtml = `
							<div class="cloud-rtt-cell">
								<span class="latency-badge ${level}">${res.median} ms</span>
								<div class="cloud-rtt-bar"><div class="cloud-rtt-fill ${level}" style="width:${pct}%"></div></div>
							</div>
						`;
						detailHtml = `<span class="mono card-subtitle">${res.min} ms / ±${res.jitter} ms</span>`;
					}
				}

				return `
					<tr>
						<td class="mono">${idx + 1}</td>
						<td>
							<div class="site-cell">
								${renderSiteIcon(r.provider, r.provider, "is-sm")}
								<span class="cloud-provider-tag ${r.provider}">${r.provider.toUpperCase()}</span>
								<span class="site-name-text">${renderRegionHtml(r.code, name)}</span>
							</div>
						</td>
						<td class="mono cloud-id-copy" data-copy-region="${escapeHtml(r.id)}" title="${isEn ? "Click to copy Region ID" : "点击复制 Region ID"}">${escapeHtml(r.id)}</td>
						<td>${rttHtml}</td>
						<td>${detailHtml}</td>
					</tr>
				`;
			})
			.join("");
		tbody.querySelectorAll("[data-copy-region]").forEach((cell) => {
			cell.addEventListener("click", () => {
				const id = cell.dataset.copyRegion;
				if (id) copyToClipboard(id, "Region ID");
			});
		});
	}
}

/* ==========================================================================
   十一、VIEW 9：26 项官方服务状态大盘 (#/status)
   ========================================================================== */
function updateStatusNavBadge() {
	const badge = document.getElementById("nav-status-badge");
	if (!badge) return;
	const isEn = getLang() === "en";
	// 后端 ok = indicator==="none"，故障项 ok 为 false；按 indicator 计数（维护/未知不算故障角标）
	const issueList = state.officialStatuses.filter((s) =>
		["minor", "major", "critical"].includes(s.indicator),
	);
	const issues = issueList.length;
	if (issues > 0) {
		const names = issueList.map((s) => s.name).join(", ");
		badge.hidden = false;
		badge.textContent = String(issues);
		badge.title = isEn
			? `${issues} external official service incident(s): ${names}`
			: `当前有 ${issues} 项外部官方服务报告故障/降级：${names}`;
	} else {
		badge.hidden = true;
		badge.textContent = "";
		badge.removeAttribute("title");
	}
}

function renderStatusFilterBar() {
	const bar = document.getElementById("status-cat-bar");
	if (!bar) return;
	const isEn = getLang() === "en";
	const cats = [
		{ id: "all", zh: "全部服务", en: "All Services" },
		{ id: "ai", zh: "AI 模型", en: "AI" },
		{ id: "cloud", zh: "云服务", en: "Cloud" },
		{ id: "dev", zh: "开发平台", en: "Developer" },
		{ id: "community", zh: "社区与协作", en: "Community" },
	];
	bar.innerHTML = cats
		.map((c) => {
			const cnt =
				c.id === "all"
					? state.officialStatuses.length
					: state.officialStatuses.filter((s) => s.category === c.id).length;
			const act = state.statusCategory === c.id ? "is-active" : "";
			return `<button type="button" class="filter-chip ${act}" data-status-cat="${c.id}">${escapeHtml(isEn ? c.en : c.zh)}${cnt ? ` (${cnt})` : ""}</button>`;
		})
		.join("");

	bar.querySelectorAll("[data-status-cat]").forEach((btn) => {
		btn.addEventListener("click", () => {
			state.statusCategory = btn.dataset.statusCat;
			renderStatusFilterBar();
			renderOfficialStatusBoard();
		});
	});
}

function renderOfficialStatusBoard() {
	const board = document.getElementById("official-status-board");
	if (!board) return;
	const isEn = getLang() === "en";
	renderStatusFilterBar();

	if (!state.officialStatuses.length) {
		if (state.officialStatusState === "failed") {
			board.innerHTML = `<div class="ai-env-card" style="margin-top:14px"><div class="ai-env-value">${escapeHtml(isEn ? "Official status fetch failed" : "官方状态拉取失败")}${state.officialStatusError ? `：${escapeHtml(localizeErrorText(state.officialStatusError, isEn))}` : ""}。${escapeHtml(isEn ? "Please retry with the refresh button." : "请点上方刷新重试。")}</div></div>`;
		} else {
			board.innerHTML = `<div class="ai-env-card" style="margin-top:14px"><div class="ai-env-value is-loading-pulse">${escapeHtml(t("loading"))}</div></div>`;
		}
		return;
	}

	const items =
		state.statusCategory === "all"
			? state.officialStatuses
			: state.officialStatuses.filter((s) => s.category === state.statusCategory);

	const alerts = items.filter((s) => s.indicator === "critical" || s.indicator === "major" || s.indicator === "minor");
	const maints = items.filter((s) => s.indicator === "maintenance" || (!s.ok && s.indicator === "unknown"));
	const normals = items.filter((s) => s.indicator === "none");

	const renderCard = (s) => {
		let chipCls = "good";
		let cardCls = "";
		let chipText = isEn ? "Operational" : "运行正常";
		if (s.indicator === "minor") {
			chipCls = "warn";
			cardCls = "is-warn";
			chipText = isEn ? "Degraded" : "轻微异常";
		} else if (s.indicator === "major" || s.indicator === "critical") {
			chipCls = "danger";
			cardCls = "is-alert";
			chipText = isEn ? "Outage" : "服务故障";
		} else if (s.indicator === "maintenance") {
			chipCls = "warn";
			cardCls = "is-warn";
			chipText = isEn ? "Maintenance" : "计划维护";
		} else if (s.indicator === "unknown" || !s.ok) {
			chipCls = "neutral";
			chipText = t("timeout");
		}

		const expanded = state.expandedStatusIds.has(s.id);
		const incList = [...(s.incidents || []), ...(s.maintenances || [])];
		const detailHtml = expanded
			? `<div class="status-incidents-box">
					${
						incList.length
							? incList
									.map(
										(inc) => `
										<div style="margin-bottom:6px">
											<strong>${escapeHtml(inc.name)}</strong> (${escapeHtml(inc.status)})<br/>
											<span>${escapeHtml(inc.latestUpdate || "")}</span>
										</div>
									`,
									)
									.join("")
							: `<div>${escapeHtml(isEn ? "No active incidents reported." : "当前暂无活跃故障或维护事件。")}</div>`
					}
					<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" class="inline-jump-link" style="display:inline-block;margin-top:4px">${isEn ? "Open official status page →" : "前往官方状态页 →"}</a>
				</div>`
			: "";

		return `
			<button type="button" class="status-card-btn ${cardCls}" data-status-toggle="${escapeHtml(s.id)}">
				<div class="status-card-top">
					<div class="status-card-brand">
						${renderSiteIcon(s.icon, s.name)}
						<div>
							<div class="status-service-name">${escapeHtml(s.name)}</div>
							<div class="status-service-desc">${escapeHtml(s.description)}</div>
						</div>
					</div>
					<span class="status-chip ${chipCls}">${escapeHtml(chipText)}</span>
				</div>
				${detailHtml}
			</button>
		`;
	};

	let html = "";
	if (alerts.length) {
		html += `
			<div class="status-board-section">
				<h3 class="status-board-title">⚠ ${isEn ? `Active Incidents (${alerts.length})` : `当前异常 / 故障 (${alerts.length} 项)`}</h3>
				<div class="status-board-grid">${alerts.map(renderCard).join("")}</div>
			</div>
		`;
	}
	if (maints.length) {
		html += `
			<div class="status-board-section">
				<h3 class="status-board-title">🛠 ${isEn ? `Maintenance / Unreachable (${maints.length})` : `计划维护 / 超时 (${maints.length} 项)`}</h3>
				<div class="status-board-grid">${maints.map(renderCard).join("")}</div>
			</div>
		`;
	}
	if (normals.length) {
		html += `
			<div class="status-board-section">
				<h3 class="status-board-title">✓ ${isEn ? `Operational (${normals.length})` : `运行正常 (${normals.length} 项)`}</h3>
				<div class="status-board-grid">${normals.map(renderCard).join("")}</div>
			</div>
		`;
	}

	board.innerHTML = html;
	board.querySelectorAll("[data-status-toggle]").forEach((btn) => {
		btn.addEventListener("click", (e) => {
			if (e.target.closest("a")) return;
			const id = btn.dataset.statusToggle;
			if (state.expandedStatusIds.has(id)) state.expandedStatusIds.delete(id);
			else state.expandedStatusIds.add(id);
			renderOfficialStatusBoard();
		});
	});
}

async function runStatusSection(fresh = false) {
	const seq = ++state.statusRunSeq;
	state.officialStatusState = "loading";
	state.officialStatusError = "";
	if (fresh) {
		state.officialStatuses = [];
		renderOfficialStatusBoard();
	}
	const pack = await fetchOfficialStatuses(fresh);
	if (seq !== state.statusRunSeq) return;
	if (pack.ok === false || !(pack.items || []).length) {
		state.officialStatusState = "failed";
		state.officialStatusError = pack.error || "";
		if (fresh) state.officialStatuses = [];
	} else {
		state.officialStatusState = "done";
		state.officialStatuses = pack.items || [];
	}
	updateStatusNavBadge();
	renderOfficialStatusBoard();
	if (state.aiStarted) renderAiDedicatedSummary();
}

/* ==========================================================================
   十二、VIEW 10：Whois / RDAP 查询 (#/whois)
   ========================================================================== */
function renderWhoisResult(rdap) {
	const box = document.getElementById("whois-result");
	if (!box || !rdap) return;
	const isEn = getLang() === "en";
	box.hidden = false;
	if (rdap.error) {
		box.className = "lookup-result is-error";
		box.textContent = localizeErrorText(rdap.error, isEn);
		return;
	}
	box.className = "lookup-result";
	box.innerHTML = `
		<div class="lookup-result-head">
			<span class="lookup-ip-big">${escapeHtml(rdap.name || rdap.query)}</span>
			<div class="hero-badges">
				<span class="summary-tag tone-blue">${escapeHtml((rdap.kind || "").toUpperCase())}</span>
				${rdap.country ? `<span class="region-inline">${renderCountryFlagSvg(rdap.country)}<span class="region-code-text">${escapeHtml(rdap.country)}</span></span>` : ""}
				${rdap.handle ? `<span class="site-cat-pill mono">${escapeHtml(rdap.handle)}</span>` : ""}
			</div>
		</div>
		<div class="lookup-grid">
			<div class="lookup-kv"><span class="lookup-k">${isEn ? "Query" : "查询对象"}</span><span class="lookup-v mono">${escapeHtml(rdap.query)}</span></div>
			<div class="lookup-kv"><span class="lookup-k">${isEn ? "Registrar / WHOIS server" : "注册商 / WHOIS Server"}</span><span class="lookup-v">${escapeHtml(rdap.registrar || "-")}</span></div>
			<div class="lookup-kv"><span class="lookup-k">${isEn ? "Organization / CIDR" : "所属组织 / 网段 CIDR"}</span><span class="lookup-v mono">${escapeHtml(rdap.cidr || rdap.orgName || "-")}</span></div>
			<div class="lookup-kv"><span class="lookup-k">${isEn ? "Abuse email" : "Abuse 举报邮箱"}</span><span class="lookup-v mono">${escapeHtml(rdap.abuseEmail || "-")}</span></div>
			<div class="lookup-kv"><span class="lookup-k">${isEn ? "Registered" : "注册日期"}</span><span class="lookup-v mono">${escapeHtml(rdap.events?.registered || "-")}</span></div>
			<div class="lookup-kv"><span class="lookup-k">${isEn ? "Expires / updated" : "到期 / 更新日期"}</span><span class="lookup-v mono">${escapeHtml([rdap.events?.expires || "-", rdap.events?.changed || "-"].join(" / "))}</span></div>
		</div>
		${
			rdap.status?.length
				? `<div class="intel-subsection"><div class="ext-links-row">${rdap.status.map((s) => `<span class="site-cat-pill mono">${escapeHtml(s)}</span>`).join("")}</div></div>`
				: ""
		}
	`;
}

async function runWhoisLookup(rawTarget) {
	const isEn = getLang() === "en";
	const seq = ++state.whoisRunSeq;
	const target = String(rawTarget || "").trim();
	const box = document.getElementById("whois-result");
	const btn = document.getElementById("btn-whois-submit");
	if (!target || !box) return;

	box.hidden = false;
	box.className = "lookup-result";
	box.innerHTML = `<div class="is-loading-pulse">${escapeHtml(t("loading"))} (${escapeHtml(target)})</div>`;
	if (btn) btn.disabled = true;

	try {
		const res = await fetchWithTimeout(`/api/rdap?target=${encodeURIComponent(target)}`, { cache: "no-store" }, 8500);
		const rdap = await res.json();
		if (seq !== state.whoisRunSeq) return;
		if (!res.ok || !rdap?.ok) throw new Error(rdap?.error || t("error"));

		state.whoisLast = rdap;
		renderWhoisResult(rdap);
	} catch (err) {
		if (seq !== state.whoisRunSeq) return;
		state.whoisLast = { error: err?.message || t("error") };
		renderWhoisResult(state.whoisLast);
	} finally {
		if (btn && seq === state.whoisRunSeq) btn.disabled = false;
	}
}

/* ==========================================================================
   十三、VIEW 11 & 12：多源探针 & CDN (#/cdn)、工具 & CLI & PNG (#/tools)
   ========================================================================== */
function getSourceTagClass(src) {
	if (src.isDomestic) return "is-cn";
	if (src.stack === "v6") return "is-v6";
	if (src.stack === "v4") return "is-v4";
	return "";
}

function buildStaticSkeletons() {
	renderSplitFilterBar();
	renderSplitMatrixRows();
	renderHomeQuickGrid();
	rebuildProbeGroupsDom();

	const domList = document.getElementById("ip-list-domestic");
	const overList = document.getElementById("ip-list-overseas");
	if (domList) domList.innerHTML = "";
	if (overList) overList.innerHTML = "";

	for (const src of IP_SOURCES) {
		const row = document.createElement("div");
		row.className = "ip-row";
		row.id = `ip-row-${src.id}`;
		const tagText = getLang() === "en" ? src.tagEn || src.tag : src.tag;
		const srcName = getLang() === "en" ? src.nameEn || src.name : src.name;

		row.innerHTML = `
			<div class="ip-source">
				<div class="ip-source-name">${escapeHtml(srcName)}</div>
				<span class="ip-source-tag ${getSourceTagClass(src)}">${escapeHtml(tagText)}</span>
			</div>
			<div class="ip-address-col">
				<div class="ip-value-line">
					<span class="ip-value is-muted" data-role="ip">${t("notDetected")}</span>
					<span class="ip-type-badge" data-role="iptype" hidden></span>
				</div>
				<div class="ip-extra" data-role="extra"></div>
			</div>
			<div class="ip-geo-col">
				<div class="ip-geo" data-role="geo">-</div>
				<div class="ip-rtt" data-role="rtt"></div>
			</div>
		`;

		row.querySelector('[data-role="ip"]')?.addEventListener("click", () => {
			const data = state.ipRows.get(src.id);
			if (data?.ok && data.ip) copyToClipboard(data.ip, src.name);
		});

		if (src.isDomestic) domList?.appendChild(row);
		else overList?.appendChild(row);
	}

	const cdnGrid = document.getElementById("cdn-grid");
	if (cdnGrid) {
		cdnGrid.innerHTML = "";
		for (const provider of CDN_PROVIDERS) {
			const card = document.createElement("div");
			card.className = "cdn-card";
			card.id = `cdn-card-${provider.id}`;
			card.innerHTML = `
				<div class="cdn-logo-box">
					<img class="cdn-logo" src="${provider.logo}" alt="${escapeHtml(provider.name)}" loading="lazy" />
				</div>
				<div class="cdn-name">${escapeHtml(provider.name)}</div>
				<div class="cdn-node is-loading is-loading-pulse" data-role="node">${t("loading")}</div>
				<div class="cdn-rtt" data-role="rtt"></div>
			`;
			cdnGrid.appendChild(card);
		}
	}

	const origin = window.location.origin;

	const setCmd = (id, text) => {
		const el = document.getElementById(id);
		if (el) el.textContent = text;
	};
	setCmd("cli-cmd-main", `curl ${origin}`);
	setCmd("cli-cmd-ip", `curl -4s ${origin}/ip && echo && curl -6s ${origin}/ip`);
	setCmd("cli-cmd-json", `curl -s ${origin}/json`);
	setCmd("cli-cmd-head", `curl -sI ${origin}`);
	setCmd(
		"cli-cmd-timing",
		`curl -o /dev/null -s -w "DNS:%{time_namelookup}s TCP:%{time_connect}s TLS:%{time_appconnect}s TTFB:%{time_starttransfer}s Total:%{time_total}s\\n" ${origin}/json`,
	);
}

function updateIpRowDom(src, data) {
	const row = document.getElementById(`ip-row-${src.id}`);
	if (!row) return;
	const ipEl = row.querySelector('[data-role="ip"]');
	const typeEl = row.querySelector('[data-role="iptype"]');
	const extraEl = row.querySelector('[data-role="extra"]');
	const geoEl = row.querySelector('[data-role="geo"]');
	const rttEl = row.querySelector('[data-role="rtt"]');

	const shouldHideGeo =
		state.privacy.hideAllGeo || (state.privacy.hideDomesticGeo && src.isDomestic);
	// 国内行取最富归属地：cf-cn 自身只有「中国 (CN)」占位，
	// 同 IP 的 ipip/tencent 探针结果（中国 广西 柳州 电信）要补进来
	const rowLocation = src.isDomestic
		? richestGeo(data.location, domesticProbeGeoForIp(data.ip))
		: data.location;
	const { displayIp, displayLocation } = formatWithPrivacy(
		{ ip: data.ip, location: rowLocation, isDomestic: src.isDomestic },
		state.privacy,
	);

	if (ipEl) {
		ipEl.classList.remove("is-loading-pulse", "is-muted", "is-error");
		if (!data.ok) {
			ipEl.classList.add(data.isUnsupported ? "is-muted" : "is-error");
			ipEl.textContent = data.isUnsupported ? t("notSupported") : t("error");
		} else {
			ipEl.textContent = displayIp || "-";
		}
	}

	if (typeEl) {
		const typeMeta = getIpTypeMeta(data.ipType);
		if (typeMeta) {
			typeEl.hidden = false;
			typeEl.className = `ip-type-badge ${typeMeta.cls}`;
			typeEl.textContent = typeMeta.label;
		} else {
			typeEl.hidden = true;
		}
	}

	const rowIsEn = getLang() === "en";
	const nameEl = row.querySelector(".ip-source-name");
	if (nameEl) nameEl.textContent = rowIsEn ? src.nameEn || src.name : src.name;
	// 标签版本按实际结果 IP 对齐（国内探针可能返回 IPv6，不能标 CN IPv4）
	const tagEl = row.querySelector(".ip-source-tag");
	if (tagEl) {
		const baseTag = rowIsEn ? src.tagEn || src.tag : src.tag;
		const actualVer = data.ip?.includes(":") ? "IPv6" : /^\d{1,3}(\.\d{1,3}){3}$/.test(data.ip || "") ? "IPv4" : "";
		tagEl.textContent = actualVer && /IPv[46]/.test(baseTag) ? baseTag.replace(/IPv[46]/, actualVer) : baseTag;
		if (src.isDomestic && actualVer) tagEl.className = `ip-source-tag ${actualVer === "IPv6" ? "is-v6" : "is-cn"}`;
	}
	if (extraEl) extraEl.textContent = data.extra || "";
	if (geoEl) {
		const localizedLoc = shouldHideGeo ? displayLocation : localizeGeoText(displayLocation, data.countryCode, rowIsEn);
		geoEl.innerHTML = data.ok ? renderRegionHtml(data.countryCode, localizedLoc, shouldHideGeo) : "-";
	}
	if (rttEl) rttEl.textContent = typeof data.rtt === "number" ? `${data.rtt} ms` : "";
}

// 国内探针晚到（ipip 补出省市）时重绘全部国内行，
// 让先到的 cf-cn 行从「China」占位换成完整归属地
function refreshDomesticIpRows() {
	for (const src of IP_SOURCES) {
		if (!src.isDomestic) continue;
		const data = state.ipRows.get(src.id);
		if (data) updateIpRowDom(src, data);
	}
}

function updateCdnCardDom(provider, res) {
	const card = document.getElementById(`cdn-card-${provider.id}`);
	if (!card) return;
	const nodeEl = card.querySelector('[data-role="node"]');
	const rttEl = card.querySelector('[data-role="rtt"]');
	if (nodeEl) {
		nodeEl.classList.remove("is-loading", "is-loading-pulse", "is-error");
		if (!res.ok) nodeEl.classList.add("is-error");
		nodeEl.textContent = res.ok ? res.node || "-" : t("timeout");
		nodeEl.title = displayMessage(res.node || "-");
	}
	if (rttEl) rttEl.textContent = typeof res.rtt === "number" ? `${res.rtt} ms` : "";
}

function buildDiagnosticMarkdown() {
	const p = state.edgeProfile;
	const s = state.summary;
	const fmtGeo = (geo, isDom, code = "") => {
		const clean = dedupLocationText(localizeGeoText(geo, code, getLang() === "en"));
		if (!clean) return "-";
		return state.privacy.hideAllGeo || (state.privacy.hideDomesticGeo && isDom)
			? maskLocation(clean, isDom)
			: clean;
	};

	const typeMeta = getIpTypeMeta(s.overseasIpType);
	const isEn = getLang() === "en";
	const colon = isEn ? ": " : "：";
	const lines = [
		`### ${t("reportMdTitle")}`,
		`- **${t("reportMdTime")}**${colon}${new Date().toLocaleString(isEn ? "en-US" : "zh-CN")}`,
		`- **${t("reportMdRouting")}**${colon}${getRoutingLabel(s.routingMode)}`,
		`- **${t("reportMdEdge")}**${colon}\`${fmtIpPrivacy(p?.ip)}\` (${fmtGeo(p?.location, false, p?.countryCode)} / ${p?.asn || "-"} / CF ${p?.colo || "-"}${typeMeta ? ` / ${typeMeta.label}` : ""})`,
		...(s.domesticIp ? [`- **${t("reportMdDomesticDirect")} ${s.domesticIp.includes(":") ? "IPv6" : "IPv4"}**${colon}\`${fmtIpPrivacy(s.domesticIp)}\` (${fmtGeo(s.domesticGeo, true, s.domesticCode)})`] : []),
		`- **${t("reportMdOverseasV4")}**${colon}\`${fmtIpPrivacy(s.overseasV4)}\` (${fmtGeo(s.overseasV4Geo, false, s.overseasV4Code)})`,
		`- **${t("reportMdPublicV6")}**${colon}\`${fmtIpPrivacy(s.overseasV6 || s.domesticV6)}\``,
	];

	if (state.probeResults.size) {
		lines.push("", `#### ${t("reportMdProbeAvg")}`);
		for (const group of getAllProbeGroups()) {
			const okList = group.items
				.map((i) => state.probeResults.get(i.id))
				.filter((r) => r?.ok && typeof r.latency === "number");
			const avg = okList.length
				? `${Math.round(okList.reduce((acc, r) => acc + r.latency, 0) / okList.length)} ms`
				: t("timeout");
			const gTitle = group.titleKey ? t(group.titleKey) : group.title;
			lines.push(`- **${gTitle}**${colon}${okList.length}/${group.items.length} ${t("reachableText")}${isEn ? ", " : "，"}${avg}`);
		}
	}

	if (state.dnsItems.length) {
		lines.push("", `#### ${t("reportMdDnsEgress")}`);
		for (const d of state.dnsItems) {
			lines.push(
				`- **${getLang() === "en" && d.provider === "阿里云 DNS" ? "AliDNS" : d.provider}** (${d.isDomestic ? t("dnsTagDom") : t("dnsTagOver")}): \`${fmtIpPrivacy(d.ip)}\` · ${fmtGeo(d.location, d.isDomestic, d.countryCode)}`,
			);
		}
	}

	return lines.join("\n");
}

function renderDiagnosticReport() {
	const previewEl = document.getElementById("report-preview");
	if (previewEl) previewEl.textContent = buildDiagnosticMarkdown();
}

const cardZoomState = {
	scale: 1,
	x: 0,
	y: 0,
	dragging: false,
	startX: 0,
	startY: 0,
	origX: 0,
	origY: 0,
};

let copyBtnResetTimer = 0;

function applyCardZoomTransform() {
	const stage = document.getElementById("modal-preview-stage");
	const img = document.getElementById("modal-card-img");
	const pctBtn = document.getElementById("btn-zoom-reset");
	const fitBtn = document.getElementById("btn-zoom-actual");
	if (!img) return;
	if (cardZoomState.scale <= 1.01) {
		cardZoomState.x = 0;
		cardZoomState.y = 0;
	} else {
		const maxPan = Math.round(320 * cardZoomState.scale);
		cardZoomState.x = Math.max(-maxPan, Math.min(maxPan, cardZoomState.x));
		cardZoomState.y = Math.max(-maxPan, Math.min(maxPan, cardZoomState.y));
	}
	img.style.transform = `translate(${cardZoomState.x}px, ${cardZoomState.y}px) scale(${cardZoomState.scale})`;
	stage?.classList.toggle("is-zoomed", cardZoomState.scale > 1.01);
	if (pctBtn) pctBtn.textContent = `${Math.round(cardZoomState.scale * 100)}%`;
	if (fitBtn) fitBtn.textContent = cardZoomState.scale > 1.25 ? t("btnZoomResetFit") : t("btnZoomClear");
}

function setCardZoom(nextScale, resetPan = false) {
	cardZoomState.scale = Math.round(Math.min(2.5, Math.max(0.5, nextScale)) * 100) / 100;
	if (resetPan || cardZoomState.scale <= 1.01) {
		cardZoomState.x = 0;
		cardZoomState.y = 0;
	}
	applyCardZoomTransform();
}

function getCardMaskEnabled() {
	return Boolean(document.getElementById("card-mask-ip-toggle")?.checked ?? true);
}

function cardModalKind() {
	const context = state.cardModalContext;
	if (context?.addressSnapshot) return "address";
	if (context?.blockCaptureData) return "block";
	if (context?.mtrCapture) return "mtr";
	return "quality";
}

function cardModalReadyTitle(kind = cardModalKind()) {
	if (kind === "address") return t("raSnapshotReadyTitle");
	if (kind === "block") return t("blockCaptureReadyTitle");
	if (kind === "mtr") return t("blockMtrImageReadyTitle");
	return t("modalCardReadyTitle");
}

function cardModalCopiedTitle(kind = cardModalKind()) {
	if (kind === "address") return t("raSnapshotCopiedTitle");
	if (kind === "block") return t("blockCaptureCopiedTitle");
	if (kind === "mtr") return t("blockMtrImageCopiedTitle");
	return t("modalCardCopiedTitle");
}

function cardModalCopiedToast(kind = cardModalKind()) {
	if (kind === "block") return t("blockCaptureCopiedToast");
	if (kind === "mtr") return t("blockMtrImageCopiedToast");
	return t("cardCopiedToast");
}

async function buildCurrentCardDataUrl() {
	const context = state.cardModalContext;
	const maskIp = getCardMaskEnabled();
	if (context?.addressSnapshot) {
		const { renderRealAddressSnapshot } = await loadAddressSnapshot();
		return renderRealAddressSnapshot({
			data: context.addressSnapshot.data || state.realAddressData,
			history: context.addressSnapshot.history || state.realAddressHistory,
			maskIp: maskIp,
		});
	}
	const { renderBlockCaptureDataUrl, renderDiagnosticCardDataUrl, renderMtrCaptureDataUrl } = await loadCardExport();
	if (context?.blockCaptureData) {
		return renderBlockCaptureDataUrl({ data: context.blockCaptureData, maskIp });
	}
	if (context?.mtrCapture) {
		return renderMtrCaptureDataUrl({ ...context.mtrCapture, maskIp });
	}
	if (context?.intelData) {
		return renderDiagnosticCardDataUrl({
			state,
			maskIp,
			intelData: context.intelData,
			blockCheck: context.blockCheck || null,
		});
	}
	return renderDiagnosticCardDataUrl({
		state,
		maskIp,
	});
}

async function copyCurrentCardImage(isAuto = false, seq = state.cardModalSeq) {
	const mySeq = seq;
	const kind = cardModalKind();
	const readyTitle = cardModalReadyTitle(kind);
	const copiedTitle = cardModalCopiedTitle(kind);
	const copiedToast = cardModalCopiedToast(kind);
	const dataUrl = state.lastCardDataUrl || (await buildCurrentCardDataUrl());
	if (mySeq !== state.cardModalSeq) return;
	state.lastCardDataUrl = dataUrl;
	const titleEl = document.getElementById("modal-card-title");
	const copyTextEl = document.getElementById("btn-modal-copy-text");
	const { copyDataUrlImageToClipboard } = await loadCardExport();
	const res = await copyDataUrlImageToClipboard(dataUrl);

	// 弹窗已关闭/已被另一张卡片替换：不要再弹旧提示或改新标题
	if (mySeq !== state.cardModalSeq) return;

	if (res.ok) {
		if (titleEl) titleEl.textContent = copiedTitle;
		if (!isAuto && copyTextEl) {
			copyTextEl.textContent = t("btnCopiedCardImg");
			clearTimeout(copyBtnResetTimer);
			copyBtnResetTimer = setTimeout(() => {
				if (copyTextEl) copyTextEl.textContent = t("btnCopyCardImg");
			}, 1800);
		}
		showToast(copiedToast);
	} else {
		if (titleEl) titleEl.textContent = readyTitle;
		if (!isAuto) showToast(t("cardCopyFallbackToast"));
	}
}

async function openBlockcheckCard() {
	const bc = getLastBlockcheck();
	if (!bc || !bc.ok) return;
	if (bc.mode === "mtr") return;
	openCardModalAndGenerate({ blockCaptureData: bc });
}

async function openCardModalAndGenerate(context = null) {
	const seq = ++state.cardModalSeq;
	state.cardModalContext = context;
	state.lastCardDataUrl = "";
	const modal = document.getElementById("card-modal");
	const img = document.getElementById("modal-card-img");
	const titleEl = document.getElementById("modal-card-title");
	const copyTextEl = document.getElementById("btn-modal-copy-text");
	if (!modal || !img) return;
	modal.classList.add("is-open");
	if (titleEl) titleEl.textContent = t("loading");
	const dataUrl = await buildCurrentCardDataUrl();
	if (seq !== state.cardModalSeq) return;
	state.lastCardDataUrl = dataUrl;
	img.src = dataUrl;
	if (titleEl) titleEl.textContent = cardModalReadyTitle();
	if (copyTextEl) copyTextEl.textContent = t("btnCopyCardImg");
	setCardZoom(1, true);
	modal.classList.add("is-open");
	void copyCurrentCardImage(true, seq);
}

function closeCardModal() {
	document.getElementById("card-modal")?.classList.remove("is-open");
	state.cardModalContext = null;
	state.cardModalSeq += 1;
}

async function downloadCurrentCard() {
	const dataUrl = state.lastCardDataUrl || (await buildCurrentCardDataUrl());
	state.lastCardDataUrl = dataUrl;
	const now = new Date();
	const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}-${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}`;
	const kind = cardModalKind();
	const context = state.cardModalContext || {};
	const rawTarget =
		kind === "address"
			? context.addressSnapshot?.data?.target || "address"
			: kind === "block"
				? context.blockCaptureData?.target || context.blockCaptureData?.resolved || "ip"
			: kind === "mtr"
				? context.mtrCapture?.target || "ip"
				: "";
	const safeTarget = String(rawTarget).replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 40);
	const prefix =
		kind === "address"
			? `real-address-${safeTarget || "page"}`
			: kind === "block"
				? `ip-blockcheck-${safeTarget || "result"}`
			: kind === "mtr"
				? `mtr-${safeTarget || "node"}`
				: "ip-quality-card";
	const { downloadDataUrl } = await loadCardExport();
	downloadDataUrl(dataUrl, `${prefix}-${stamp}.png`);
	const toastKey =
		kind === "block"
			? "blockCaptureExported"
			: kind === "mtr"
				? "blockMtrImageExported"
				: "cardExported";
	showToast(t(toastKey));
}

/* ==========================================================================
   十四、全量核心调度与按页刷新
   ========================================================================== */
let domesticProbeStarted = false;
function ensureDomesticProbed() {
	if (domesticProbeStarted) return;
	// 已有国内出口且归属地够细（省+市以上）才算探完；只有 IP 或
	// 「中国 (CN)」占位时仍要跑探针补归属地，分流表中国行靠它
	if (state.summary.domesticIp && geoRichness(domesticProbeGeoForIp(state.summary.domesticIp)) >= 3) return;
	domesticProbeStarted = true;
	state.domesticProbeState = "running";
	runAllIpChecks(null, (source, data) => {
		state.ipRows.set(source.id, data);
		updateIpRowDom(source, data);
		refreshDomesticIpRows();
		// 探针行先到先重绘分流表，不等 summary 合并
		renderSplitMatrixRows();
	}, (summary) => {
		// 只合并国内字段，不覆盖海外汇总；v4 优先由 computeSummary 保证，
		// 后到的 v4 结果要能覆盖先到的 v6 占位；同一 IP 后到的更细
		// 归属地也要覆盖先到的占位（cf-cn 先到只有「中国 (CN)」，
		// ipip 后到才是「中国 广西 柳州 电信」，同为 v6 时旧逻辑不更新）
		const prevIp = state.summary.domesticIp;
		const nextIp = summary.domesticIp || "";
		if (nextIp && (!prevIp || nextIp === prevIp || (prevIp.includes(":") && !nextIp.includes(":")))) {
			state.summary.domesticIp = nextIp;
			state.summary.domesticGeo = richestGeo(state.summary.domesticGeo, summary.domesticGeo);
			state.summary.domesticCode = summary.domesticCode || state.summary.domesticCode;
		}
		state.summary.domesticV6 = summary.domesticV6 || state.summary.domesticV6;
		state.summary.domesticV6Geo = richestGeo(state.summary.domesticV6Geo, summary.domesticV6Geo);
		state.summary.domesticV6Code = summary.domesticV6Code || state.summary.domesticV6Code;
		if (state.summary.domesticIp) state.domesticProbeState = "done";
		// 分流判定只比同族 v4；国内探针出口归属地在海外（全局代理）时，
		// 即使与海外 v4 不同 IP 也是全局，不是分流
		if (state.summary.domesticIp && !state.summary.domesticIp.includes(":") && state.summary.overseasV4) {
			const domesticIsCn =
				state.summary.domesticCode === "CN" ||
				/中国|北京|上海|广东|浙江|江苏|四川|湖北|福建|山东|联通|电信|移动/.test(state.summary.domesticGeo || "");
			const domesticKnownOverseas = Boolean(state.summary.domesticCode) && state.summary.domesticCode !== "CN";
			state.summary.routingMode = domesticKnownOverseas
				? "global"
				: state.summary.domesticIp !== state.summary.overseasV4
					? "split"
					: domesticIsCn
						? "direct"
						: "global";
		}
		renderSummaryCards();
		// 国内探针晚于分流 geo 到达时，中国行换成探针归属地
		renderSplitMatrixRows();
		if (state.aiStarted) {
			renderAiDedicatedSummary();
			renderAiConsistency();
		}
	}, { sourceIds: ["ipip", "tencent", "cf-cn"], skipEdge: true }).then(() => {
		if (state.summary.domesticIp) {
			state.domesticProbeState = "done";
		} else {
			// 全失败落终态文案，不无限「检测中」；允许下次进页重试
			state.domesticProbeState = "failed";
			domesticProbeStarted = false;
		}
		renderSummaryCards();
		renderSplitMatrixRows();
		if (state.aiStarted) {
			renderAiDedicatedSummary();
			renderAiConsistency();
		}
	}).catch(() => {
		if (!state.summary.domesticIp) {
			state.domesticProbeState = "failed";
			domesticProbeStarted = false;
		}
		if (state.aiStarted) renderAiDedicatedSummary();
	});
}

// 多源探针未跑时，用分流表国内对照站 vs 海外站的同族 IP 判定徽标
function updateRoutingModeFromSplit(final = false) {
	if (["split", "direct", "global"].includes(state.summary.routingMode) && state.summary.domesticIp) return;
	const domestic = SPLIT_SITES.filter((site) => site.category === "domestic")
		.map((site) => state.splitResults.get(site.id)).filter((r) => r?.ok && r.ip);
	const overseas = SPLIT_SITES.filter((site) => site.category !== "domestic")
		.map((site) => state.splitResults.get(site.id)).filter((r) => r?.ok && r.ip);
	let samePair = null;
	let globalPair = null;
	for (const dom of domestic) {
		for (const over of overseas) {
			if (dom.ip.includes(":") !== over.ip.includes(":")) continue;
			if (dom.ip !== over.ip) {
				// 国内对照站出口归属地也在海外（全局代理多出口）时，
				// 与海外站 IP 不同不算分流；归属地未知的先按分流，
				// 徽标文案由 getRoutingLabel 的国内证据决定写不写国内直连
				const domCountry = state.splitGeoMap[dom.ip]?.countryCode || dom.loc;
				if (domCountry && domCountry !== "CN") {
					globalPair = globalPair || dom;
					continue;
				}
				state.summary.routingMode = "split";
				return;
			}
			samePair = samePair || dom;
		}
	}
	if (globalPair && !samePair) {
		state.summary.routingMode = "global";
		return;
	}
	if (samePair) {
		const country = state.splitGeoMap[samePair.ip]?.countryCode || samePair.loc;
		state.summary.routingMode = country === "CN" ? "direct" : "global";
		return;
	}
	// 国内对照站全超时/失败、没有国内出口实测时，不直接报未知：
	// 本站边缘出口或海外出口归属地已确认在海外、且无任何国内直连证据，
	// 只说明海外代理已确认、国内直连没检出，不下全局结论
	// （规则模式下国内站也可能只是超时），显示「海外代理 · 国内直连未检出」。
	// 有国内证据（探针归属地 CN）则仍是分流；出口在国内或归属地不明
	// 时证据真不足，才落未知。
	if (final && state.summary.routingMode === "detecting") {
		const hasDomesticEvidence =
			state.summary.domesticCode === "CN" ||
			state.summary.domesticV6Code === "CN" ||
			domestic.some((r) => (state.splitGeoMap[r.ip]?.countryCode || r.loc) === "CN");
		const edge = state.edgeProfile && !state.edgeProfile.failed && !state.edgeProfile.isLocalPreviewFallback
			? state.edgeProfile
			: null;
		const overseasCodes = [
			edge?.countryCode,
			state.summary.overseasV4Code,
			state.summary.overseasV6Code,
			...overseas.map((r) => state.splitGeoMap[r.ip]?.countryCode || r.loc),
		].filter(Boolean);
		const hasOverseasEvidence = overseasCodes.some((code) => code !== "CN");
		const domesticSitesFailed =
			domestic.length === 0 &&
			SPLIT_SITES.filter((site) => site.category === "domestic")
				.every((site) => state.splitResults.has(site.id));
		if (hasDomesticEvidence && hasOverseasEvidence) {
			state.summary.routingMode = "split";
		} else if (domesticSitesFailed && hasOverseasEvidence && !hasDomesticEvidence) {
			state.summary.routingMode = "overseas";
		} else {
			state.summary.routingMode = "unknown";
		}
	}
}

async function runSplitChecks(fromCore = false) {
	if (state.splitAbort) state.splitAbort.abort();
	const controller = new AbortController();
	state.splitAbort = controller;
	state.splitStatus = "running";
	if (!fromCore) state.coreProbesStartedAt = Date.now();
	state.splitResults.clear();
	renderSplitMatrixRows();
	renderSummaryCards();

	try {
	await runSplitMatrixChecks({
		signal: controller.signal,
		onRowUpdate: (site, data) => {
			if (site?.id && data) state.splitResults.set(site.id, data);
			// 首页首屏国内探针按需不跑，但分流表中国行已检出国内出口，
			// 归属地必须用国内探针（国外库只给 Beijing 默认定位）：
			// 检出国内行就触发探针，晚到后 renderSplitMatrixRows 重绘中国行
			if (site?.category === "domestic" && data?.ok && data.ip) ensureDomesticProbed();
			updateRoutingModeFromSplit();
			renderSplitMatrixRows();
			renderSummaryCards();
			renderUniqueExitPills();
			if (state.aiStarted) {
				renderAiDedicatedSummary();
				renderAiConsistency();
			}
		},
		onBatchGeoReady: async (geoMap, rowResults) => {
			if (rowResults && typeof rowResults.forEach === "function") {
				rowResults.forEach((data, siteId) => state.splitResults.set(siteId, data));
			}
			// 分流 geo 按当前语言逆地理+去混排后再入表（英文全英文、中文全中文）
			await Promise.all(Object.values(geoMap || {}).map((geo) => relocalizeGeoObject(geo, getLang() === "en")));
			state.splitGeoMap = { ...state.splitGeoMap, ...geoMap };
			// 兜底：行更新没触发到时，geo 批量到达再触发一次国内探针
			if (SPLIT_SITES.some((s) => s.category === "domestic" && state.splitResults.get(s.id)?.ok)) {
				ensureDomesticProbed();
			}
			updateRoutingModeFromSplit();
			renderSplitMatrixRows();
			renderSummaryCards();
			renderUniqueExitPills();
			if (state.aiStarted) {
				renderAiDedicatedSummary();
				renderAiConsistency();
			}
		},
	});
	} finally {
		if (state.splitAbort === controller) {
			state.splitStatus = "done";
			updateRoutingModeFromSplit(!fromCore);
			renderSplitMatrixRows();
			renderSummaryCards();
		}
	}
}

function stopHomeQuickRolling() {
	state.homeQuickRolling = false;
	if (state.homeQuickTimer) {
		clearTimeout(state.homeQuickTimer);
		state.homeQuickTimer = null;
	}
}

function startHomeQuickRolling() {
	if (state.homeQuickRolling || state.currentRoute !== "/link" || document.hidden) return;
	state.homeQuickRolling = true;

	const tick = async () => {
		if (!state.homeQuickRolling || state.currentRoute !== "/link" || document.hidden) return;
		await Promise.all(
			HOME_QUICK_SITES.map(async (item) => {
				if (!state.homeQuickRolling || state.currentRoute !== "/link" || document.hidden) return;
				const nextRes = await sampleSiteOnce(item, state.homeQuickResults.get(item.id));
				state.homeQuickResults.set(item.id, nextRes);
			}),
		);
		if (state.homeQuickRolling && state.currentRoute === "/link" && !document.hidden) {
			renderHomeQuickGrid();
			state.homeQuickTimer = setTimeout(tick, 2600);
		}
	};

	state.homeQuickTimer = setTimeout(tick, 2600);
}

async function runHomeQuickChecks() {
	stopHomeQuickRolling();
	state.homeQuickResults.clear();
	renderHomeQuickGrid();
	await runHomeQuickProbes((item, res) => {
		state.homeQuickResults.set(item.id, res);
		renderHomeQuickGrid();
	});
	if (state.currentRoute === "/link" && !document.hidden) {
		startHomeQuickRolling();
	}
}

async function runProbesOnly() {
	const seq = ++state.probeRunSeq;
	state.probeResults.clear();
	getAllProbeItems().forEach((item) => setProbeCardLoading(item.id));
	updateProbeSummary();
	await runAllProbes((item, res) => {
		if (seq !== state.probeRunSeq) return;
		state.probeResults.set(item.id, res);
		updateProbeCardDom(item.id, res);
		updateProbeSummary();
	});
	if (seq !== state.probeRunSeq) return;
	renderDiagnosticReport();
	if (state.currentRoute === "/link" && !document.hidden && !state.liveProbeManuallyPaused) {
		startContinuousProbe();
	}
}

async function runCdnOnly() {
	const seq = ++state.cdnRunSeq;
	state.cdnResults.clear();
	CDN_PROVIDERS.forEach((provider) => {
		const card = document.getElementById(`cdn-card-${provider.id}`);
		const nodeEl = card?.querySelector('[data-role="node"]');
		const rttEl = card?.querySelector('[data-role="rtt"]');
		if (nodeEl) {
			nodeEl.className = "cdn-node is-loading is-loading-pulse";
			nodeEl.textContent = "-";
		}
		if (rttEl) rttEl.textContent = "";
	});
	await runAllCdnChecks((provider, res) => {
		if (seq !== state.cdnRunSeq) return;
		state.cdnResults.set(provider.id, res);
		updateCdnCardDom(provider, res);
	});
	if (seq === state.cdnRunSeq) renderDiagnosticReport();
}

async function runCoreHomeDiagnostics(full = false) {
	if (state.isRunningCore) return;
	state.isRunningCore = true;
	state.coreProbesStartedAt = Date.now();

	const refreshBtn = document.getElementById("btn-refresh-all");
	refreshBtn?.classList.add("is-spinning");

	state.edgeProfile = null;
	state.ipRows.clear();
	state.splitResults.clear();
	state.splitStatus = "running";
	state.summary.routingMode = "detecting";
	state.homeQuickResults.clear();

	renderHero();
	renderSummaryCards();
	renderHomePurityCard();
	renderHomeQuickGrid();
	renderSplitFilterBar();
	renderSplitMatrixRows();

	try {
	await Promise.all([
		runAllIpChecks(
			(profile) => {
				state.edgeProfile = profile;
				renderHero();
				renderSummaryCards();
				renderHomePurityCard();
				triggerHomePurityAutoFetch();
				scheduleWhoamiExitRefresh();
			},
			(source, data) => {
				state.ipRows.set(source.id, data);
				updateIpRowDom(source, data);
				if (source.isDomestic) refreshDomesticIpRows();
				renderSummaryCards();
			},
			(summary) => {
				const prevRoutingMode = state.summary.routingMode;
				const prevDomestic = {
					domesticIp: state.summary.domesticIp,
					domesticGeo: state.summary.domesticGeo,
					domesticCode: state.summary.domesticCode,
					domesticV6: state.summary.domesticV6,
					domesticV6Geo: state.summary.domesticV6Geo,
					domesticV6Code: state.summary.domesticV6Code,
				};
				state.summary = { ...state.summary, ...summary };
				// 首屏不跑国内探针时 summary 国内字段为空，别清掉已检出的国内出口；
				// 先到 v6 占位、后到 v4 时 computeSummary 已优先 v4，这里只防清空/降级
				if (!summary.domesticIp && prevDomestic.domesticIp) {
					state.summary.domesticIp = prevDomestic.domesticIp;
					state.summary.domesticGeo = prevDomestic.domesticGeo;
					state.summary.domesticCode = prevDomestic.domesticCode;
				} else if (
					summary.domesticIp?.includes(":") &&
					prevDomestic.domesticIp &&
					!prevDomestic.domesticIp.includes(":")
				) {
					state.summary.domesticIp = prevDomestic.domesticIp;
					state.summary.domesticGeo = prevDomestic.domesticGeo;
					state.summary.domesticCode = prevDomestic.domesticCode;
				}
				if (!summary.domesticV6 && prevDomestic.domesticV6) {
					state.summary.domesticV6 = prevDomestic.domesticV6;
					state.summary.domesticV6Geo = prevDomestic.domesticV6Geo;
					state.summary.domesticV6Code = prevDomestic.domesticV6Code;
				}
				if (state.summary.domesticIp) state.domesticProbeState = "done";
				if (state.summary.routingMode === "detecting" && prevRoutingMode !== "detecting") {
					state.summary.routingMode = prevRoutingMode;
				}
				updateRoutingModeFromSplit();
				renderSummaryCards();
				renderSplitMatrixRows();
				renderHomePurityCard();
				triggerHomePurityAutoFetch();
				scheduleWhoamiExitRefresh();
			},
			// 首屏自动跑本站边缘 + 海外多源（右卡需冗余，单源 ip.sb 被挡就空白）+ 20 站分流表；国内探针点击刷新后跑
			full ? {} : { sourceIds: ["cf-trace", "ipsb-v4", "ident-v4", "ipinfo", "ipsb-v6", "ident-v6"] },
		),
		runSplitChecks(true),
	]);
		renderDiagnosticReport();
	} finally {
		// 先清运行标志再渲染：旧顺序渲染时 probesPending 仍为真，
		// 之后无人重绘，无 IPv6 时右卡永久卡「检测中…等待 IPv6 探针返回」
		state.isRunningCore = false;
		if (state.corePendingTimer) {
			clearTimeout(state.corePendingTimer);
			state.corePendingTimer = null;
		}
		updateRoutingModeFromSplit(true);
		renderSummaryCards();
		refreshBtn?.classList.remove("is-spinning");
	}
}

function refreshCurrentView() {
	showToast(t("refreshStarted"));
	switch (state.currentRoute) {
		case "/": {
			state.homeAutoIntelIp = "";
			state.userCustomLookupActive = false;
			runCoreHomeDiagnostics(true);
			break;
		}
		case "/ip": {
			const target = document.getElementById("lookup-input")?.value.trim() || getActiveHomePurityTarget();
			if (target) {
				state.homeIntelCache.delete(target);
				runDeepIntel(target, { keepAuto: true });
			}
			break;
		}
		case "/whoami":
			runWhoamiDiagnostics(true);
			break;
		case "/address":
			runRealAddressGenerate();
			break;
		case "/gfw":
			runBlockcheckCurrent(true);
			break;
		case "/trace":
			startTraceAction();
			break;
		case "/ai":
			runAiSection(true);
			break;
		case "/link":
			runHomeQuickChecks();
			runProbesOnly();
			runCdnOnly();
			break;
		case "/leak":
			runDnsOnly();
			runWebRtcOnly();
			break;
		case "/cloudflare":
			runCfSection();
			break;
		case "/cloud":
			startCloudTests(getFilteredCloudRegions());
			break;
		case "/status":
			runStatusSection(true);
			break;
		case "/whois": {
			const val = document.getElementById("whois-input")?.value.trim() || "cloudflare.com";
			runWhoisLookup(val);
			break;
		}
		case "/tools":
			runCoreHomeDiagnostics();
			renderDiagnosticReport();
			break;
		default:
			runCoreHomeDiagnostics(true);
	}
}

function bindStaticClickHandlers() {
	document.getElementById("btn-back")?.addEventListener("click", () => {
		if (window.history.length > 1) window.history.back();
		else navigateTo("/", "", true);
	});

	document.getElementById("btn-refresh-all")?.addEventListener("click", refreshCurrentView);

	document.getElementById("btn-toggle-baseline")?.addEventListener("click", () => {
		if (state.baseline) clearBaseline();
		else saveCurrentAsBaseline();
	});

	document.getElementById("btn-inspect-hero-ip")?.addEventListener("click", () => {
		const heroIp =
			state.edgeProfile && !state.edgeProfile.isLocalPreviewFallback && !state.edgeProfile.failed && state.edgeProfile.ip
				? state.edgeProfile.ip
				: "";
		const ip = heroIp || getBestPublicIp() || "1.1.1.1";
		navigateTo("/ip", ip, true);
	});

	document.querySelectorAll("[data-home-intel]").forEach((btn) => {
		btn.addEventListener("click", () => {
			state.userCustomLookupActive = false;
			state.userEditingLookup = false;
			const target = getActiveHomePurityTarget();
			renderHomePurityCard(target);
			try {
				history.replaceState(null, "", "#/ip");
			} catch {
				// 忽略历史栈受限
			}
			if (target) {
				const input = document.getElementById("lookup-input");
				if (input) {
					input.value = target;
					syncLookupClearBtn();
				}
				state.homeAutoIntelIp = target;
				runDeepIntel(target, { keepAuto: true });
			}
		});
	});
	document.querySelectorAll("[data-jump-target]").forEach((btn) => {
		btn.addEventListener("click", () => {
			const targetId = btn.dataset.jumpTarget;
			const bar = btn.closest(".section-jump-bar");
			if (bar) {
				bar.querySelectorAll("[data-jump-target]").forEach((b) => b.classList.toggle("is-active", b === btn));
			}
			scrollToCard(targetId);
		});
	});
	document.getElementById("btn-retest-all-leaks")?.addEventListener("click", () => {
		runDnsOnly();
		runWebRtcOnly();
		showToast(t("refreshStarted"));
	});
	document.getElementById("split-search-input")?.addEventListener("input", (e) => {
		state.splitQuery = e.target.value.trim();
		renderSplitMatrixRows();
	});

	// AI 专项页按钮
	document.querySelectorAll("[data-ai-mode]").forEach((btn) => {
		btn.addEventListener("click", () => {
			state.aiMode = btn.dataset.aiMode;
			syncAiModeButtons();
			renderAiDedicatedSummary();
			renderAiConsistency();
			renderAiHistory();
		});
	});
	document.getElementById("btn-retest-ai")?.addEventListener("click", () => {
		showToast(t("refreshStarted"));
		runSplitChecks().then(() => runAiSection(true));
	});
	document.getElementById("btn-clear-ai-history")?.addEventListener("click", () => {
		clearExitHistory(`ai-${state.aiMode}`);
		renderAiHistory();
	});

	// 网络连通页按钮
	document.getElementById("btn-live-probe")?.addEventListener("click", () => {
		if (state.liveProbeActive) stopContinuousProbe(true);
		else startContinuousProbe(true);
	});
	document.getElementById("btn-retest-probes")?.addEventListener("click", () => {
		runProbesOnly();
		showToast(t("probeRetestStarted"));
	});
	document.getElementById("custom-site-form")?.addEventListener("submit", async (e) => {
		e.preventDefault();
		const input = document.getElementById("custom-site-input");
		if (!input) return;
		const res = addCustomSite(input.value);
		if (!res.ok) {
			if (res.reason === "limit") showToast(t("customLimit"));
			else if (res.reason === "exists") showToast(t("customExists"));
			else showToast(t("customInvalid"));
			return;
		}
		input.value = "";
		rebuildProbeGroupsDom();
		refreshAllProbeCards();
		showToast(`${t("customAdded")}：${res.item.domain}`);

		setProbeCardLoading(res.item.id);
		const probeRes = await probeSingleSite(res.item);
		state.probeResults.set(res.item.id, probeRes);
		updateProbeCardDom(res.item.id, probeRes);
		updateProbeSummary();
		renderDiagnosticReport();
	});

	// DNS & WebRTC 按钮
	document.getElementById("btn-dns-quick")?.addEventListener("click", runDnsOnly);
	document.getElementById("btn-dns-deep")?.addEventListener("click", async () => {
		await runDnsOnly();
		await runDnsOnly();
	});
	document.getElementById("btn-retest-webrtc")?.addEventListener("click", runWebRtcOnly);

	// Cloudflare 页按钮
	document.getElementById("btn-retest-cf-tier")?.addEventListener("click", runCfSection);
	document.getElementById("btn-cf-speedtest")?.addEventListener("click", handleCfSpeedtestToggle);
	document.getElementById("btn-clear-cf-history")?.addEventListener("click", () => {
		clearExitHistory("cf-node");
		renderCfHistory();
	});

	// 云机房选区筛选与重测按钮
	document.querySelectorAll("[data-cloud-provider]").forEach((btn) => {
		btn.addEventListener("click", () => {
			state.cloudProvider = btn.dataset.cloudProvider;
			document.querySelectorAll("[data-cloud-provider]").forEach((b) =>
				b.classList.toggle("is-active", b === btn),
			);
			renderCloudSection();
		});
	});
	document.querySelectorAll("[data-cloud-cont]").forEach((btn) => {
		btn.addEventListener("click", () => {
			state.cloudContinent = btn.dataset.cloudCont;
			document.querySelectorAll("[data-cloud-cont]").forEach((b) =>
				b.classList.toggle("is-active", b === btn),
			);
			renderCloudSection();
		});
	});
	document.getElementById("btn-retest-cloud")?.addEventListener("click", () => {
		startCloudTests(getFilteredCloudRegions());
	});
	document.getElementById("btn-retest-apac")?.addEventListener("click", () => {
		state.cloudContinent = "apac";
		document.querySelectorAll("[data-cloud-cont]").forEach((b) =>
			b.classList.toggle("is-active", b.dataset.cloudCont === "apac"),
		);
		startCloudTests(getFilteredCloudRegions());
	});

	// 服务状态与 CDN 重测
	document.getElementById("btn-refresh-status")?.addEventListener("click", () => runStatusSection(true));
	document.getElementById("btn-retest-cdn")?.addEventListener("click", () => {
		runCdnOnly();
		showToast(t("cdnRetestStarted"));
	});

	// 深度 IP 评分页表单（支持随时手动输入、一键清空、回车及按钮点击提交）
	const lookupInput = document.getElementById("lookup-input");
	if (lookupInput) {
		lookupInput.addEventListener("focus", () => {
			state.userEditingLookup = true;
			syncLookupClearBtn();
		});
		lookupInput.addEventListener("input", () => {
			state.userEditingLookup = true;
			syncLookupClearBtn();
		});
	}
	document.getElementById("btn-lookup-clear")?.addEventListener("click", () => {
		const input = document.getElementById("lookup-input");
		if (!input) return;
		input.value = "";
		state.userEditingLookup = true;
		syncLookupClearBtn();
		input.focus();
	});
	document.getElementById("lookup-form")?.addEventListener("submit", (e) => {
		e.preventDefault();
		const input = document.getElementById("lookup-input");
		const val = input?.value.trim() || "";
		if (!val) {
			input?.focus();
			showToast(getLang() === "en" ? "Please enter an IP or domain" : "请输入要体检的 IP 或域名");
			return;
		}
		state.userCustomLookupActive = true;
		state.userEditingLookup = false;
		const isMulti = /[\s,;，；]+/.test(val);
		if (!isMulti) {
			try {
				history.replaceState(null, "", `#/ip/${encodeURIComponent(val)}`);
			} catch {
				// 忽略历史栈受限
			}
		}
		runDeepIntel(val, { isManual: true });
	});
	document.querySelectorAll("[data-lookup-preset]").forEach((btn) => {
		btn.addEventListener("click", () => {
			const val = btn.dataset.lookupPreset;
			const input = document.getElementById("lookup-input");
			if (input && val) {
				input.value = val;
				state.userEditingLookup = false;
				syncLookupClearBtn();
				runDeepIntel(val, { isManual: true });
			}
		});
	});
	document.getElementById("btn-lookup-batch-preset")?.addEventListener("click", () => {
		const sample = "1.1.1.1, 8.8.8.8, 223.5.5.5";
		const input = document.getElementById("lookup-input");
		if (input) input.value = sample;
		state.userEditingLookup = false;
		syncLookupClearBtn();
		runDeepIntel(sample, { isManual: true });
	});
	document.getElementById("btn-lookup-dual-exit")?.addEventListener("click", () => {
		const { ipv4, ipv6 } = getDualStackExitPair();
		if (!ipv4 || !ipv6) {
			showToast(t(!ipv4 ? "dualExitMissingV4" : "dualExitMissingV6"));
			return;
		}
		const target = `${ipv4}, ${ipv6}`;
		const input = document.getElementById("lookup-input");
		if (input) input.value = target;
		state.userEditingLookup = false;
		syncLookupClearBtn();
		runDeepIntel(target, { isManual: true });
	});

	// Whois 查询表单
	document.getElementById("whois-form")?.addEventListener("submit", (e) => {
		e.preventDefault();
		const input = document.getElementById("whois-input");
		if (input?.value.trim()) runWhoisLookup(input.value);
	});
	document.querySelectorAll("[data-whois-preset]").forEach((btn) => {
		btn.addEventListener("click", () => {
			const val = btn.dataset.whoisPreset;
			const input = document.getElementById("whois-input");
			if (input && val) {
				input.value = val;
				runWhoisLookup(val);
			}
		});
	});

	document.addEventListener("click", (e) => {
		const blockImageBtn = e.target.closest("#btn-block-save-image");
		if (!blockImageBtn) return;
		e.preventDefault();
		void openBlockcheckCard();
	});

	window.addEventListener("blockcheck:mtr-image", (e) => {
		const detail = e.detail;
		if (!detail || !detail.text) return;
		openCardModalAndGenerate({ mtrCapture: detail });
	});

	// 报告导出、卡片弹窗交互（隐私打码 + 缩放拖拽 + 剪贴板）与命令库筛选
	document.getElementById("btn-copy-report")?.addEventListener("click", () => {
		const md = buildDiagnosticMarkdown();
		renderDiagnosticReport();
		copyToClipboard(md, " Markdown");
	});
	document.getElementById("card-mask-ip-toggle")?.addEventListener("change", () => {
		if (document.getElementById("card-modal")?.classList.contains("is-open")) {
			openCardModalAndGenerate(state.cardModalContext);
		}
	});
	document.getElementById("btn-close-modal")?.addEventListener("click", closeCardModal);
	document.getElementById("btn-modal-copy")?.addEventListener("click", () => {
		void copyCurrentCardImage(false);
	});
	document.getElementById("btn-modal-download")?.addEventListener("click", downloadCurrentCard);
	document.getElementById("btn-zoom-in")?.addEventListener("click", () => setCardZoom(cardZoomState.scale + 0.25));
	document.getElementById("btn-zoom-out")?.addEventListener("click", () => setCardZoom(cardZoomState.scale - 0.25));
	document.getElementById("btn-zoom-reset")?.addEventListener("click", () => setCardZoom(1, true));
	document.getElementById("btn-zoom-actual")?.addEventListener("click", () => {
		setCardZoom(cardZoomState.scale > 1.25 ? 1 : 1.75, true);
	});

	const previewStage = document.getElementById("modal-preview-stage");
	if (previewStage) {
		previewStage.addEventListener(
			"wheel",
			(e) => {
				e.preventDefault();
				const delta = e.deltaY < 0 ? 0.15 : -0.15;
				setCardZoom(cardZoomState.scale + delta);
			},
			{ passive: false },
		);
		previewStage.addEventListener("dblclick", () => {
			setCardZoom(cardZoomState.scale > 1.25 ? 1 : 1.75, true);
		});
		previewStage.addEventListener("pointerdown", (e) => {
			if (cardZoomState.scale <= 1.01) return;
			cardZoomState.dragging = true;
			cardZoomState.startX = e.clientX;
			cardZoomState.startY = e.clientY;
			cardZoomState.origX = cardZoomState.x;
			cardZoomState.origY = cardZoomState.y;
			previewStage.classList.add("is-dragging");
			previewStage.setPointerCapture?.(e.pointerId);
		});
		previewStage.addEventListener("pointermove", (e) => {
			if (!cardZoomState.dragging) return;
			cardZoomState.x = cardZoomState.origX + (e.clientX - cardZoomState.startX);
			cardZoomState.y = cardZoomState.origY + (e.clientY - cardZoomState.startY);
			applyCardZoomTransform();
		});
		const stopDrag = () => {
			if (!cardZoomState.dragging) return;
			cardZoomState.dragging = false;
			previewStage.classList.remove("is-dragging");
		};
		previewStage.addEventListener("pointerup", stopDrag);
		previewStage.addEventListener("pointercancel", stopDrag);
	}

	document.getElementById("card-modal")?.addEventListener("click", (e) => {
		if (e.target.id === "card-modal") closeCardModal();
	});
	document.querySelectorAll("button[data-script-cat]").forEach((btn) => {
		btn.addEventListener("click", () => {
			const cat = btn.dataset.scriptCat || "all";
			document.querySelectorAll("button[data-script-cat]").forEach((b) =>
				b.classList.toggle("is-active", b === btn),
			);
			document.querySelectorAll("#tools-script-grid .cli-card").forEach((card) => {
				card.hidden = cat !== "all" && card.dataset.scriptCat !== cat;
			});
		});
	});
	document.querySelectorAll("[data-copy-target]").forEach((btn) => {
		btn.addEventListener("click", () => {
			const target = document.getElementById(btn.dataset.copyTarget);
			if (!target) return;
			copyToClipboard(target.textContent.trim(), "CLI");
			btn.classList.add("is-copied");
			btn.textContent = t("btnCopiedShort");
			clearTimeout(Number(btn.dataset.copyTimer || 0));
			const tid = setTimeout(() => {
				btn.classList.remove("is-copied");
				btn.textContent = t("btnCopyCmd");
			}, 1600);
			btn.dataset.copyTimer = String(tid);
		});
	});

	// Hero 与汇总卡复制
	const copyHero = () => {
		const raw = state.edgeProfile?.ip;
		if (raw && !state.edgeProfile?.failed) copyToClipboard(raw, "IP");
	};
	document.getElementById("btn-copy-hero-ip")?.addEventListener("click", copyHero);
	document.getElementById("hero-ip")?.addEventListener("click", copyHero);

	// 一键清理整站数据（含语言偏好），清完刷新回默认中文
	document.getElementById("btn-clear-site-data")?.addEventListener("click", async (e) => {
		if (!window.confirm(t("clearSiteDataConfirm"))) return;
		const btn = e.currentTarget;
		btn.disabled = true;
		const clearWebStorage = () => {
			try {
				localStorage.clear();
			} catch {}
			try {
				sessionStorage.clear();
			} catch {}
		};
		clearWebStorage();
		// Cookie：本站域名下各路径/域变体逐一过期
		try {
			const paths = new Set(["/"]);
			const parts = location.pathname.split("/").filter(Boolean);
			for (let i = 1; i <= parts.length; i++) paths.add("/" + parts.slice(0, i).join("/"));
			const domains = [null, location.hostname, `.${location.hostname}`];
			const secure = location.protocol === "https:" ? "; Secure" : "";
			for (const pair of document.cookie.split(";")) {
				const name = pair.split("=")[0]?.trim();
				if (!name) continue;
				for (const path of paths) {
					for (const domain of domains) {
						document.cookie =
							`${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; max-age=0; path=${path}` +
							(domain ? `; domain=${domain}` : "") +
							`; SameSite=Lax${secure}`;
					}
				}
			}
		} catch {}
		const jobs = [];
		// IndexedDB
		try {
			if (window.indexedDB?.databases) {
				jobs.push(
					indexedDB
						.databases()
						.then((dbs) =>
							Promise.allSettled(
								dbs
									.map((db) => db.name)
									.filter(Boolean)
									.map(
										(name) =>
											new Promise((resolve) => {
												const req = indexedDB.deleteDatabase(name);
												const done = () => resolve();
												req.onsuccess = done;
												req.onerror = done;
												req.onblocked = done;
												setTimeout(done, 2000);
											}),
									),
							),
						)
						.catch(() => {}),
				);
			}
		} catch {}
		// CacheStorage
		try {
			if (window.caches?.keys) {
				jobs.push(
					caches
						.keys()
						.then((keys) => Promise.allSettled(keys.map((key) => caches.delete(key))))
						.catch(() => {}),
				);
			}
		} catch {}
		// Service Worker 注册（本站当前无 SW，有则一并注销）
		try {
			if (navigator.serviceWorker?.getRegistrations) {
				jobs.push(
					navigator.serviceWorker
						.getRegistrations()
						.then((regs) => Promise.allSettled(regs.map((reg) => reg.unregister())))
						.catch(() => {}),
				);
			}
		} catch {}
		await Promise.allSettled(jobs);
		clearWebStorage();
		location.reload();
	});
	document.getElementById("summary-overseas-v4-cell")?.addEventListener("click", () => {
		if (state.summary.overseasV4) copyToClipboard(state.summary.overseasV4, "Global IPv4");
	});
	document.getElementById("summary-v6-cell")?.addEventListener("click", () => {
		const v6 = state.summary.overseasV6 || state.summary.domesticV6;
		if (v6) copyToClipboard(v6, "IPv6");
	});
	document.getElementById("btn-inspect-over")?.addEventListener("click", (e) => {
		e.stopPropagation();
		if (state.summary.overseasV4) navigateTo("/ip", state.summary.overseasV4, true);
	});
	document.getElementById("btn-inspect-v6")?.addEventListener("click", (e) => {
		e.stopPropagation();
		const v6 = state.summary.overseasV6 || state.summary.domesticV6;
		if (v6) navigateTo("/ip", v6, true);
	});
	document.addEventListener("visibilitychange", () => {
		if (document.hidden) {
			stopHomeQuickRolling();
			stopContinuousProbe();
		} else if (state.currentRoute === "/link") {
			startHomeQuickRolling();
		}
	});

	// VIEW 12：你是谁 (#/whoami) 事件绑定
	document.getElementById("btn-whoami-rescan")?.addEventListener("click", () => {
		showToast(t("refreshStarted"));
		runWhoamiDiagnostics(true);
	});
	document.getElementById("btn-whoami-copy")?.addEventListener("click", () => {
		if (!state.whoamiReport) return;
		const stats = evaluateDisguiseScore(state.whoamiReport.checks, state.whoamiMode);
		copyToClipboard(buildWhoamiTextReport(state.whoamiReport, stats, getLang() === "en"), "Whoami Report");
	});
	document.getElementById("btn-whoami-json")?.addEventListener("click", () => {
		if (!state.whoamiReport) return;
		downloadJson(state.whoamiReport, `whoami-fingerprint-${Date.now()}.json`);
		showToast(getLang() === "en" ? "Fingerprint JSON report exported" : "已导出 JSON 指纹报告");
	});
	document.querySelectorAll("[data-whoami-mode]").forEach((btn) => {
		btn.addEventListener("click", () => {
			state.whoamiMode = btn.dataset.whoamiMode === "privacy" ? "privacy" : "disguise";
			renderWhoamiDisguisePanel();
		});
	});
	document.getElementById("whoami-narrative-card")?.addEventListener("click", (e) => {
		const copyBtn = e.target.closest("[data-copy-val]");
		if (!copyBtn) return;
		const val = copyBtn.dataset.copyVal;
		if (val) copyToClipboard(val, copyBtn.dataset.copyLabel || "Fingerprint");
	});
	document.getElementById("whoami-disguise-body")?.addEventListener("click", (e) => {
		const row = e.target.closest("[data-whoami-route]");
		const route = row?.dataset.whoamiRoute;
		const param = row?.dataset.whoamiParam || "";
		if (route) navigateTo(route, param, true);
	});
	document.getElementById("whoami-sim-select")?.addEventListener("change", (e) => {
		state.whoamiSimCountry = e.target.value || "AUTO";
		renderWhoamiSimResults();
	});

	// VIEW 14：真实地址生成器 (#/address) 事件绑定
	document.querySelectorAll("[data-ra-mode]").forEach((btn) => {
		btn.addEventListener("click", () => {
			state.realAddressMode = btn.dataset.raMode === "address" ? "address" : "ip";
			document.querySelectorAll("[data-ra-mode]").forEach((b) =>
				b.classList.toggle("is-active", b === btn),
			);
			const isAddr = state.realAddressMode === "address";
			const form = document.getElementById("ra-form");
			const picker = document.getElementById("ra-address-picker");
			if (form) form.hidden = isAddr;
			if (picker) picker.hidden = !isAddr;
			if (!isAddr) closeAddressPopover();
			if (isAddr) loadGeoLocations();
			const input = document.getElementById("ra-input");
			if (input) {
				input.placeholder = t("raInputPlaceholder");
				input.value = "";
			}
		});
	});
	document.getElementById("ra-form")?.addEventListener("submit", (e) => {
		e.preventDefault();
		runRealAddressGenerate();
	});
	document.getElementById("ra-address-trigger")?.addEventListener("click", () => {
		const pop = document.getElementById("ra-address-popover");
		const trig = document.getElementById("ra-address-trigger");
		if (!pop || !trig) return;
		const opening = pop.hidden;
		pop.hidden = !opening;
		trig.setAttribute("aria-expanded", String(opening));
		if (opening) loadGeoLocations();
	});
	for (const level of ["country", "state", "city"]) {
		const input = document.getElementById(`ra-${level}-search`);
		const list = document.getElementById(`ra-${level}-list`);
		input?.addEventListener("focus", () => {
			if (input.disabled) return;
			closeGeoComboLists(`ra-${level}-list`);
			renderGeoComboList(level);
		});
		input?.addEventListener("input", () => {
			if (input.dataset.value) {
				delete input.dataset.value;
				updateGeoComboConfirm();
			}
			renderGeoComboList(level);
		});
		input?.addEventListener("blur", () => setTimeout(() => {
			if (list) list.hidden = true;
			input.value = input.dataset.value || "";
		}, 160));
		list?.addEventListener("mousedown", (e) => {
			const opt = e.target.closest("[data-ra-opt]");
			if (!opt) return;
			e.preventDefault();
			setGeoComboValue(level, opt.dataset.raValue, opt.dataset.raOpt);
		});
	}
	document.getElementById("btn-ra-location-confirm")?.addEventListener("click", () => {
		const cc = document.getElementById("ra-country-search")?.dataset.value || "";
		const st = document.getElementById("ra-state-search")?.dataset.value || "";
		const city = document.getElementById("ra-city-search")?.dataset.value || "";
		if (!cc || !city) return;
		const label = `${st ? st + " · " : ""}${city}`;
		const trig = document.getElementById("ra-address-trigger");
		const lbl = document.getElementById("ra-address-trigger-label");
		if (trig) trig.classList.add("has-value");
		if (lbl) lbl.textContent = label;
		closeAddressPopover();
		closeGeoComboLists();
		state.realAddressMode = "address";
		runRealAddressGenerate();
	});
	document.getElementById("btn-ra-generate-address")?.addEventListener("click", () => {
		state.realAddressMode = "address";
		runRealAddressGenerate();
	});
	document.addEventListener("click", (e) => {
		if (!e.target.closest("#ra-address-picker")) closeAddressPopover();
	});
	document.getElementById("ra-result")?.addEventListener("click", (e) => {
		const copyBtn = e.target.closest("[data-ra-copy]");
		if (copyBtn) {
			const val = copyBtn.dataset.raCopy;
			if (val) copyToClipboard(val, copyBtn.dataset.raLabel || "Value");
		}
	});
	document.getElementById("btn-ra-snapshot")?.addEventListener("click", () => {
		openCardModalAndGenerate({
			addressSnapshot: { data: state.realAddressData, history: state.realAddressHistory },
		});
	});
	document.getElementById("btn-ra-copy")?.addEventListener("click", () => {
		if (!state.realAddressData) return;
		copyToClipboard(buildRealAddressText(state.realAddressData, getLang() === "en"), "Real Address Report");
	});
	document.getElementById("btn-ra-json")?.addEventListener("click", () => {
		if (!state.realAddressData) return;
		downloadJson(state.realAddressData, `real-address-${Date.now()}.json`);
	});
	document.getElementById("ra-history")?.addEventListener("click", (e) => {
		const del = e.target.closest("[data-ra-del]");
		if (del) {
			const idx = Number(del.dataset.raDel);
			state.realAddressHistory.splice(idx, 1);
			saveRealAddressHistory(state.realAddressHistory);
			renderRealAddressHistoryPanel();
			return;
		}
		const item = e.target.closest("[data-ra-history]");
		if (item) {
			const rec = state.realAddressHistory[Number(item.dataset.raHistory)];
			if (!rec) return;
			state.realAddressData = rec;
			renderRealAddressResultPanel();
		}
	});
	document.getElementById("btn-ra-export-history")?.addEventListener("click", () => {
		downloadJson(state.realAddressHistory, `real-address-history-${new Date().toISOString().split("T")[0]}.json`);
	});
	document.getElementById("btn-ra-clear-history")?.addEventListener("click", () => {
		state.realAddressHistory = [];
		saveRealAddressHistory([]);
		renderRealAddressHistoryPanel();
	});

	// VIEW 13：全球路由追踪 (#/trace) 事件绑定
	document.querySelectorAll("[data-trace-dir]").forEach((btn) => {
		btn.addEventListener("click", () => {
			state.traceDirection = btn.dataset.traceDir === "inbound" ? "inbound" : "outbound";
			document.querySelectorAll("[data-trace-dir]").forEach((b) =>
				b.classList.toggle("is-active", b === btn),
			);
			const targetInput = document.getElementById("trace-target-input");
			const targetLbl = document.getElementById("trace-target-label");
			const bestIp = getBestPublicIp();
			if (state.traceDirection === "inbound") {
				if (targetLbl) targetLbl.textContent = getLang() === "en" ? "Return target (my egress IP)" : "回程目标 (本机出口 IP)";
				if (targetInput && bestIp) targetInput.value = bestIp;
			} else {
				if (targetLbl) targetLbl.textContent = getLang() === "en" ? "Target address" : "目标地址";
				if (targetInput && targetInput.value === bestIp) targetInput.value = "1.1.1.1";
			}
		});
	});
	document.getElementById("btn-trace-toggle-probes")?.addEventListener("click", async () => {
		const drawer = document.getElementById("trace-probe-drawer");
		if (!drawer) return;
		drawer.hidden = !drawer.hidden;
		if (!drawer.hidden && !state.traceProbesList.length) {
			state.traceProbesList = await fetchGlobalpingProbes();
		}
		if (!drawer.hidden) renderTraceProbeDrawerList();
	});
	document.getElementById("trace-probe-search")?.addEventListener("input", (e) => {
		state.traceProbeQuery = e.target.value.trim().toLowerCase();
		renderTraceProbeDrawerList();
	});
	document.querySelectorAll("[data-trace-probe-type]").forEach((btn) => {
		btn.addEventListener("click", () => {
			state.traceProbeFilter = btn.dataset.traceProbeType || "all";
			document.querySelectorAll("[data-trace-probe-type]").forEach((b) =>
				b.classList.toggle("is-active", b === btn),
			);
			renderTraceProbeDrawerList();
		});
	});
	document.getElementById("trace-form")?.addEventListener("submit", (e) => {
		e.preventDefault();
		startTraceAction();
	});
	document.querySelectorAll("[data-trace-preset]").forEach((btn) => {
		btn.addEventListener("click", () => {
			const val = btn.dataset.tracePreset;
			const input = document.getElementById("trace-target-input");
			if (input && val) {
				input.value = val;
				state.traceDirection = "outbound";
				document.querySelectorAll("[data-trace-dir]").forEach((b) =>
					b.classList.toggle("is-active", b.dataset.traceDir === "outbound"),
				);
				startTraceAction();
			}
		});
	});
	document.getElementById("btn-trace-fit")?.addEventListener("click", () => {
		state.traceMapHandle?.fitAll?.();
	});
	document.getElementById("btn-trace-copy")?.addEventListener("click", () => {
		if (state.traceResult) {
			copyToClipboard(buildTraceTextReport(state.traceResult), "Trace Report");
		}
	});
	document.getElementById("btn-trace-reverse")?.addEventListener("click", () => {
		const bestIp = getBestPublicIp();
		if (!bestIp) {
			showToast(getLang() === "en" ? "No public egress IP available to trace yet" : "暂未获取到可追踪的公网出口 IP");
			return;
		}
		state.traceDirection = "inbound";
		document.querySelectorAll("[data-trace-dir]").forEach((b) =>
			b.classList.toggle("is-active", b.dataset.traceDir === "inbound"),
		);
		const input = document.getElementById("trace-target-input");
		if (input) input.value = bestIp;
		startTraceAction();
	});
}

/* ==========================================================================
   十二、VIEW 12：「你是谁」浏览器指纹与隐私伪装检测 (#/whoami)
   ========================================================================== */
function getWhoamiExitKey() {
	const edgeIp =
		state.edgeProfile && !state.edgeProfile.isLocalPreviewFallback && !state.edgeProfile.failed
			? state.edgeProfile.ip || ""
			: "";
	return `${edgeIp}|${state.summary.overseasV4 || ""}|${state.summary.overseasIpType || ""}|${state.splitResults?.size || 0}`;
}

function scheduleWhoamiExitRefresh() {
	if (state.currentRoute !== "/whoami" || !state.whoamiReport) return;
	const nextKey = getWhoamiExitKey();
	if (nextKey === state.whoamiLastExitKey) return;
	if (state.whoamiRefreshTimer) clearTimeout(state.whoamiRefreshTimer);
	state.whoamiRefreshTimer = setTimeout(() => {
		state.whoamiRefreshTimer = null;
		if (state.currentRoute === "/whoami") {
			runWhoamiDiagnostics();
		}
	}, 180);
}

/**
 * 代际防覆盖采集「你是谁」快照，避免慢请求回写覆盖最新探测结果
 */
async function refreshWhoamiSnapshot() {
	const epoch = ++state.whoamiCollectEpoch;
	const report = await collectWhoamiReport(state);
	if (epoch !== state.whoamiCollectEpoch) return report;
	state.whoamiReport = report;
	state.whoamiLastExitKey = getWhoamiExitKey();
	renderWhoamiView();
	return report;
}

async function runWhoamiDiagnostics(force = false) {
	const metaPill = document.getElementById("whoami-meta-pill");
	if (metaPill) metaPill.textContent = t("loading");

	const targetIp =
		state.summary.overseasV4 ||
		(state.edgeProfile && !state.edgeProfile.isLocalPreviewFallback && !state.edgeProfile.failed ? state.edgeProfile.ip : "") ||
		state.summary.domesticIp ||
		"";
	const cachedIntel = targetIp ? state.homeIntelCache.get(targetIp) : null;
	if (
		targetIp &&
		targetIp !== "-" &&
		targetIp !== "127.0.0.1" &&
		targetIp !== "::1" &&
		!Array.isArray(cachedIntel?.subdivisions) &&
		state.whoamiGeoDetail?.ip !== targetIp
	) {
		try {
			const langParam = getLang() === "en" ? "en" : "zh";
			const res = await fetchWithTimeout(
				`/api/intel?target=${encodeURIComponent(targetIp)}&lang=${langParam}`,
				{ cache: "no-store" },
				4000,
			);
			const json = await res.json();
			if (json?.ok) state.whoamiGeoDetail = json;
		} catch {
			// 超时或失败时降级使用边缘节点信息
		}
	}

	ensureDnsProbed(force);
	ensureWebRtcProbed(force);

	await refreshWhoamiSnapshot();
}

const WHOAMI_CHECK_ROUTES = {
	dns_leak: { route: "/leak", param: "dns" },
	webrtc_leak: { route: "/leak", param: "webrtc" },
	dc_ip: { route: "/ip", param: "__EXIT_IP__" },
	proxy_hdr: { route: "/ip", param: "__EXIT_IP__" },
	split_consistency: { route: "/", param: "split" },
};

const WHOAMI_GROUP_META = {
	server: {
		accent: "blue",
		svg: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`,
	},
	headers: {
		accent: "olive",
		svg: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
	},
	locale: {
		accent: "terra",
		svg: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
	},
	fingerprint: {
		accent: "blue",
		svg: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12C2 6.5 6.5 2 12 2a10 10 0 0 1 8 4"/><path d="M5 19.5C5.5 18 6 15 6 12c0-.7.12-1.37.34-2"/><path d="M17.29 21.02c.12-.6.43-2.3.5-3.02"/><path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4"/><path d="M8.65 22c.21-.66.45-1.32.57-2"/><path d="M14 13.12c0 2.38 0 6.38-1 8.88"/><path d="M2 16h.01"/><path d="M21.8 16c.2-2 .131-5.354 0-6"/><path d="M9 6.8a6 6 0 0 1 9 5.2c0 .47 0 1.17-.02 2"/></svg>`,
	},
	device: {
		accent: "olive",
		svg: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>`,
	},
	privacy: {
		accent: "terra",
		svg: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>`,
	},
};

function getPersonaBadgeIcon(icon) {
	if (icon === "server") {
		return `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="8" rx="2"/><rect x="2" y="13" width="20" height="8" rx="2"/><line x1="6" y1="7" x2="6.01" y2="7"/><line x1="6" y1="17" x2="6.01" y2="17"/></svg>`;
	}
	if (icon === "shield") {
		return `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>`;
	}
	if (icon === "alert") {
		return `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`;
	}
	if (icon === "cpu") {
		return `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><line x1="9" y1="1" x2="9" y2="4"/><line x1="15" y1="1" x2="15" y2="4"/><line x1="9" y1="20" x2="9" y2="23"/><line x1="15" y1="20" x2="15" y2="23"/></svg>`;
	}
	if (icon === "eye") {
		return `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
	}
	return `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/></svg>`;
}

function renderWhoamiDisguisePanel() {
	const body = document.getElementById("whoami-disguise-body");
	const report = state.whoamiReport;
	if (!body || !report) return;

	const isEn = getLang() === "en";
	const disguiseStats = evaluateDisguiseScore(report.checks, "disguise");
	const privacyStats = evaluateDisguiseScore(report.checks, "privacy");
	const stats = state.whoamiMode === "privacy" ? privacyStats : disguiseStats;

	document.querySelectorAll("[data-whoami-mode]").forEach((btn) => {
		const isPrivBtn = btn.dataset.whoamiMode === "privacy";
		btn.classList.toggle("is-active", btn.dataset.whoamiMode === state.whoamiMode);
		btn.textContent = isPrivBtn
			? `${isEn ? "Anti-Tracking" : "抗追踪隐私"} · ${privacyStats.grade} ${privacyStats.score}`
			: `${isEn ? "Authenticity" : "真人可信度"} · ${disguiseStats.grade} ${disguiseStats.score}`;
	});

	const radius = 36;
	const circumference = 2 * Math.PI * radius;
	const dashOffset = (circumference * (1 - stats.score / 100)).toFixed(2);

	const barsHtml = stats.checks
		.map((c) => {
			const isMild = c.failed && (c.severity === "low" || c.weight <= 6);
			const cls = !c.active || c.pending ? "is-muted" : !c.failed ? "is-good" : isMild ? "is-warn" : "is-bad";
			return `<span class="whoami-bar-seg ${cls}" title="${escapeHtml(isEn ? c.nameEn : c.nameZh)}"></span>`;
		})
		.join("");

	const fixHtml = stats.fixFirst.length
		? `<div class="whoami-fix-box">
				<div class="whoami-fix-title">${isEn ? "Priority Fixes" : "先改这几项："}</div>
				${stats.fixFirst
					.map(
						(f) =>
							`<div class="whoami-fix-item"><strong>${escapeHtml(isEn ? f.nameEn : f.nameZh)}</strong>${isEn ? ": " : "："}<span>${escapeHtml(isEn ? f.fixEn : f.fixZh)}</span></div>`,
					)
					.join("")}
			</div>`
		: `<div class="whoami-fix-box is-clean">${isEn ? "0 contradictions detected in this dimension." : "当前维度未检出异常或暴露项。"}</div>`;

	const protoRows = Array.isArray(report.protocolInfo) ? report.protocolInfo : [];
	const protoHtml = protoRows.length
		? `<div class="whoami-proto-section">
				<div class="whoami-proto-title">${isEn ? "Connection Protocol (Informational)" : "连接协议状态（仅作参考，不计入暴露分）"}</div>
				<div class="whoami-proto-list">
					${protoRows
						.map(
							(p) => `
						<div class="whoami-proto-row">
							<span class="whoami-proto-icon ${p.ok ? "is-ok" : ""}">${p.ok ? "✓" : "i"}</span>
							<span class="whoami-proto-name">${escapeHtml(isEn ? p.nameEn : p.nameZh)}</span>
							<span class="whoami-proto-val mono">${escapeHtml(isEn ? p.valEn : p.valZh)}</span>
						</div>
					`,
						)
						.join("")}
				</div>
			</div>`
		: "";

	body.innerHTML = `
		<div class="whoami-grade-row">
			<div class="whoami-ring-wrap tone-${stats.gradeTone}">
				<svg class="whoami-ring-svg" viewBox="0 0 88 88" aria-hidden="true">
					<circle class="whoami-ring-bg" cx="44" cy="44" r="${radius}" />
					<circle class="whoami-ring-fg" cx="44" cy="44" r="${radius}"
						style="stroke-dasharray:${circumference.toFixed(2)};stroke-dashoffset:${dashOffset}" />
				</svg>
				<div class="whoami-ring-center">
					<strong class="whoami-ring-grade">${escapeHtml(stats.grade)}</strong>
					<span class="whoami-ring-score num">${stats.score}</span>
				</div>
			</div>
			<div class="whoami-grade-meta">
				<div class="whoami-grade-title">${escapeHtml(stats.grade)} · ${escapeHtml(isEn ? stats.gradeDescEn : stats.gradeDescZh)}<span class="whoami-grade-count">${isEn ? " (" : "（"}${stats.exposedCount} ${isEn ? `of ${stats.activeCount} scored exposed` : `处扣分暴露 / ${stats.activeCount} 项已计分`}${stats.pendingCount ? (isEn ? ` · ${stats.pendingCount} pending` : ` · ${stats.pendingCount} 项待检`) : ""}${isEn ? ")" : "）"}</span></div>
				<div class="whoami-grade-sub">${state.whoamiMode === "privacy" ? (isEn ? "Ad & Tracker View: cross-site fingerprint & address exposure" : "广告追踪视角：跨站重识别指纹与真实地址暴露面") : (isEn ? "Risk Engine View: native local human vs proxy & mismatch clues" : "网站风控视角：当地原生真人 vs 代理中转与环境矛盾")}</div>
				<div class="whoami-grade-scale">${isEn ? "Scale: S ≥95 (Native) · A 82–94 · B 68–81 · C 52–67 · D <52" : "档位标尺：S ≥95 (当地真人) · A 82–94 · B 68–81 · C 52–67 · D <52"}</div>
				<div class="whoami-status-strip">${barsHtml}</div>
			</div>
		</div>
		${fixHtml}
		<div class="whoami-checklist">
			${stats.checks
				.map((c) => {
					const rawTarget = WHOAMI_CHECK_ROUTES[c.id];
					const target = rawTarget ? { route: rawTarget.route, param: rawTarget.param === "__EXIT_IP__" ? report.exitIp || "" : rawTarget.param } : null;
					const mutedCls = c.active ? "" : " is-muted-mode";
					const isMild = c.failed && (c.severity === "low" || c.weight <= 6);
					const rowStateCls = c.pending ? "is-pending" : c.failed ? (isMild ? "is-warn" : "is-fail") : "is-pass";
					const markSymbol = c.pending ? "…" : !c.failed ? "✓" : isMild ? "~" : "!";
					const penaltyTag =
						c.active && c.failed && c.weight > 0
							? `<span class="whoami-penalty-pill ${isMild ? "is-warn" : "is-fail"} num">-${c.weight}</span>`
							: "";
					const otherPen = state.whoamiMode === "privacy" ? c.disguisePenalty : c.privacyPenalty;
					const otherDimLabel = state.whoamiMode === "privacy"
						? (isEn ? "Scores in Authenticity" : "计入真人可信度")
						: (isEn ? "Scores in Anti-Tracking" : "计入抗追踪隐私");
					const crossDimTag = c.failed && otherPen > 0 ? `${otherDimLabel} (-${otherPen})` : otherDimLabel;
					const mutedTip = !c.active
						? crossDimTag
						: isEn
							? "Open detailed check"
							: "点击前往对应检测模块排查";
					const tagOpen = target
						? `<button type="button" class="whoami-check-row ${rowStateCls}${mutedCls} is-clickable" data-whoami-route="${target.route}" data-whoami-param="${target.param}" title="${escapeHtml(mutedTip)}">`
						: `<div class="whoami-check-row ${rowStateCls}${mutedCls}" title="${escapeHtml(mutedTip)}">`;
					const tagClose = target ? `</button>` : `</div>`;
					const rightTags = `${penaltyTag}${!c.active ? `<span class="whoami-muted-tag">${escapeHtml(crossDimTag)}</span>` : target ? `<span class="whoami-check-link">${isEn ? "Check ↗" : "直达排查 ↗"}</span>` : ""}`;
					return `
						${tagOpen}
							<span class="whoami-check-mark">${markSymbol}</span>
							<div class="whoami-check-main">
								<div class="whoami-check-name">
									<span>${escapeHtml(isEn ? c.nameEn : c.nameZh)}</span>
									${rightTags ? `<span class="whoami-check-right">${rightTags}</span>` : ""}
								</div>
								<div class="card-subtitle">${escapeHtml(isEn ? c.detailEn : c.detailZh)}</div>
							</div>
						${tagClose}
					`;
				})
				.join("")}
		</div>
		${protoHtml}
	`;
}

function renderWhoamiSimResults() {
	const box = document.getElementById("whoami-sim-results");
	const report = state.whoamiReport;
	if (!box || !report) return;

	const isEn = getLang() === "en";
	const sim = evaluateTargetSimulation(report, state.whoamiSimCountry, state);
	box.innerHTML = sim.items
		.map((it, idx) => {
			const tier = it.tier || (it.ok ? "ok" : "bad");
			const valFlag = idx === 0 && report.exitCountry ? renderCountryFlagSvg(report.exitCountry) : "";
			const expFlag = idx === 0 && tier !== "ok" && sim.cc ? renderCountryFlagSvg(sim.cc) : "";
			const badgeHtml =
				tier === "ok"
					? `<span class="status-chip good">${isEn ? "✓ Aligned" : "✓ 与目标一致"}</span>`
					: tier === "warn"
						? `<span class="status-chip warn">${escapeHtml(isEn ? it.hintEn || it.expected : it.hintZh || it.expected)}</span>`
						: `<span class="status-chip danger">→ ${expFlag}${escapeHtml(isEn ? it.expectedEn || it.expected : it.expected)}</span>`;
			const chipCls = tier === "ok" ? "is-ok" : tier === "warn" ? "is-warn" : "is-bad";
			return `
			<div class="whoami-sim-chip ${chipCls}">
				<span class="whoami-sim-k">${escapeHtml(isEn ? it.labelEn : it.labelZh)}</span>
				<span class="whoami-sim-v mono">${valFlag}${escapeHtml(isEn ? it.currentEn || it.current : it.current)}</span>
				${badgeHtml}
			</div>
		`;
		})
		.join("");
}

function renderWhoamiView() {
	const report = state.whoamiReport;
	if (!report) return;
	const isEn = getLang() === "en";

	const metaPill = document.getElementById("whoami-meta-pill");
	if (metaPill) metaPill.textContent = isEn ? `${report.totalItems} detail items · 17-item checklist · no permission` : `${report.totalItems} 项明细 · 17 项清单计分 · 无需授权`;

	const stats = evaluateDisguiseScore(report.checks, "disguise");
	const badges = buildPersonaBadges(report, stats, isEn);
	const story = buildWhoamiStory(report, stats, isEn);

	const narrativeEl = document.getElementById("whoami-narrative-card");
	if (narrativeEl) {
		const openrtbJson = JSON.stringify(buildOpenRtbPreview(report, state), null, 2);
		const fpDot = formatHashDot(report.fingerprintId);
		const hwDot = formatHashDot(report.crossHwHash);

		narrativeEl.innerHTML = `
			<div class="whoami-eb-row">
				<span class="whoami-eyebrow">
					<i aria-hidden="true"></i>
					<span>${escapeHtml(story.eyebrowText)}</span>
				</span>
				<button type="button" class="mono whoami-fp-id" data-copy-val="${escapeHtml(report.fingerprintId)}" data-copy-label="Fingerprint ID" title="${isEn ? "Click to copy Fingerprint ID" : "点击复制综合浏览器指纹 ID"}">
					<span>FP: ${escapeHtml(fpDot)}</span>
					<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
				</button>
			</div>

			<h1 class="whoami-hero-h1">${isEn ? "How Websites See You" : "网站眼里的你"}</h1>

			<div class="whoami-story">
				${story.paragraphs.map((p) => `<p>${p}</p>`).join("")}
			</div>

			<div class="whoami-labels-wrap">
				<span class="whoami-labels-cap">${isEn ? "Sites label you as" : "网站会给你贴上"}</span>
				<div class="whoami-labels-row">
					${badges
						.map(
							(b) => `
						<span class="whoami-persona-pill tone-${b.tone}">
							${b.flagCc ? renderCountryFlagSvg(b.flagCc) : getPersonaBadgeIcon(b.icon)}
							<span>${escapeHtml(b.label)}</span>
						</span>
					`,
						)
						.join("")}
				</div>
			</div>

			<div class="whoami-action-row">
				<a href="#/ai" data-route="/ai" class="whoami-jump-pill">
					<span>${isEn ? "Can this exit unlock Claude / ChatGPT / Gemini? ↗" : "这个出口能稳用 Claude / ChatGPT / Gemini 吗？↗"}</span>
				</a>
			</div>

			<div class="whoami-idc">
				<div class="whoami-fp-art" aria-hidden="true">
					<svg width="54" height="54" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
						<path d="M2 12C2 6.5 6.5 2 12 2a10 10 0 0 1 8 4"/>
						<path d="M5 19.5C5.5 18 6 15 6 12c0-.7.12-1.37.34-2"/>
						<path d="M17.29 21.02c.12-.6.43-2.3.5-3.02"/>
						<path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4"/>
						<path d="M8.65 22c.21-.66.45-1.32.57-2"/>
						<path d="M14 13.12c0 2.38 0 6.38-1 8.88"/>
						<path d="M2 16h.01"/>
						<path d="M21.8 16c.2-2 .131-5.354 0-6"/>
						<path d="M9 6.8a6 6 0 0 1 9 5.2c0 .47 0 1.17-.02 2"/>
					</svg>
				</div>
				<div class="whoami-idc-meta">
					<div class="whoami-idc-pair">
						<button type="button" class="whoami-idc-btn" data-copy-val="${escapeHtml(report.fingerprintId)}" data-copy-label="Browser Fingerprint">
							<span class="whoami-id-k">${isEn ? "Browser Fingerprint ID" : "浏览器指纹 ID（点击复制）"}</span>
							<strong class="whoami-idc-val mono">${escapeHtml(fpDot)}</strong>
						</button>
						<button type="button" class="whoami-idc-btn" data-copy-val="${escapeHtml(report.crossHwHash)}" data-copy-label="Cross-Browser Hardware ID">
							<span class="whoami-id-k">${isEn ? "Cross-Browser HW ID" : "跨浏览器硬件锚点"}</span>
							<strong class="whoami-idc-val mono">${escapeHtml(hwDot)}</strong>
						</button>
					</div>
					<div class="whoami-id-sub">
						${isEn
							? `Canvas ${escapeHtml(report.canvas.hash)} · Audio ${escapeHtml(report.audio.hash)} · ${report.fonts.count} Fonts — remembered even if you clear cookies.`
							: `Canvas ${escapeHtml(report.canvas.hash)} · Audio ${escapeHtml(report.audio.hash)} · ${report.fonts.count} 款字体 — 清空 Cookie 跨站依旧能串联识别。`}
					</div>
				</div>
			</div>

			<details class="whoami-rtb-details">
				<summary>
					<span class="whoami-term-dots" aria-hidden="true"><i></i><i></i><i></i></span>
					<span>${isEn ? "OpenRTB Real-Time Ad Bidding Payload (JSON)" : "广告交易平台 (OpenRTB) 收到的竞价画像 JSON"}</span>
				</summary>
				<pre class="whoami-rtb-pre mono">${escapeHtml(openrtbJson)}</pre>
			</details>
		`;
	}

	renderWhoamiDisguisePanel();
	renderWhoamiSimResults();

	const grid = document.getElementById("whoami-groups-grid");
	if (grid) {
		grid.innerHTML = report.groups
			.map((g) => {
				const meta = WHOAMI_GROUP_META[g.id] || { accent: "olive", svg: "" };
				return `
				<div class="content-card accent-${meta.accent} whoami-group-card">
					<div class="card-header">
						<div class="card-title-group">
							<span class="whoami-group-icon tone-${meta.accent}">${meta.svg}</span>
							<h3 class="card-title">${escapeHtml(isEn ? g.titleEn : g.titleZh)}</h3>
						</div>
						<span class="card-pill tone-${meta.accent} num">${g.items.length}</span>
					</div>
					<div class="whoami-items-list">
						${g.items
							.map((it) => {
								const rarityCls = it.rarity === "独一份" ? "danger" : it.rarity === "少见" ? "warn" : "neutral";
								return `
									<div class="whoami-item-row">
										<div class="whoami-item-left">
											<span class="whoami-item-name">${escapeHtml(isEn ? it.nameEn || it.name : it.name)}</span>
											<span class="status-chip ${rarityCls}">${escapeHtml(isEn ? it.rarityEn || it.rarity : it.rarity)}</span>
										</div>
										<div class="whoami-item-mid">
											<div class="whoami-item-val mono">${it.prefixHtml || ""}${escapeHtml(String((isEn ? it.valEn || it.val : it.val) || "-"))}</div>
											${(isEn ? it.subEn || it.sub : it.sub) ? `<div class="card-subtitle">${escapeHtml(isEn ? it.subEn || it.sub : it.sub)}</div>` : ""}
										</div>
										<span class="whoami-src-pill mono">${escapeHtml(it.src)}</span>
									</div>
								`;
							})
							.join("")}
					</div>
				</div>
			`;
			})
			.join("");
	}
}

/* ==========================================================================
   十三、VIEW 13：全球多节点路由追踪 (#/trace) — Globalping MTR
   ========================================================================== */
async function initTraceSection() {
	renderTraceProbeSummary();
	loadLeaflet().then(() => { state.traceMapHandle = mountTraceLeafletMap("trace-leaflet-map", state.traceResult); }).catch(() => {});
	const quota = await fetchGlobalpingLimits();
	if (quota) {
		state.traceQuota = quota;
		const pill = document.getElementById("trace-quota-pill");
		if (pill) pill.textContent = getLang() === "en" ? `Globalping: ${quota.remaining}/${quota.limit} left this hour` : `Globalping 剩余 ${quota.remaining}/${quota.limit} 次/小时`;
	}
}

function renderTraceProbeSummary() {
	const el = document.getElementById("trace-probe-summary");
	if (!el || !state.traceSelectedProbe) return;
	const p = state.traceSelectedProbe;
	const cleanLabel = String((getLang() === "en" ? p.labelEn || p.labelZh : p.labelZh) || `${p.city} (${p.country}) · AS${p.asn || "-"}`)
		.replace(/^[\u{1F1E6}-\u{1F1FF}]{2}\s*/u, "")
		.replace(new RegExp(`^${p.country}\\s+`, "i"), "");
	el.innerHTML = `${renderCountryFlagSvg(p.country)}${escapeHtml(cleanLabel)}`;
}

function renderTraceProbeDrawerList() {
	const box = document.getElementById("trace-probe-list");
	if (!box) return;
	const q = state.traceProbeQuery;
	const f = state.traceProbeFilter;

	const apacCountries = new Set(["CN", "HK", "TW", "JP", "SG", "KR", "MY", "TH", "VN", "AU"]);
	const usCountries = new Set(["US", "CA"]);
	const euCountries = new Set(["DE", "GB", "FR", "NL", "FI", "CH", "SE", "IT", "ES", "PL"]);

	const curatedItems = CURATED_TRACE_PROBES.map((p) => ({
		...p,
		searchKey: `${p.country} ${p.city} ${p.labelZh} ${p.labelEn}`.toLowerCase(),
	}));

	const remoteItems = (state.traceProbesList || [])
		.map((p) => {
			const cc = p.location?.country || "";
			const city = p.location?.city || "-";
			const asn = p.location?.asn || "";
			const net = p.location?.network || "-";
			return {
				id: `gp-${cc}-${city}-${asn}`,
				country: cc,
				city,
				asn,
				network: net,
				labelZh: `${cc} ${city} · ${net} (${asn ? `AS${asn}` : "-"})`,
				location: { country: cc, city, ...(asn ? { asn } : {}) },
				searchKey: `${cc} ${city} ${net} as${asn}`.toLowerCase(),
			};
		})
		.filter((item) => {
			if (f === "region" && !apacCountries.has(item.country)) return false;
			if (f === "us" && !usCountries.has(item.country)) return false;
			if (f === "eu" && !euCountries.has(item.country)) return false;
			if (q && !item.searchKey.includes(q)) return false;
			return true;
		})
		.slice(0, 36);

	const finalList = q || f !== "all" ? [...curatedItems.filter((c) => !q || c.searchKey.includes(q)), ...remoteItems] : [...curatedItems, ...remoteItems.slice(0, 18)];
	if (!finalList.length) {
		box.innerHTML = `<div class="card-subtitle">${getLang() === "en" ? "No online probe matches; try another keyword" : "未匹配到在线探针，请更换关键词"}</div>`;
		return;
	}

	box.innerHTML = finalList
		.map((p, idx) => {
			const cleanLabel = String((getLang() === "en" ? p.labelEn || p.labelZh : p.labelZh) || "")
				.replace(/^[\u{1F1E6}-\u{1F1FF}]{2}\s*/u, "")
				.replace(new RegExp(`^${p.country}\\s+`, "i"), "");
			return `
			<button type="button" class="trace-probe-option${state.traceSelectedProbe?.id === p.id ? " is-active" : ""}" data-pick-probe="${idx}">
				<span>${renderCountryFlagSvg(p.country)}${escapeHtml(cleanLabel)}</span>
			</button>
		`;
		})
		.join("");

	box.querySelectorAll("[data-pick-probe]").forEach((btn) => {
		btn.addEventListener("click", () => {
			const picked = finalList[Number(btn.dataset.pickProbe)];
			if (!picked) return;
			state.traceSelectedProbe = picked;
			renderTraceProbeSummary();
			const drawer = document.getElementById("trace-probe-drawer");
			if (drawer) drawer.hidden = true;
		});
	});
}

function renderTraceView() {
	const isEn = getLang() === "en";
	const data = state.traceResult;
	const resCard = document.getElementById("trace-result-card");
	if (!data || !resCard) return;

	resCard.hidden = false;
	const titleEl = document.getElementById("trace-result-title");
	const subEl = document.getElementById("trace-result-sub");
	if (titleEl) titleEl.textContent = `${data.probe.city} (${data.probe.country}) → ${data.target}`;
	if (subEl) subEl.textContent = `${data.probe.asn} (${data.probe.network}) · Measurement #${data.measurementId}`;

	const barEl = document.getElementById("trace-summary-bar");
	if (barEl) {
		const badges = (data.routeBadges || [])
			.map((b) => `<span class="status-chip ${b.tone}">${escapeHtml(isEn ? b.labelEn || b.label : b.label)}</span>`)
			.join("");
		barEl.innerHTML = `
			<div class="trace-metrics-strip">
				<span class="trace-metric-pill">${isEn ? "Hops" : "总跳数"} <strong class="num">${data.summary.hopCount}</strong></span>
				<span class="trace-metric-pill">${isEn ? "Final RTT" : "终跳延迟"} <strong class="num">${data.summary.finalRtt ?? "-"} ms</strong></span>
				<span class="trace-metric-pill">${isEn ? "Loss" : "丢包率"} <strong class="num">${data.summary.finalLoss}%</strong></span>
				<span class="trace-metric-pill">${isEn ? "Jitter" : "抖动"} <strong class="num">${data.summary.finalJitter !== null ? `±${data.summary.finalJitter} ms` : "-"}</strong></span>
			</div>
			${badges ? `<div class="trace-route-badges">${badges}</div>` : ""}
		`;
	}

	const bodyEl = document.getElementById("trace-timeline-body");
	if (bodyEl) {
		const lanHtml = data.leadingLanHops?.length
			? `<div class="trace-lan-folded">${isEn ? `${data.leadingLanHops.length} probe-local LAN hop(s) folded` : `探针自身内网前置跳 (${data.leadingLanHops.length} 跳) 已自动折叠`}</div>`
			: "";

		const groupsHtml = (data.groups || [])
			.map((g) => {
				const maxD = g.maxDelta || 0;
				const barW = Math.min(100, Math.max(6, Math.round((maxD / 120) * 100)));
				const deltaTone = maxD > 60 ? "bad" : maxD > 20 ? "warn" : "good";
				return `
					<div class="trace-asn-group">
						<div class="trace-asn-head">
							<div class="trace-asn-left">
								<span class="colo-pill">${g.asnNum ? `AS${g.asnNum}` : "TIMEOUT"}</span>
								<strong>${escapeHtml(isEn ? g.orgEn || g.org : g.org)}</strong>
								${g.backbone ? `<span class="status-chip ${g.backbone.tone}">${escapeHtml(isEn ? g.backbone.labelEn || g.backbone.label : g.backbone.label)}</span>` : ""}
							</div>
							<div class="trace-asn-right">
								<div class="trace-delta-track"><div class="trace-delta-fill ${deltaTone}" style="width:${barW}%"></div></div>
								<span class="num">+${maxD} ms</span>
							</div>
						</div>
						<div class="trace-hop-rows">
							${g.items
								.map((h) => {
									const geoHintText = isEn ? h.geoHintEn || h.geoHint : h.geoHint;
									const geoHintHtml = geoHintText ? `<div class="trace-geo-hint">${escapeHtml(geoHintText)}</div>` : "";
									if (h.timeout) {
										return `
											<div class="trace-hop-row is-timeout">
												<span class="trace-hop-num mono">#${h.hop}</span>
												<span class="trace-hop-ip mono">*</span>
												<span class="trace-hop-host card-subtitle">${isEn ? "Hop does not reply to probes (100% loss)" : "节点不回应探测包 (Loss 100%)"}</span>
												<span class="latency-badge bad">${escapeHtml(t("timeout"))}</span>
											</div>
										`;
									}
									const rttCls = h.avg !== null && h.avg < 60 ? "good" : h.avg !== null && h.avg < 160 ? "warn" : "bad";
									const locStr = [h.countryCode, h.city].filter(Boolean).join(" · ") || "-";
									return `
										<div class="trace-hop-item-wrap">
											${geoHintHtml}
											<div class="trace-hop-row">
												<span class="trace-hop-num mono">#${h.hop}</span>
												<button type="button" class="trace-hop-ip-btn mono" data-trace-inspect-ip="${escapeHtml(h.ip)}" title="${isEn ? "Run an NQ IP check on this hop" : "点击对该跳点做 NQ IP 体检"}">${escapeHtml(h.ip)}</button>
												<span class="trace-hop-host">
													<span class="mono">${escapeHtml(h.hostname && h.hostname !== h.ip ? h.hostname : "")}</span>
													<span>${h.countryCode ? renderRegionHtml(h.countryCode, locStr, false) : escapeHtml(locStr)}</span>
												</span>
												<span class="trace-hop-stats">
													${h.loss > 0 ? `<span class="status-chip warn">Loss ${h.loss}%</span>` : ""}
													<span class="latency-badge ${rttCls}">${h.avg !== null ? `${h.avg} ms` : "-"}</span>
												</span>
											</div>
										</div>
									`;
								})
								.join("")}
						</div>
					</div>
				`;
			})
			.join("");

		bodyEl.innerHTML = `${lanHtml}${groupsHtml}`;
		bodyEl.querySelectorAll("[data-trace-inspect-ip]").forEach((btn) => {
			btn.addEventListener("click", () => {
				const ip = btn.dataset.traceInspectIp;
				if (ip) navigateTo("/ip", ip, true);
			});
		});
	}

	loadLeaflet().then(() => { state.traceMapHandle = mountTraceLeafletMap("trace-leaflet-map", data); }).catch(() => {});
}

async function startTraceAction() {
	if (state.traceRunning) return;
	const targetInput = document.getElementById("trace-target-input");
	const startBtn = document.getElementById("btn-trace-start");
	const resCard = document.getElementById("trace-result-card");
	const bodyEl = document.getElementById("trace-timeline-body");
	const proto = document.getElementById("trace-proto-select")?.value || "ICMP";
	const packets = Number(document.getElementById("trace-packets-select")?.value || 3);
	const target = targetInput?.value.trim() || "";

	if (!target) {
		showToast(getLang() === "en" ? "Enter a target domain or IP" : "请输入目标域名或 IP");
		return;
	}

	state.traceRunning = true;
	if (startBtn) {
		startBtn.disabled = true;
		startBtn.textContent = t("traceRunningBtn");
	}
	if (resCard) resCard.hidden = false;
	if (bodyEl) bodyEl.innerHTML = `<div class="is-loading-pulse">${getLang() === "en" ? "Dispatching a Globalping probe to trace" : "正在调度 Globalping 节点追踪"} ${escapeHtml(target)}...</div>`;

	try {
		const res = await runGlobalpingMtr({
			target,
			location: state.traceSelectedProbe?.location || { country: "SG" },
			protocol: proto,
			packets,
			onProgress: (msg) => {
				if (bodyEl) bodyEl.innerHTML = `<div class="is-loading-pulse">${escapeHtml(msg)}</div>`;
			},
		});
		state.traceResult = res;
		renderTraceView();
		fetchGlobalpingLimits().then((q) => {
			if (q) {
				const pill = document.getElementById("trace-quota-pill");
				if (pill) pill.textContent = getLang() === "en" ? `Globalping: ${q.remaining}/${q.limit} left this hour` : `Globalping 剩余 ${q.remaining}/${q.limit} 次/小时`;
			}
		});
	} catch (err) {
		if (bodyEl) {
			bodyEl.innerHTML = `<div class="lookup-result is-error">${escapeHtml(localizeErrorText(err?.message || (getLang() === "en" ? "Trace failed" : "追踪失败"), getLang() === "en"))}</div>`;
		}
	} finally {
		state.traceRunning = false;
		if (startBtn) {
			startBtn.disabled = false;
			startBtn.textContent = t("traceStartBtn");
		}
	}
}

/* VIEW 14：真实地址生成器（#/address） */
function downloadJson(obj, filename) {
	const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json;charset=utf-8" });
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = filename;
	document.body.appendChild(a);
	a.click();
	a.remove();
	URL.revokeObjectURL(url);
}

function renderRealAddressResultPanel() {
	const isEn = getLang() === "en";
	const box = document.getElementById("ra-result");
	if (box) box.innerHTML = renderRealAddressResult(state.realAddressData, isEn);
	const pill = document.getElementById("ra-meta-pill");
	if (pill) {
		pill.textContent = state.realAddressLoading
			? t("raLoading")
			: state.realAddressData?.ok ? (state.realAddressData.target || t("raReady")) : t("raReady");
	}
}

function renderRealAddressHistoryPanel() {
	const box = document.getElementById("ra-history");
	if (box) box.innerHTML = renderRealAddressHistory(state.realAddressHistory, getLang() === "en");
}

function closeAddressPopover() {
	const pop = document.getElementById("ra-address-popover");
	const trig = document.getElementById("ra-address-trigger");
	if (pop) pop.hidden = true;
	if (trig) trig.setAttribute("aria-expanded", "false");
	closeGeoComboLists();
}

function geoComboItems(level) {
	const data = state.geoLocations || {};
	const cc = document.getElementById("ra-country-search")?.dataset.value || "";
	const st = document.getElementById("ra-state-search")?.dataset.value || "";
	if (level === "country") return Object.entries(data).map(([code, v]) => ({ value: code, label: v.n }));
	const entry = data[cc];
	if (level === "state") return (entry?.s || []).map((s) => ({ value: s, label: s }));
	return (st ? (entry?.sc?.[st] || []) : []).map((c) => ({ value: c, label: c }));
}

function renderGeoComboList(level) {
	const input = document.getElementById(`ra-${level}-search`);
	const list = document.getElementById(`ra-${level}-list`);
	if (!input || !list) return;
	const q = (input.value || "").trim().toLowerCase();
	const selected = input.dataset.value || "";
	const filtering = q && q !== selected.toLowerCase();
	const items = geoComboItems(level);
	const filtered = filtering ? items.filter((v) => v.label.toLowerCase().includes(q)) : items;
	if (!filtered.length) {
		list.innerHTML = `<div class="ra-combo-empty">${getLang() === "en" ? "No match" : "无匹配项"}</div>`;
	} else {
		list.innerHTML = filtered.slice(0, 120).map((v) =>
			`<button type="button" class="ra-combo-opt${v.value === selected ? " is-active" : ""}" data-ra-value="${escapeHtml(v.value)}" data-ra-opt="${escapeHtml(v.label)}">${escapeHtml(v.label)}</button>`
		).join("");
	}
	list.hidden = false;
}

function closeGeoComboLists(except = "") {
	for (const level of ["country", "state", "city"]) {
		if (level === except) continue;
		const list = document.getElementById(`ra-${level}-list`);
		if (list) list.hidden = true;
	}
}

function setGeoComboValue(level, value, label) {
	const input = document.getElementById(`ra-${level}-search`);
	if (!input) return;
	input.dataset.value = value || "";
	input.value = label || "";
	closeGeoComboLists();
	if (level === "country") {
		const s = document.getElementById("ra-state-search");
		const c = document.getElementById("ra-city-search");
		if (s) { s.dataset.value = ""; s.value = ""; s.disabled = !value; }
		if (c) { c.dataset.value = ""; c.value = ""; c.disabled = !value; }
		if (value && !state.geoLocations?.[value]?.s) {
			if (s) s.disabled = true;
			loadGeoCountryShard(value).then(() => {
				const cur = document.getElementById("ra-country-search")?.dataset.value || "";
				if (cur === value && s) s.disabled = false;
			});
		}
	} else if (level === "state") {
		const c = document.getElementById("ra-city-search");
		if (c) { c.dataset.value = ""; c.value = ""; c.disabled = !value; }
	}
	updateGeoComboConfirm();
}

function updateGeoComboConfirm() {
	const okBtn = document.getElementById("btn-ra-location-confirm");
	if (!okBtn) return;
	const cc = document.getElementById("ra-country-search")?.dataset.value || "";
	const city = document.getElementById("ra-city-search")?.dataset.value || "";
	okBtn.disabled = !cc || !city;
}

// 地理数据按国家分片：先只下国家索引（<1KB），选国家后再下该国分片
async function loadGeoLocations() {
	if (state.geoLocations) return;
	try {
		const res = await fetch(versionedAsset("/data/geo/index.json"), { cache: "force-cache" });
		if (!res.ok) throw new Error("HTTP " + res.status);
		const index = await res.json();
		state.geoLocations = Object.fromEntries(Object.entries(index).map(([cc, n]) => [cc, { n }]));
		updateGeoComboConfirm();
	} catch (e) {
		showToast((getLang() === "en" ? "Failed to load location options: " : "地理选项加载失败：") + String((e && e.message) || e));
	}
}

async function loadGeoCountryShard(cc) {
	if (!cc || state.geoLocations?.[cc]?.s) return;
	try {
		const res = await fetch(versionedAsset(`/data/geo/${encodeURIComponent(cc)}.json`), { cache: "force-cache" });
		if (!res.ok) throw new Error("HTTP " + res.status);
		state.geoLocations[cc] = await res.json();
	} catch (e) {
		showToast((getLang() === "en" ? "Failed to load location options: " : "地理选项加载失败：") + String((e && e.message) || e));
	}
}

function setRealAddressButtonLoading(loading) {
	const isEn = getLang() === "en";
	const buttons = [
		{ id: "btn-ra-generate", label: t("raGenerate"), loadingLabel: isEn ? "Generating..." : "生成中..." },
		{ id: "btn-ra-generate-address", label: t("raGenerate"), loadingLabel: isEn ? "Generating..." : "生成中..." },
		{ id: "btn-ra-location-confirm", label: t("raConfirm"), loadingLabel: isEn ? "Confirming..." : "确认中..." },
	];
	for (const b of buttons) {
		const el = document.getElementById(b.id);
		if (!el) continue;
		if (loading) {
			if (!el.dataset.raOriginalHtml) el.dataset.raOriginalHtml = el.innerHTML;
			el.classList.add("is-loading");
			el.disabled = true;
			el.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span><span>${escapeHtml(b.loadingLabel)}</span>`;
		} else {
			el.classList.remove("is-loading");
			if (el.dataset.raOriginalHtml) {
				el.innerHTML = el.dataset.raOriginalHtml;
				delete el.dataset.raOriginalHtml;
			}
			el.disabled = b.id === "btn-ra-location-confirm" ? !document.getElementById("ra-city-search")?.dataset.value : false;
		}
	}
}

const REAL_ADDRESS_ANCHORS = new Map();

async function runRealAddressGenerate() {
	if (state.realAddressLoading) return;
	const mode = state.realAddressMode;
	const input = (document.getElementById("ra-input")?.value || "").trim();
	const reqStamp = Date.now();
	state.realAddressLoading = true;
	state.realAddressData = null;
	setRealAddressButtonLoading(true);
	renderRealAddressResultPanel();
	try {
		const qs = new URLSearchParams({ mode, lang: getLang() });
		let anchorTarget = "";
		if (mode === "address") {
			const cc = document.getElementById("ra-country-search")?.dataset.value || "";
			const st = document.getElementById("ra-state-search")?.dataset.value || "";
			const city = document.getElementById("ra-city-search")?.dataset.value || "";
			const countryName = state.geoLocations?.[cc]?.n || cc;
			anchorTarget = [city, st, countryName].filter(Boolean).join("|");
			qs.set("target", anchorTarget);
			if (cc) qs.set("nat", cc);
		} else if (input) {
			qs.set("target", input);
			anchorTarget = input;
		}
		// 首次生成地址后记住街道位置；后续点击在同一片街区附近换新的门牌
		const anchorKey = anchorTarget ? `${mode}|${anchorTarget}` : "";
		const anchor = anchorKey ? REAL_ADDRESS_ANCHORS.get(anchorKey) : null;
		if (anchor) qs.set("near", `${anchor.lat},${anchor.lon}`);
		// 每次点击生成都重新请求，不复用 5 分钟缓存
		qs.set("fresh", "1");
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), 25000);
		let res;
		try {
			res = await fetch("/api/real-address?" + qs.toString(), { signal: controller.signal, cache: "no-store" });
			if (!res.ok) throw new Error("HTTP " + res.status);
			const data = await res.json();
			if (reqStamp < state.realAddressReqStamp) return;
			state.realAddressData = data;
			if (data?.ok) {
				const raInput = document.getElementById("ra-input");
				if (mode === "ip" && raInput && data.target && !input) raInput.value = data.target;
				const anchorPoint = data.address?.point;
				const validPoint = anchorPoint && Number.isFinite(Number(anchorPoint.lat)) && Number.isFinite(Number(anchorPoint.lon))
					? { lat: Number(anchorPoint.lat), lon: Number(anchorPoint.lon) }
					: null;
				const hasHouseNumber = Boolean(String(data.address?.houseNumber || "").trim());
				if (validPoint && hasHouseNumber) {
					if (mode === "address") {
						if (anchorKey && !REAL_ADDRESS_ANCHORS.has(anchorKey)) REAL_ADDRESS_ANCHORS.set(anchorKey, validPoint);
					} else {
						const storeKey = `ip|${input || data.target || ""}`;
						if (storeKey !== "ip|" && !REAL_ADDRESS_ANCHORS.has(storeKey)) REAL_ADDRESS_ANCHORS.set(storeKey, validPoint);
						if (input && data.target && data.target !== input) {
							const resolvedKey = `ip|${data.target}`;
							if (!REAL_ADDRESS_ANCHORS.has(resolvedKey)) REAL_ADDRESS_ANCHORS.set(resolvedKey, validPoint);
						}
					}
				}
				const historyKey = `${data.mode || mode}|${data.target || input || ""}`;
				state.realAddressHistory = [
					data,
					...state.realAddressHistory.filter((item) => `${item.mode || "ip"}|${item.target || ""}` !== historyKey),
				].slice(0, 20);
				saveRealAddressHistory(state.realAddressHistory);
				renderRealAddressHistoryPanel();
			}
		} finally {
			clearTimeout(timer);
		}
	} catch (e) {
		if (reqStamp < state.realAddressReqStamp) return;
		state.realAddressData = { ok: false, error: String((e && e.message) || e) };
	} finally {
		if (reqStamp >= state.realAddressReqStamp) {
			state.realAddressLoading = false;
			setRealAddressButtonLoading(false);
			renderRealAddressResultPanel();
		}
	}
}

/* 启动入口 */
window.addEventListener("DOMContentLoaded", () => {
	initMenus();
	initPrivacyToggles();
	loadBaseline();
	buildStaticSkeletons();
	renderIntelHistoryBar();
	bindStaticClickHandlers();
	initRouter();
	runCoreHomeDiagnostics();
});
