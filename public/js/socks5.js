/**
 * Check Socks5 页面（#/socks5）——前端结构、样式、文案与交互整体对齐参考站 check.socks5.cmliussss.net
 * （参考仓库 cmliu/CF-Workers-CheckSocks5 的 _worker.js 前端源码）
 * 差异：去掉历史记录与出口地图；检测/解析接口指向本站 /api/check-socks5。
 */

import { localizeErrorText, localizeGeoPart } from "./utils.js?v=45b6aa9dce";

let s5RefInited = false;
let s5RefAutoParam = "";
let s5Rerender = null;

export function initSocks5Ref(initialParam = "") {
	if (!s5RefInited) {
		s5RefInited = true;
		const checkBtn = document.getElementById('checkBtn');
		let inputList = document.getElementById('inputList');
		const inputContainer = document.getElementById('inputContainer');
		const batchMode = document.getElementById('batchMode');
		const resultsDiv = document.getElementById('results');
		const progressBar = document.getElementById('progressBar');
		const progressText = document.getElementById('progressText');
		const refRoot = document.getElementById('s5-ref');
		const fieldHint = document.getElementById('fieldHint');
		const modeLabel = document.getElementById('modeLabel');
		const summaryCard = document.getElementById('summaryCard');
		const summaryFlagOverlay = document.getElementById('summaryFlagOverlay');
		const summaryHeadline = document.getElementById('summaryHeadline');
		const summaryDescription = document.getElementById('summaryDescription');
		const summaryBackendBadge = document.getElementById('summaryBackendBadge');
		const statTotal = document.getElementById('statTotal');
		const statSuccess = document.getElementById('statSuccess');
		const statPending = document.getElementById('statPending');
		const statFailed = document.getElementById('statFailed');
		const resultMeta = document.getElementById('resultMeta');
		const resultPill = document.getElementById('resultPill');
		const resultsEmpty = document.getElementById('resultsEmpty');
		const emptyStateTitle = document.getElementById('emptyStateTitle');
		const emptyStateDescription = document.getElementById('emptyStateDescription');
		const resultsFilters = document.getElementById('resultsFilters');
		const filterToggle = document.getElementById('filterToggle');
		const filterPanel = document.getElementById('filterPanel');
		const filterToggleText = document.getElementById('filterToggleText');
		const primaryFilterGroup = document.getElementById('primaryFilterGroup');
		const protocolFilterGroup = document.getElementById('protocolFilterGroup');
		const countryFilterGroup = document.getElementById('countryFilterGroup');
		const exportGroup = document.getElementById('exportGroup');
		const filterEmpty = document.getElementById('filterEmpty');
		// 本页文案随全站语言切换：T(zh, en) 每次调用时读当前语言，rerender 时整页重刷
		const T = (zh, en) => (document.documentElement.lang === 'en' ? en : zh);
		const BASE_MAP_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
		const BASE_MAP_TILE_OPTIONS = {
			maxZoom: 19,
			attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer noopener">OpenStreetMap</a> contributors'
		};

		let map = null;
		let mapLayers = [];
		let redLocationIcon = null;
		let cfLocationIndex = new Map();
		let cfLocationsPromise = null;
		let backendServicePromise = null;
		let mapRenderToken = 0;
		let totalTargets = 0;
		let completedCount = 0;
		let successCount = 0;
		let inputCount = 0;
		let appState = 'idle';
		let activeRun = null;
		const CHECK_CONCURRENCY = 32;
		const RESOLVE_BATCH_SIZE = 50;
		const RESOLVE_BATCH_TIMEOUT_MS = 20000;
		const RESOLVE_BATCH_MAX_ATTEMPTS = 3;
		const RISK_RESULT_FILTERS = [
			{ key: 'verylow', labelZh: '极度纯净', labelEn: 'Ultra clean' },
			{ key: 'low', labelZh: '纯净', labelEn: 'Clean' },
			{ key: 'elevated', labelZh: '轻微风险', labelEn: 'Slight risk' },
			{ key: 'high', labelZh: '高风险', labelEn: 'High risk' },
			{ key: 'critical', labelZh: '极度危险', labelEn: 'Critical' },
			{ key: 'unknown', labelZh: '未知', labelEn: 'Unknown' }
		];
		const PRIMARY_RESULT_FILTERS = [
			{ key: 'all', labelZh: '全部', labelEn: 'All' },
			{ key: 'success', labelZh: '有效', labelEn: 'Valid' },
			{ key: 'failed', labelZh: '失败', labelEn: 'Failed' },
			...RISK_RESULT_FILTERS
		];
		const filterLabel = (filter) => (filter.labelEn ? T(filter.labelZh, filter.labelEn) : filter.label);
		const PROTOCOL_RESULT_FILTERS = [
			{ key: 'socks5', label: 'SOCKS5' },
			{ key: 'http', label: 'HTTP' },
			{ key: 'https', label: 'HTTPS' },
			{ key: 'turn', label: 'TURN' },
			{ key: 'sstp', label: 'SSTP' }
		];
		const EXPORT_CSV_COLUMNS = [
			{ header: 'TYPE', path: 'type' },
			{ header: 'USERNAME', path: 'username' },
			{ header: 'PASSWORD', path: 'password' },
			{ header: 'HOSTNAME', path: 'hostname' },
			{ header: 'PORT', path: 'port' },
			{ header: 'LINK', path: 'link' },
			{ header: 'CONNECT_MS', path: 'responseTime' },
			{ header: 'EXIT_IP', path: 'exit.ip' },
			{ header: 'EXIT_RIR', path: 'exit.rir' },
			{ header: 'EXIT_ELAPSED_MS', path: 'exit.elapsed_ms' },
			{ header: 'EXIT_IS_BOGON', path: 'exit.is_bogon' },
			{ header: 'EXIT_IS_MOBILE', path: 'exit.is_mobile' },
			{ header: 'EXIT_IS_SATELLITE', path: 'exit.is_satellite' },
			{ header: 'EXIT_IS_CRAWLER', path: 'exit.is_crawler' },
			{ header: 'EXIT_IS_DATACENTER', path: 'exit.is_datacenter' },
			{ header: 'EXIT_IS_TOR', path: 'exit.is_tor' },
			{ header: 'EXIT_IS_PROXY', path: 'exit.is_proxy' },
			{ header: 'EXIT_IS_VPN', path: 'exit.is_vpn' },
			{ header: 'EXIT_IS_ABUSER', path: 'exit.is_abuser' },
			{ header: 'EXIT_DATACENTER_NAME', path: 'exit.datacenter.datacenter' },
			{ header: 'EXIT_DATACENTER_DOMAIN', path: 'exit.datacenter.domain' },
			{ header: 'EXIT_DATACENTER_NETWORK', path: 'exit.datacenter.network' },
			{ header: 'EXIT_COMPANY_NAME', path: 'exit.company.name' },
			{ header: 'EXIT_COMPANY_ABUSER_SCORE', path: 'exit.company.abuser_score' },
			{ header: 'EXIT_COMPANY_DOMAIN', path: 'exit.company.domain' },
			{ header: 'EXIT_COMPANY_TYPE', path: 'exit.company.type' },
			{ header: 'EXIT_COMPANY_NETWORK', path: 'exit.company.network' },
			{ header: 'EXIT_COMPANY_WHOIS', path: 'exit.company.whois' },
			{ header: 'EXIT_ASN', path: 'exit.asn' },
			{ header: 'EXIT_ASN_ABUSER_SCORE', path: 'exit.asnInfo.abuser_score' },
			{ header: 'EXIT_ASN_ROUTE', path: 'exit.asnInfo.route' },
			{ header: 'EXIT_ASN_DESCR', path: 'exit.asnInfo.descr' },
			{ header: 'EXIT_ASN_COUNTRY', path: 'exit.asnInfo.country' },
			{ header: 'EXIT_ASN_ACTIVE', path: 'exit.asnInfo.active' },
			{ header: 'EXIT_ASN_ORG', path: 'exit.asnInfo.org' },
			{ header: 'EXIT_ASN_DOMAIN', path: 'exit.asnInfo.domain' },
			{ header: 'EXIT_ASN_ABUSE', path: 'exit.asnInfo.abuse' },
			{ header: 'EXIT_ASN_TYPE', path: 'exit.asnInfo.type' },
			{ header: 'EXIT_ASN_UPDATED', path: 'exit.asnInfo.updated' },
			{ header: 'EXIT_ASN_RIR', path: 'exit.asnInfo.rir' },
			{ header: 'EXIT_ASN_WHOIS', path: 'exit.asnInfo.whois' },
			{ header: 'EXIT_LOCATION_IS_EU_MEMBER', path: 'exit.location.is_eu_member' },
			{ header: 'EXIT_LOCATION_CALLING_CODE', path: 'exit.location.calling_code' },
			{ header: 'EXIT_LOCATION_CURRENCY_CODE', path: 'exit.location.currency_code' },
			{ header: 'EXIT_LOCATION_CONTINENT', path: 'exit.location.continent' },
			{ header: 'EXIT_LOCATION_COUNTRY', path: 'exit.location.country' },
			{ header: 'EXIT_LOCATION_COUNTRY_CODE', path: 'exit.location.country_code' },
			{ header: 'EXIT_LOCATION_STATE', path: 'exit.location.state' },
			{ header: 'EXIT_LOCATION_CITY', path: 'exit.location.city' },
			{ header: 'EXIT_LOCATION_LATITUDE', path: 'exit.location.latitude' },
			{ header: 'EXIT_LOCATION_LONGITUDE', path: 'exit.location.longitude' },
			{ header: 'EXIT_LOCATION_ZIP', path: 'exit.location.zip' },
			{ header: 'EXIT_LOCATION_TIMEZONE', path: 'exit.location.timezone' },
			{ header: 'EXIT_LOCATION_LOCAL_TIME', path: 'exit.location.local_time' },
			{ header: 'EXIT_LOCATION_LOCAL_TIME_UNIX', path: 'exit.location.local_time_unix' },
			{ header: 'EXIT_LOCATION_IS_DST', path: 'exit.location.is_dst' }
		];
		let resultRecords = [];
		let activePrimaryFilter = 'all';
		let activeProtocolFilters = getDefaultProtocolFilters();
		let protocolFilterCounts = getDefaultProtocolFilterCounts();
		let activeCountryFilter = 'all';
		let isFilterPanelExpanded = false;
		let isCreatingResultBatch = false;
		let exportToastTimer = null;

		// 全站强制浅色，SOCKS5 页跟随，不再有自己的主题切换
		if (refRoot) {
			refRoot.dataset.theme = 'light';
			refRoot.style.colorScheme = 'light';
		}

		function initMap() {
			if (map) return;
			map = L.map('global-map', {
				zoomControl: false,
				attributionControl: true
			}).setView([20, 0], 2);
			map.attributionControl.setPrefix(false);
			// OpenStreetMap provides broader global coverage than AMap for international checks.
			L.tileLayer(BASE_MAP_TILE_URL, BASE_MAP_TILE_OPTIONS).addTo(map);
		}

		function getRedLocationIcon() {
			if (!redLocationIcon) {
				redLocationIcon = L.divIcon({
					className: 'red-location-marker',
					html: '<span class="red-location-pin" aria-hidden="true"></span>',
					iconSize: [32, 40],
					iconAnchor: [16, 38],
					popupAnchor: [0, -34]
				});
			}
			return redLocationIcon;
		}

		function normalizeColoCode(value) {
			const code = String(value || '').trim().toUpperCase();
			return /^[A-Z0-9]{3,4}$/.test(code) ? code : '';
		}

		function isValidCoordinatePair(value) {
			return Array.isArray(value)
				&& value.length === 2
				&& value.every(function (entry) { return Number.isFinite(entry); })
				&& Math.abs(value[0]) <= 90
				&& Math.abs(value[1]) <= 180;
		}

		function parseCoordinatePair(value) {
			if (typeof value === 'string') {
				const parts = value.split(',').map(function (entry) {
					return Number(entry.trim());
				});
				return isValidCoordinatePair(parts) ? parts : null;
			}

			if (Array.isArray(value)) {
				const parts = value.map(function (entry) {
					return Number(entry);
				});
				return isValidCoordinatePair(parts) ? parts : null;
			}

			return null;
		}

		async function loadCfLocations() {
			if (cfLocationsPromise) {
				return cfLocationsPromise;
			}

			cfLocationsPromise = fetch('/api/check-socks5?action=locations')
				.then(function (response) {
					if (!response.ok) {
						throw new Error('Failed to load /locations: ' + response.status);
					}
					return response.json();
				})
				.then(function (payload) {
					if (payload && payload.ok === false) throw new Error(payload.error || 'locations failed');
					const nextIndex = new Map();
					if (Array.isArray(payload)) {
						payload.forEach(function (entry) {
							const code = normalizeColoCode(entry?.iata);
							const lat = Number(entry?.lat);
							const lon = Number(entry?.lon);
							if (!code || !Number.isFinite(lat) || !Number.isFinite(lon)) {
								return;
							}
							nextIndex.set(code, {
								code: code,
								lat: lat,
								lon: lon,
								city: String(entry?.city || '').trim(),
								region: String(entry?.region || '').trim(),
								country: String(entry?.cca2 || '').trim()
							});
						});
					}
					cfLocationIndex = nextIndex;
					return nextIndex;
				})
				.catch(function (error) {
					console.error('Failed to preload Cloudflare locations', error);
					return cfLocationIndex;
				});

			return cfLocationsPromise;
		}

		function getCfLocation(coloCode) {
			const normalizedCode = normalizeColoCode(coloCode);
			if (!normalizedCode) {
				return null;
			}

			const location = cfLocationIndex.get(normalizedCode);
			return location ? {
				code: location.code,
				lat: location.lat,
				lon: location.lon,
				city: location.city,
				region: location.region,
				country: location.country
			} : null;
		}

		function setSummaryBackendStatus(text, state, titleText) {
			if (!summaryBackendBadge) return;
			summaryBackendBadge.innerText = text;
			summaryBackendBadge.className = 'panel-badge summary-backend-badge state-' + (state || 'loading');
			if (titleText) {
				summaryBackendBadge.title = titleText;
			} else {
				summaryBackendBadge.removeAttribute('title');
			}
		}

		function updateSummaryBackendFlag(flagUrl) {
			if (!summaryCard || !summaryFlagOverlay) return;

			if (flagUrl) {
				summaryCard.classList.add('has-backend-flag');
				summaryFlagOverlay.style.backgroundImage = 'url("' + flagUrl + '")';
				return;
			}

			summaryCard.classList.remove('has-backend-flag');
			summaryFlagOverlay.style.backgroundImage = '';
		}

		async function loadBackendServiceInfo() {
			if (backendServicePromise) {
				return backendServicePromise;
			}

			setSummaryBackendStatus(T('验证服务定位中...', 'Locating check service...'), 'loading');

			backendServicePromise = Promise.all([
				loadCfLocations(),
				fetchTextWithTimeout('/api/check-socks5?action=trace', { cache: 'no-store' }, 8000)
			]).then(function (results) {
				const traceResult = results[1];
				const payload = parseTracePayload(traceResult?.payload);

				if (!traceResult?.response?.ok) {
					throw new Error('Failed to load backend trace: ' + traceResult?.response?.status);
				}

				const coloCode = normalizeColoCode(payload?.colo);
				const cfLocation = getCfLocation(coloCode);
				const countryCode = String(cfLocation?.country || payload?.country || '').trim().toUpperCase();
				const city = String(cfLocation?.city || payload?.city || '').trim();
				const locationLabel = [countryCode, city].filter(Boolean).join(' · ');
				const statusLabel = [countryCode, coloCode].filter(Boolean).join(' · ') || city || T('未知位置', 'Unknown location');
				const titleText = T(
					'当前实际由 Cloudflare ' + (coloCode || '未知') + ' 机房' + (locationLabel ? '（' + locationLabel + '）' : '') + ' 的验证后端发起连通性测试。若被测试对象距离该测试后端过远，可能因网络延迟过高或连接超时而误报为不可用，这并不一定代表该目标在你的实际使用环境中同样不可用。',
					'Checks run from the Cloudflare ' + (coloCode || 'unknown') + ' colo' + (locationLabel ? ' (' + locationLabel + ')' : '') + '. If the target is far from this backend, high latency or timeouts may falsely report it as unavailable; that does not necessarily mean it is unavailable in your own network.'
				);

				setSummaryBackendStatus(statusLabel + T(' 服务已就绪', ' service ready'), 'ready', titleText);
				updateSummaryBackendFlag(getFlagUrlFromCountryCode(countryCode));

				return {
					colo: coloCode,
					countryCode: countryCode,
					city: city,
					host: String(payload?.h || '').trim(),
					ip: String(payload?.ip || '').trim()
				};
			}).catch(function (error) {
				console.error('Failed to load backend service info', error);
				setSummaryBackendStatus(T('验证服务定位失败', 'Check service location failed'), 'error', localizeErrorText(error?.message || '', document.documentElement.lang === 'en'));
				updateSummaryBackendFlag('');
				return null;
			});

			return backendServicePromise;
		}

		function clearMapLayers() {
			mapLayers.forEach(function (layer) {
				map.removeLayer(layer);
			});
			mapLayers = [];
		}

		function createExitPopup(exitData) {
			const locationText = formatExitLocation(exitData) || 'Location unknown';
			const networkText = formatExitNetwork(exitData) || 'Network unknown';
			const coloCode = normalizeColoCode(exitData?.colo);
			const coloText = coloCode ? '<br>CF Colo: ' + escapeHtml(coloCode) : '';
			return '<div class="map-popup"><b>Exit IP</b><br>'
				+ escapeHtml(exitData?.ip || 'Unknown')
				+ '<br>' + escapeHtml(locationText)
				+ '<br>' + escapeHtml(networkText)
				+ coloText
				+ '</div>';
		}

		function escapeHtml(value) {
			return String(value ?? '').replace(/[&<>"']/g, function (char) {
				return {
					'&': '&amp;',
					'<': '&lt;',
					'>': '&gt;',
					'"': '&quot;',
					"'": '&#39;'
				}[char];
			});
		}

		function joinNonEmptyValues(values, separator) {
			return values
				.map(function (value) {
					return String(value ?? '').trim();
				})
				.filter(Boolean)
				.join(separator || ' / ');
		}

		function formatExitIpType(type) {
			const text = String(type || '').trim();
			if (!text) return T('未知', 'Unknown');
			const mapping = {
				isp: T('住宅', 'Residential'),
				hosting: T('机房', 'Datacenter'),
				education: T('教育', 'Education'),
				government: T('政府', 'Government'),
				business: T('商用', 'Business')
			};
			return mapping[text.toLowerCase()] || text;
		}

		function parseAbuseScore(value) {
			const score = Number.parseFloat(String(value ?? '').trim());
			return Number.isFinite(score) ? score : null;
		}

		function calculateExitRiskScore(exitData) {
			const companyScore = parseAbuseScore(exitData?.company?.abuser_score) || 0;
			const asnScore = parseAbuseScore(exitData?.asnInfo?.abuser_score) || 0;
			const baseScore = ((companyScore + asnScore) / 2) * 5;
			const riskCount = [
				exitData?.is_crawler,
				exitData?.is_proxy,
				exitData?.is_vpn,
				exitData?.is_tor,
				exitData?.is_abuser
			].filter(function (flag) {
				return flag === true;
			}).length;
			let finalScore = baseScore + riskCount * 0.15;
			if (exitData?.is_bogon) finalScore += 1.0;
			return finalScore;
		}

		function getExitRiskMeta(score) {
			if (score === null || score === undefined) {
				return {
					level: '未知',
					className: 'is-info',
					text: T('未知', 'Unknown')
				};
			}

			const percentage = score * 100;
			if (percentage >= 100) return { level: '极度危险', className: 'is-critical', text: percentage.toFixed(2) + '% ' + T('极度危险', 'Critical') };
			if (percentage >= 20) return { level: '高风险', className: 'is-high', text: percentage.toFixed(2) + '% ' + T('高风险', 'High risk') };
			if (percentage >= 5) return { level: '轻微风险', className: 'is-elevated', text: percentage.toFixed(2) + '% ' + T('轻微风险', 'Slight risk') };
			if (percentage >= 0.25) return { level: '纯净', className: 'is-low', text: percentage.toFixed(2) + '% ' + T('纯净', 'Clean') };
			return { level: '极度纯净', className: 'is-verylow', text: percentage.toFixed(2) + '% ' + T('极度纯净', 'Ultra clean') };
		}

		function formatExitRiskText(exitData) {
			return getExitRiskMeta(calculateExitRiskScore(exitData)).text;
		}

		function buildExitRiskBadge(exitData) {
			const riskMeta = getExitRiskMeta(calculateExitRiskScore(exitData));
			return '<span class="exit-risk-badge ' + riskMeta.className + '">' + escapeHtml(riskMeta.text) + '</span>';
		}

		function buildExitStateBadge(flag, tone) {
			const toneClass = flag ? {
				danger: 'is-danger',
				warn: 'is-warn',
				info: 'is-info',
				bonus: 'is-safe'
			}[tone] || 'is-danger' : (tone === 'bonus' ? 'is-neutral' : 'is-safe');
			return '<span class="exit-detail-state ' + toneClass + '">' + (flag ? T('是', 'Yes') : T('否', 'No')) + '</span>';
		}

		function buildExitDetailRow(label, value, allowHtml) {
			const content = allowHtml ? value : escapeHtml(firstNonEmpty(value, T('未知', 'Unknown')));
			return '<div class="exit-detail-item"><span class="exit-detail-label">' + escapeHtml(label) + '</span><span class="exit-detail-value">' + content + '</span></div>';
		}

		function formatExitLocationDetail(exitData) {
			const countryCode = firstNonEmpty(exitData?.countryCode, exitData?.country_code, exitData?.location?.country_code);
			const countryName = firstNonEmpty(
				exitData?.countryName,
				exitData?.location?.country,
				exitData?.country && exitData?.country !== countryCode ? exitData?.country : ''
			);
			const locationPrefix = joinNonEmptyValues([
				countryCode ? '[' + countryCode + ']' : '',
				countryName || exitData?.country
			], ' ');
			const region = firstNonEmpty(exitData?.region, exitData?.location?.state);
			const city = firstNonEmpty(exitData?.city, exitData?.location?.city);
			const area = joinNonEmptyValues([region, city], ' / ');
			return firstNonEmpty(area ? joinNonEmptyValues([locationPrefix, area], ' / ') : locationPrefix, T('未知', 'Unknown'));
		}

		function formatExitTimeDetail(exitData) {
			const timezone = firstNonEmpty(exitData?.timezone, exitData?.location?.timezone);
			const localTime = String(firstNonEmpty(exitData?.location?.local_time)).replace('T', ' ').trim();
			return firstNonEmpty(joinNonEmptyValues([timezone, localTime], ' / '), T('未知', 'Unknown'));
		}

		function formatExitProviderDetail(exitData) {
			const values = [
				exitData?.company?.name,
				exitData?.datacenter?.datacenter,
				exitData?.asOrganization
			].map(function (value) {
				return String(value ?? '').trim();
			}).filter(Boolean);
			const uniqueValues = values.filter(function (value, index) {
				return values.indexOf(value) === index;
			});
			return firstNonEmpty(uniqueValues.join(' / '), T('未知', 'Unknown'));
		}

		function formatExitAsnDetail(exitData) {
			const asn = normalizeAsn(firstNonEmpty(exitData?.asn, exitData?.asnInfo?.asn));
			const route = firstNonEmpty(exitData?.asnInfo?.route);
			const org = firstNonEmpty(exitData?.asnInfo?.org, exitData?.asOrganization);
			return firstNonEmpty(
				joinNonEmptyValues([
					asn ? asn : '',
					route || org
				], ' / '),
				T('未知', 'Unknown')
			);
		}

		function formatExitNetworkRange(exitData) {
			return firstNonEmpty(
				exitData?.company?.network,
				exitData?.datacenter?.network,
				exitData?.asnInfo?.route,
				T('未知', 'Unknown')
			);
		}

		function formatExitTypeDetail(exitData) {
			const rawCompanyType = firstNonEmpty(exitData?.company?.type);
			const rawAsnType = firstNonEmpty(exitData?.asnInfo?.type);
			if (!rawCompanyType && !rawAsnType) return T('未知', 'Unknown');
			const types = [];
			[rawCompanyType, rawAsnType].forEach(function (rawType) {
				const label = rawType ? formatExitIpType(rawType) : '';
				if (label && !types.includes(label)) types.push(label);
			});
			return types.join(' / ') || T('未知', 'Unknown');
		}

		function formatExitRegistryDetail(exitData) {
			return firstNonEmpty(
				joinNonEmptyValues([
					firstNonEmpty(exitData?.rir),
					firstNonEmpty(exitData?.asnInfo?.rir)
				], ' / '),
				T('未知', 'Unknown')
			);
		}

		function renderExitDetailPanel(container, exitData) {
			const basicCard = container.querySelector('.exit-basic-info-card');
			const securityCard = container.querySelector('.exit-security-info-card');
			if (!basicCard || !securityCard) return;

			basicCard.innerHTML =
				'<h4 class="exit-detail-section-title">' + T('基本信息', 'Basic info') + '</h4>' +
				'<div class="exit-detail-list">' +
					buildExitDetailRow(T('地理位置', 'Location'), formatExitLocationDetail(exitData)) +
					buildExitDetailRow(T('时区 / 当地时间', 'Timezone / local time'), formatExitTimeDetail(exitData)) +
					buildExitDetailRow(T('归属 / 机房', 'Provider / datacenter'), formatExitProviderDetail(exitData)) +
					buildExitDetailRow('RIR', formatExitRegistryDetail(exitData)) +
					buildExitDetailRow(T('ASN / 路由', 'ASN / route'), formatExitAsnDetail(exitData)) +
				'</div>';

			securityCard.innerHTML =
				'<h4 class="exit-detail-section-title">' + T('安全检测', 'Security checks') + '</h4>' +
				'<div class="exit-detail-security-grid">' +
					buildExitDetailRow(T('数据中心', 'Datacenter'), buildExitStateBadge(Boolean(exitData?.is_datacenter), 'warn'), true) +
					buildExitDetailRow(T('代理服务器', 'Proxy'), buildExitStateBadge(Boolean(exitData?.is_proxy), 'danger'), true) +
					buildExitDetailRow(T('VPN 连线', 'VPN'), buildExitStateBadge(Boolean(exitData?.is_vpn), 'danger'), true) +
					buildExitDetailRow(T('Tor 网络', 'Tor'), buildExitStateBadge(Boolean(exitData?.is_tor), 'danger'), true) +
					buildExitDetailRow(T('网络爬虫', 'Crawler'), buildExitStateBadge(Boolean(exitData?.is_crawler), 'danger'), true) +
					buildExitDetailRow(T('移动网络', 'Mobile'), buildExitStateBadge(Boolean(exitData?.is_mobile), 'bonus'), true) +
					buildExitDetailRow(T('卫星网络', 'Satellite'), buildExitStateBadge(Boolean(exitData?.is_satellite), 'bonus'), true) +
					buildExitDetailRow(T('已知滥用', 'Known abuser'), buildExitStateBadge(Boolean(exitData?.is_abuser), 'danger'), true) +
					buildExitDetailRow(T('虚假 IP', 'Bogon IP'), buildExitStateBadge(Boolean(exitData?.is_bogon), 'danger'), true) +
				'</div>';
		}

		function getMetaChipIcon(iconName) {
			const icons = {
				prep: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8"></circle><path d="M12 8v4l3 2"></path></svg>',
				location: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s6-4.35 6-10a6 6 0 1 0-12 0c0 5.65 6 10 6 10z"></path><circle cx="12" cy="11" r="2.5"></circle></svg>',
				network: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="6" rx="2"></rect><rect x="3" y="14" width="18" height="6" rx="2"></rect><circle cx="7" cy="7" r="1"></circle><circle cx="7" cy="17" r="1"></circle><path d="M12 10v4"></path></svg>',
				shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 3v5c0 5-3.4 8.74-7 10-3.6-1.26-7-5-7-10V6l7-3z"></path><path d="m9.5 12 1.7 1.7 3.3-3.7"></path></svg>',
				error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="m15 9-6 6"></path><path d="m9 9 6 6"></path></svg>',
				info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 10v5"></path><circle cx="12" cy="7" r="1"></circle></svg>',
				retry: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 5v6h-6"></path><path d="M4 19v-6h6"></path><path d="M7 17a7 7 0 0 0 11-4"></path><path d="M17 7A7 7 0 0 0 6 11"></path></svg>'
			};
			return icons[iconName] || icons.info;
		}

		function buildMetaChip(text, iconName, modifierClass) {
			const className = modifierClass ? 'meta-chip ' + modifierClass : 'meta-chip';
			return '<span class="' + className + '">' + getMetaChipIcon(iconName) + '<span>' + escapeHtml(text) + '</span></span>';
		}

		function buildCopyableTarget(target) {
			const value = String(target || '');
			return '<button class="result-ip copy-target" type="button" data-copy-target="' + escapeHtml(value) + '" title="' + T('点击复制候选目标', 'Click to copy target') + '" aria-label="' + T('复制候选目标 ', 'Copy target ') + escapeHtml(value) + '">' + escapeHtml(value) + '</button>';
		}

		function normalizeBatchInputValue(value) {
			const targets = [];
			normalizeDelimitedTargetText(value).split('\n').forEach(function (line) {
				extractTargetsFromInputLine(line).forEach(function (target) {
					targets.push(target);
				});
			});
			return uniqueTargets(targets).join('\n');
		}

		function normalizeBatchEditingValue(value) {
			return normalizeDelimitedTargetText(value);
		}

		function stripTargetLabel(value) {
			const normalized = normalizeDelimitedTargetText(value);
			const firstLine = normalized.split('\n')[0] || '';
			const targets = extractTargetsFromInputLine(firstLine);
			return targets[0] || normalizeProxyInput(stripInlineComment(firstLine), true);
		}

		function normalizeDelimitedTargetText(value) {
			return String(value ?? '')
				.replace(/\r\n?/g, '\n')
				.replace(/[\uFF0C]/g, ',')
				.replace(/([^\s,\t|]+)[,\t ]+\s*(\d{1,5})(?=\s*(?:$|\n|#|\/\/))/g, function (match, host, port) {
					return isValidPortValue(port) ? host + ':' + normalizePortValue(port) : match;
				})
				.replace(/,/g, '\n')
				.replace(/\t+/g, ' ');
		}

		function stripInlineComment(value) {
			const text = String(value || '').split('#')[0];
			for (let i = 0; i < text.length - 1; i++) {
				if (text[i] === '/' && text[i + 1] === '/' && text[i - 1] !== ':') {
					return text.slice(0, i).trim();
				}
			}
			return text.trim();
		}

		function isValidPortValue(value) {
			const text = String(value || '').trim();
			if (!/^\d{1,5}$/.test(text)) return false;
			const port = Number(text);
			return Number.isInteger(port) && port >= 1 && port <= 65535;
		}

		function normalizePortValue(value) {
			return String(Number(String(value || '').trim()));
		}

		function trimTargetToken(value) {
			return String(value || '')
				.trim()
				.replace(/^[<({'"“‘]+/, '')
				.replace(/[>)\}'"”’。，、；;]+$/g, '');
		}

		function extractTargetsFromInputLine(value) {
			const line = stripInlineComment(String(value || '').replace(/\uFF1A/g, ':'));
			const matches = [];
			const pattern = /[^\s|,，;；]+/g;
			let match;
			while ((match = pattern.exec(line)) !== null) {
				addTargetMatch(line, matches, match.index, match.index + match[0].length, match[0]);
			}

			return matches
				.sort(function (left, right) { return left.index - right.index; })
				.map(function (match) { return match.target; });
		}

		function collectUrlTargetMatches(line, matches) {
			const pattern = /(?:https?|wss?|tcp|tls|socks5?|turn|sstp):\/\/[^\s'"<>|]+/ig;
			let match;
			while ((match = pattern.exec(line)) !== null) {
				addTargetMatch(line, matches, match.index, match.index + match[0].length, match[0]);
			}
		}

		function collectBracketedIPv6TargetMatches(line, matches) {
			const pattern = /\[[0-9a-fA-F:.]+\](?::\d{1,5})?/g;
			let match;
			while ((match = pattern.exec(line)) !== null) {
				addTargetMatch(line, matches, match.index, match.index + match[0].length, match[0]);
			}
		}

		function collectDottedTargetMatches(line, matches) {
			const pattern = /[A-Za-z0-9.-]+(?::\d{1,5})?/g;
			let match;
			while ((match = pattern.exec(line)) !== null) {
				addTargetMatch(line, matches, match.index, match.index + match[0].length, match[0]);
			}
		}

		function collectRawIPv6TargetMatches(line, matches) {
			const pattern = /[^\s|,，;；]+/g;
			let match;
			while ((match = pattern.exec(line)) !== null) {
				const token = trimTargetToken(match[0]);
				const colonMatches = token.match(/:/g) || [];
				if (colonMatches.length < 2 || !isClientRawIPv6(token)) continue;

				const offset = match[0].indexOf(token);
				const index = match.index + Math.max(offset, 0);
				addTargetMatch(line, matches, index, index + token.length, token);
			}
		}

		function addTargetMatch(line, matches, index, end, rawTarget) {
			if (hasTargetRangeOverlap(matches, index, end)) return;

			const target = normalizeExtractedTarget(rawTarget);
			if (!target) return;

			matches.push({ index, end, target });
		}

		function hasTargetRangeOverlap(matches, index, end) {
			return matches.some(function (match) {
				return index < match.end && end > match.index;
			});
		}

		function normalizeExtractedTarget(value) {
			return normalizeProxyInput(value, true);
		}

		function normalizeProxyInput(value, loose) {
			let token = trimTargetToken(stripInlineComment(value).replace(/\uFF1A/g, ':'));
			if (!token) return '';
			while (token.charAt(0) === '/') token = token.slice(1);
			if (!/^(?:socks5|socks|http|https|turn|sstp):\/\//i.test(token)) {
				token = 'socks5://' + token;
			}
			try {
				return parseProxyUrl(token).normalized;
			} catch (error) {
				if (loose) return '';
				throw error;
			}
		}

		function getProxyDefaultPort(scheme) {
			return scheme === 'turn' ? '3478' : (scheme === 'sstp' || scheme === 'https' ? '443' : (scheme === 'http' ? '80' : '1080'));
		}

		function decodeBase64AuthPart(value) {
			const text = String(value || '');
			if (!text || !/^[A-Za-z0-9+/=_-]+$/.test(text)) return '';
			let normalized = text.replace(/-/g, '+').replace(/_/g, '/');
			while (normalized.length % 4) normalized += '=';
			try {
				const decoded = atob(normalized);
				return decoded.includes(':') ? decoded : '';
			} catch (error) {
				return '';
			}
		}

		// socks://<base64>@ip:port：@ 前的串不是 user:pass 时尝试 base64 解码为 user:pass
		function decodeProxyAuth(auth) {
			const text = String(auth || '');
			if (!text) return '';
			const colonIndex = text.indexOf(':');
			if (colonIndex > 0 && colonIndex < text.length - 1) return text;
			const candidate = colonIndex === text.length - 1 ? text.slice(0, -1) : text;
			const decoded = decodeBase64AuthPart(candidate);
			return decoded || text;
		}

		function parseProxyUrl(value) {
			let text = String(value || '').trim();
			const match = text.match(/^(socks5|socks|http|https|turn|sstp):\/\/(.+)$/i);
			if (!match) throw new Error(T('只支持 socks5://（或 socks://）、http://、https://、turn://、sstp:// 代理', 'Only socks5:// (or socks://), http://, https://, turn://, sstp:// proxies are supported'));

			const scheme = match[1].toLowerCase() === 'socks' ? 'socks5' : match[1].toLowerCase();
			const defaultPort = getProxyDefaultPort(scheme);
			// base64 认证串可能包含 '/' 或 '='，先还原成 user:pass 再做 URL 解析
			const rawRest = match[2];
			const rawAt = rawRest.indexOf('@');
			if (rawAt > 0) {
				const rawAuth = rawRest.slice(0, rawAt);
				if (!rawAuth.includes(':')) {
					const decodedAuth = decodeBase64AuthPart(rawAuth);
					if (decodedAuth) text = match[1] + '://' + decodedAuth + rawRest.slice(rawAt);
				}
			}
			try {
				const parsedUrl = new URL(text);
				let host = parsedUrl.hostname || '';
				const port = parsedUrl.port || defaultPort;
				let username = '';
				let password = '';
				try {
					username = decodeURIComponent(parsedUrl.username || '');
					password = decodeURIComponent(parsedUrl.password || '');
				} catch (decodeError) {
					username = parsedUrl.username || '';
					password = parsedUrl.password || '';
				}
				const auth = parsedUrl.username ? decodeProxyAuth(username + ':' + password) : '';
				if (host.indexOf(':') !== -1 && host.charAt(0) !== '[') host = '[' + host + ']';
				return normalizeParsedProxyParts(scheme, auth, host, port);
			} catch (urlError) {
				if (urlError && /只支持|主机名|端口号|Only socks5|hostname|proxy port/i.test(urlError.message || '')) throw urlError;
			}

			const restSource = text.split('://').slice(1).join('://') || match[2];
			const noHash = restSource.split('#')[0].trim();
			let auth = '';
			let hostPort = noHash;
			const at = noHash.lastIndexOf('@');
			if (at !== -1) {
				auth = noHash.slice(0, at);
				hostPort = noHash.slice(at + 1);
			}
			hostPort = hostPort.split('/')[0].split('?')[0].trim();

			auth = decodeProxyAuth(auth);

			let host = hostPort;
			let port = defaultPort;
			if (hostPort.charAt(0) === '[') {
				const close = hostPort.indexOf(']');
				if (close === -1) throw new Error(T('IPv6 地址缺少 ]', 'IPv6 address is missing ]'));
				host = hostPort.slice(0, close + 1);
				if (hostPort.slice(close + 1, close + 2) === ':') port = hostPort.slice(close + 2);
			} else {
				const colonMatches = hostPort.match(/:/g) || [];
				if (colonMatches.length === 1) {
					const index = hostPort.lastIndexOf(':');
					host = hostPort.slice(0, index);
					port = hostPort.slice(index + 1);
				} else if (colonMatches.length > 1) {
					host = '[' + hostPort + ']';
				}
			}

			return normalizeParsedProxyParts(scheme, auth, host, port);
		}

		function normalizeParsedProxyParts(scheme, auth, host, port) {
			let cleanHost = trimTargetToken(host).replace(/^\[|\]$/g, '');
			if (!cleanHost) throw new Error(T('缺少代理主机名', 'Missing proxy hostname'));
			if (!isClientIPv4(cleanHost) && !isClientRawIPv6(cleanHost) && !isClientDomain(cleanHost)) {
				throw new Error(T('代理主机名格式无效', 'Invalid proxy hostname'));
			}
			if (!isValidPortValue(port)) throw new Error(T('代理端口号无效', 'Invalid proxy port'));

			const finalHost = isClientRawIPv6(cleanHost) ? '[' + cleanHost + ']' : cleanHost;
			const normalizedPort = normalizePortValue(port);
			const normalized = scheme + '://' + (auth ? auth + '@' : '') + finalHost + ':' + normalizedPort;
			return {
				scheme: scheme,
				auth: auth,
				host: finalHost,
				hostPlain: cleanHost,
				port: normalizedPort,
				normalized: normalized
			};
		}

		function isIPv4LikeTarget(value) {
			return /^(?:\d{1,3}\.){3}\d{1,3}$/.test(String(value || ''));
		}

		function isPrivateClientIPv4(value) {
			if (!isClientIPv4(value)) return false;

			const parts = String(value || '').split('.').map(function (part) { return Number(part); });
			return parts[0] === 10
				|| parts[0] === 127
				|| parts[0] === 0
				|| (parts[0] === 169 && parts[1] === 254)
				|| (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31)
				|| (parts[0] === 192 && parts[1] === 168);
		}

		function isClientDomain(value) {
			const labels = String(value || '').split('.');
			return labels.length >= 2
				&& /[A-Za-z]/.test(labels[labels.length - 1])
				&& labels.every(function (label) {
					return /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(label);
				});
		}

		function isClientIPv4(value) {
			const parts = String(value || '').split('.');
			return parts.length === 4 && parts.every(function (part) {
				if (!/^\d{1,3}$/.test(part)) return false;
				const num = Number(part);
				return num >= 0 && num <= 255;
			});
		}

		function isClientRawIPv6(value) {
			const text = String(value || '');
			const colonMatches = text.match(/:/g) || [];
			return colonMatches.length >= 2 && /^[0-9a-fA-F:]+$/.test(text);
		}

		function isClientIpAddress(value) {
			const host = String(value || '').replace(/^\[|\]$/g, '');
			return isClientIPv4(host) || isClientRawIPv6(host);
		}

		function getDirectProxyTarget(input) {
			const parsed = parseProxyUrl(input);
			if (parsed.scheme === 'sstp' || parsed.scheme === 'https') return parsed.normalized;
			return isClientIpAddress(parsed.hostPlain) ? parsed.normalized : '';
		}

		function parseResolvedTarget(target) {
			const text = String(target || '').trim();
			if (text.charAt(0) === '[') {
				const close = text.indexOf(']');
				if (close === -1) return { host: text, port: '' };
				return { host: text.slice(0, close + 1), port: text.slice(close + 2).replace(/^:/, '') };
			}
			const index = text.lastIndexOf(':');
			if (index === -1) return { host: text, port: '' };
			return { host: text.slice(0, index), port: text.slice(index + 1) };
		}

		function replaceProxyHost(proxyUrl, resolvedTarget) {
			const parsed = parseProxyUrl(proxyUrl);
			if (parsed.scheme === 'sstp' || parsed.scheme === 'https') return parsed.normalized;
			const target = parseResolvedTarget(resolvedTarget);
			return normalizeParsedProxyParts(parsed.scheme, parsed.auth, target.host, target.port || parsed.port).normalized;
		}

		function pushResolvedTargets(targetGroups, output) {
			const seenTargets = new Set();
			targetGroups.forEach(function (group) {
				group.forEach(function (target) {
					if (seenTargets.has(target)) return;
					seenTargets.add(target);
					output.push(target);
				});
			});
		}

		function uniqueTargets(targets) {
			const seenTargets = new Set();
			return targets.filter(function (target) {
				if (seenTargets.has(target)) return false;
				seenTargets.add(target);
				return true;
			});
		}

		function makeAbortError(message) {
			const error = new Error(message || T('检测已停止', 'Check stopped'));
			error.name = 'AbortError';
			return error;
		}

		function isRunStopped(run) {
			return !run || run.cancelled || run.controller.signal.aborted || activeRun !== run;
		}

		function throwIfRunStopped(run) {
			if (isRunStopped(run)) throw makeAbortError();
		}

		function setCheckButtonRunning(isRunning) {
			const label = checkBtn.querySelector('span');
			const hint = checkBtn.querySelector('small');
			checkBtn.disabled = false;
			checkBtn.classList.toggle('is-stop', isRunning);
			if (label) label.innerText = isRunning ? T('停止检测', 'Stop') : T('开始检测', 'Start check');
			if (hint) hint.innerText = isRunning ? 'Stop' : 'Resolve + Check';
		}

		function stopActiveRun() {
			if (!activeRun || isRunStopped(activeRun)) return;
			activeRun.cancelled = true;
			activeRun.controller.abort();
			progressText.innerText = T('正在停止检测...', 'Stopping...');
			setAppState('stopped');
		}

		function splitIntoChunks(items, size) {
			const chunks = [];
			for (let i = 0; i < items.length; i += size) {
				chunks.push(items.slice(i, i + size));
			}
			return chunks;
		}

		async function fetchJsonWithTimeout(resource, options, timeoutMs, signal) {
			const controller = new AbortController();
			const timer = window.setTimeout(function () {
				controller.abort();
			}, timeoutMs);
			const abortFromSignal = function () {
				controller.abort();
			};
			if (signal) {
				if (signal.aborted) controller.abort();
				else signal.addEventListener('abort', abortFromSignal, { once: true });
			}

			try {
				const response = await fetch(resource, Object.assign({}, options || {}, {
					signal: controller.signal
				}));
				let payload = null;
				try {
					payload = await response.json();
				} catch (error) {
					if (response.ok) {
						throw error;
					}
				}
				return { response, payload };
			} finally {
				window.clearTimeout(timer);
				if (signal) signal.removeEventListener('abort', abortFromSignal);
			}
		}

		async function fetchTextWithTimeout(resource, options, timeoutMs, signal) {
			const controller = new AbortController();
			const timer = window.setTimeout(function () {
				controller.abort();
			}, timeoutMs);
			const abortFromSignal = function () {
				controller.abort();
			};
			if (signal) {
				if (signal.aborted) controller.abort();
				else signal.addEventListener('abort', abortFromSignal, { once: true });
			}

			try {
				const response = await fetch(resource, Object.assign({}, options || {}, {
					signal: controller.signal
				}));
				const payload = await response.text();
				return { response, payload };
			} finally {
				window.clearTimeout(timer);
				if (signal) signal.removeEventListener('abort', abortFromSignal);
			}
		}

		function parseTracePayload(text) {
			const payload = {};
			const lines = String(text || '').replace(/\r/g, '').split('\n');

			lines.forEach(function (line) {
				const separatorIndex = line.indexOf('=');
				if (separatorIndex <= 0) {
					return;
				}

				const key = line.slice(0, separatorIndex).trim();
				const value = line.slice(separatorIndex + 1).trim();
				if (key) {
					payload[key] = value;
				}
			});

			return payload;
		}

		function updateResolveBatchProgress(batchIndex, totalBatches, attempt) {
			const retryText = attempt > 1
				? T('，第 ' + attempt + ' 次尝试', ', attempt ' + attempt)
				: '';
			progressText.innerText = T('正在解析目标... 第 ' + batchIndex + ' / ' + totalBatches + ' 批', 'Resolving targets... batch ' + batchIndex + ' / ' + totalBatches) + retryText;
		}

		function applyResolveBatchPayload(batch, payload) {
			const results = payload && Array.isArray(payload.results) ? payload.results : null;
			if (!results) {
				throw new Error('Invalid resolve batch response');
			}

			results.forEach(function (result, index) {
				const job = batch[index];
				if (!job) return;

				if (result && Array.isArray(result.targets)) {
					result.targets.forEach(function (target) {
						job.group.push(replaceProxyHost(job.line, target));
					});
				}

				if (result && result.error) {
					console.warn('Resolve skipped for', job.line, result.error);
				}
			});
		}

		async function requestResolveBatch(batch, run) {
			throwIfRunStopped(run);
			const payload = {
				targets: batch.map(function (job) { return job.line; })
			};
			const result = await fetchJsonWithTimeout('/api/check-socks5?action=resolve-batch', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify(payload)
			}, RESOLVE_BATCH_TIMEOUT_MS, run?.controller.signal);

			if (!result.response.ok || result.payload?.ok === false) {
				const errorMessage = result.payload && result.payload.error
					? result.payload.error
					: 'Resolve batch failed with status ' + result.response.status;
				throw new Error(errorMessage);
			}

			applyResolveBatchPayload(batch, result.payload);
		}

		async function resolveBatchWithRetry(batch, batchIndex, totalBatches, run) {
			for (let attempt = 1; attempt <= RESOLVE_BATCH_MAX_ATTEMPTS; attempt++) {
				throwIfRunStopped(run);
				updateResolveBatchProgress(batchIndex, totalBatches, attempt);

				try {
					await requestResolveBatch(batch, run);
					return true;
				} catch (error) {
					if (isRunStopped(run)) throw error;
					const label = error && error.name === 'AbortError'
						? 'Resolve batch timeout'
						: 'Resolve batch error';

					if (attempt >= RESOLVE_BATCH_MAX_ATTEMPTS) {
						console.error(label + ', abandoned batch', batch.map(function (job) { return job.line; }), error);
						return false;
					}

					console.warn(label + ', retrying batch', batch.map(function (job) { return job.line; }), error);
				}
			}

			return false;
		}

		async function resolveBatchJobs(resolveJobs, run) {
			const batches = splitIntoChunks(resolveJobs, RESOLVE_BATCH_SIZE);
			let failedBatchCount = 0;

			for (let index = 0; index < batches.length; index++) {
				throwIfRunStopped(run);
				const resolved = await resolveBatchWithRetry(batches[index], index + 1, batches.length, run);
				if (!resolved) {
					failedBatchCount++;
				}
			}

			if (failedBatchCount > 0) {
				console.warn('Resolve batches abandoned:', failedBatchCount);
			}
		}

		async function resolveSingleJob(job, run) {
			for (let attempt = 1; attempt <= RESOLVE_BATCH_MAX_ATTEMPTS; attempt++) {
				throwIfRunStopped(run);
				try {
					const result = await fetchJsonWithTimeout('/api/check-socks5?action=resolve&proxyip=' + encodeURIComponent(job.line), {}, RESOLVE_BATCH_TIMEOUT_MS, run?.controller.signal);
					if (!result.response.ok || result.payload?.ok === false) {
						console.error('Resolve error for', job.line, result.payload || result.response.status);
						return false;
					}

					if (Array.isArray(result.payload)) {
						result.payload.forEach(function (target) {
							job.group.push(replaceProxyHost(job.line, target));
						});
					}
					return true;
				} catch (error) {
					if (isRunStopped(run)) throw error;
					if (attempt >= RESOLVE_BATCH_MAX_ATTEMPTS) {
						console.error('Resolve timeout for', job.line, error);
						return false;
					}
					console.warn('Resolve timeout for ' + job.line + ', retrying', error);
				}
			}

			return false;
		}

		async function runWithConcurrency(items, limit, worker, run) {
			let nextIndex = 0;
			const workerCount = Math.min(Math.max(Number(limit) || 1, 1), items.length);
			const runners = [];

			async function runNext() {
				while (nextIndex < items.length && !isRunStopped(run)) {
					const currentIndex = nextIndex++;
					await worker(items[currentIndex], currentIndex);
				}
			}

			for (let i = 0; i < workerCount; i++) {
				runners.push(runNext());
			}

			await Promise.all(runners);
		}

		function normalizeBatchInputControl(control) {
			if (!control || control.tagName !== 'TEXTAREA') return;

			const rawValue = control.value;
			const nextValue = normalizeBatchEditingValue(rawValue);

			if (nextValue === rawValue) return;

			const selectionStart = control.selectionStart ?? rawValue.length;
			const selectionEnd = control.selectionEnd ?? rawValue.length;
			const nextSelectionStart = normalizeBatchEditingValue(rawValue.slice(0, selectionStart)).length;
			const nextSelectionEnd = normalizeBatchEditingValue(rawValue.slice(0, selectionEnd)).length;

			control.value = nextValue;
			control.setSelectionRange(nextSelectionStart, nextSelectionEnd);
		}

		function bindInputShortcut() {
			inputList.addEventListener('input', function () {
				if (!batchMode.checked) return;
				normalizeBatchInputControl(inputList);
			});

			inputList.addEventListener('keydown', function (event) {
				const shouldRunSingle = !batchMode.checked && event.key === 'Enter';
				const shouldRunBatch = batchMode.checked && event.key === 'Enter' && (event.ctrlKey || event.metaKey);

				if (shouldRunSingle || shouldRunBatch) {
					event.preventDefault();
					if (!activeRun) checkBtn.click();
				}
			});
		}

		function setModeVisuals(isBatch) {
			modeLabel.innerText = isBatch ? T('Batch / 多目标', 'Batch / multiple targets') : T('Single / 单目标', 'Single target');
			fieldHint.innerText = isBatch
				? T('批量模式下每行一个目标，按 Ctrl + Enter 可以直接开始检测。', 'One target per line in batch mode; press Ctrl + Enter to start.')
				: T('按 Enter 可以直接开始检测。', 'Press Enter to start checking.');
		}

		function showEmptyState(title, description) {
			emptyStateTitle.innerText = title;
			emptyStateDescription.innerText = description;
			resultsEmpty.style.display = 'grid';
		}

		function hideEmptyState() {
			resultsEmpty.style.display = 'none';
		}

		function setAppState(nextState) {
			appState = nextState;
			renderDashboard();
		}

		function renderDashboard() {
			const failCount = Math.max(completedCount - successCount, 0);
			const pendingCount = Math.max(totalTargets - completedCount, 0);

			statTotal.innerText = String(totalTargets);
			statSuccess.innerText = String(successCount);
			statPending.innerText = String(pendingCount);
			statFailed.innerText = String(failCount);

			let headline = T('等待输入', 'Waiting for input');
			let description = T('当前阶段、实时统计。', 'Live stats and check overview.');
			let meta = T('结果和落地 IP 会在这里按检测进度逐步展开。', 'Results and exit IPs will appear here as checking progresses.');
			let pillText = 'Idle';

			if (appState === 'resolving') {
				headline = T('正在解析目标', 'Resolving targets');
				description = T('已接收 ' + inputCount + ' 条输入，正在展开为可检测地址。', 'Received ' + inputCount + ' inputs, expanding into checkable addresses.');
				meta = T('解析阶段进行中，准备把输入转换为候选目标。', 'Resolving: converting inputs into candidate targets.');
				pillText = 'Resolving';
			} else if (appState === 'running') {
				headline = T('正在检测 ' + totalTargets + ' 个目标', 'Checking ' + totalTargets + ' targets');
				description = T('已完成 ' + completedCount + ' 个，当前有效 ' + successCount + ' 个。', completedCount + ' done, ' + successCount + ' valid so far.');
				meta = completedCount + ' / ' + totalTargets + T(' 已完成，结果会持续追加。', ' done; results keep streaming in.');
				pillText = 'Running';
			} else if (appState === 'done') {
				headline = T('检测完成', 'Check complete');
				description = T('有效 ' + successCount + ' / ' + totalTargets + '，失败 ' + failCount + '。', 'Valid ' + successCount + ' / ' + totalTargets + ', failed ' + failCount + '.');
				meta = T('本轮检测已结束，点击落地 IP 可一键复制，点击右侧箭头查看出口位置和网络信息。', 'Done. Click an exit IP to copy it, or the arrow for location and network details.');
				pillText = 'Completed';
			} else if (appState === 'empty') {
				headline = T('未解析到可检测目标', 'No checkable targets');
				description = T('请检查域名、IP 或端口格式后重新尝试。', 'Check the domain, IP, or port format and try again.');
				meta = T('这次输入没有得到有效候选目标。', 'This input produced no valid candidate targets.');
				pillText = 'Empty';
			} else if (appState === 'error') {
				headline = T('检测过程中出现错误', 'Something went wrong');
				description = T('请求被中断或远端接口异常，可以稍后再试。', 'The request was interrupted or the remote API failed; try again later.');
				meta = T('运行中断，结果可能不完整。', 'Run interrupted; results may be incomplete.');
				pillText = 'Error';
			} else if (appState === 'stopped') {
				headline = T('检测已停止', 'Check stopped');
				description = T('已完成 ' + completedCount + ' / ' + totalTargets + '，有效 ' + successCount + ' 个。', completedCount + ' / ' + totalTargets + ' done, ' + successCount + ' valid.');
				meta = T('本轮检测已手动停止，未开始的任务不会继续请求。', 'Stopped manually; queued tasks will not run.');
				pillText = 'Stopped';
			}

			summaryHeadline.innerText = headline;
			summaryDescription.innerText = description;
			resultMeta.innerText = meta;
			resultPill.innerText = pillText;
			resultPill.className = 'results-pill state-' + appState;
		}

		function updateProgress() {
			const percent = totalTargets > 0 ? Math.round((completedCount / totalTargets) * 100) : 0;
			progressBar.style.width = percent + '%';
			progressText.innerText = completedCount + ' / ' + totalTargets;
			renderDashboard();
		}

		function resetResultFilters() {
			resultRecords = [];
			activePrimaryFilter = 'all';
			activeProtocolFilters = getDefaultProtocolFilters();
			protocolFilterCounts = getDefaultProtocolFilterCounts();
			activeCountryFilter = 'all';
			isFilterPanelExpanded = false;
			updateResultFilters();
		}

		function getDefaultProtocolFilters() {
			return [];
		}

		function getDefaultProtocolFilterCounts() {
			const counts = {};
			PROTOCOL_RESULT_FILTERS.forEach(function (filter) {
				counts[filter.key] = 0;
			});
			return counts;
		}

		function getOrderedProtocolFilters(filters) {
			return PROTOCOL_RESULT_FILTERS.map(function (filter) {
				return filter.key;
			}).filter(function (key) {
				return filters.includes(key);
			});
		}

		function normalizeProxyType(value) {
			const type = String(value || '').trim().toLowerCase();
			if (type === 'socks') return 'socks5';
			return type === 'socks5' || type === 'http' || type === 'https' || type === 'turn' || type === 'sstp' ? type : '';
		}

		function getProxyTypeFromTarget(target) {
			try {
				return normalizeProxyType(parseProxyUrl(target).scheme);
			} catch {
				return '';
			}
		}

		function createResultRecord(target, itemObj) {
			const record = {
				target: target,
				el: itemObj.el,
				status: 'pending',
				proxyType: getProxyTypeFromTarget(target),
				riskLevels: [],
				countries: [],
				data: null,
				exitIps: []
			};
			resultRecords.push(record);
			itemObj.record = record;
			if (!isCreatingResultBatch) {
				updateResultFilters();
			}
			return record;
		}

		function normalizeCountryFilterKey(value) {
			const text = String(value || '').trim();
			if (!text) return '';
			return /^[a-z]{2}$/i.test(text) ? text.toUpperCase() : text;
		}

		function getExitCountryFilterKey(exitData) {
			const candidates = [
				exitData?.country,
				exitData?.countryCode,
				exitData?.country_code,
				exitData?.countryIsoCode,
				exitData?.country_iso_code
			];

			for (const candidate of candidates) {
				const normalized = normalizeCountryFilterKey(candidate);
				if (/^[A-Z]{2}$/.test(normalized)) {
					return normalized;
				}
			}

			for (const candidate of candidates) {
				const normalized = normalizeCountryFilterKey(candidate);
				if (normalized) {
					return normalized;
				}
			}

			return '';
		}

		function getCountryFilterKeys(exitIps, stackName) {
			const countries = [];
			exitIps.forEach(function (entry) {
				if (stackName && entry.stack !== stackName) return;
				const country = getExitCountryFilterKey(entry.exitData);
				if (country && !countries.includes(country)) {
					countries.push(country);
				}
			});
			return countries;
		}

		function updateResultRecordAsSuccess(record, data, exitIps) {
			if (!record) return;
			record.status = 'success';
			record.proxyType = normalizeProxyType(data?.type) || getProxyTypeFromTarget(record.target);
			record.riskLevels = getRiskFilterKeys(exitIps);
			record.countries = getCountryFilterKeys(exitIps);
			record.data = data || null;
			record.exitIps = Array.isArray(exitIps) ? exitIps : [];
		}

		function updateResultRecordAsError(record, data) {
			if (!record) return;
			record.status = 'error';
			record.proxyType = normalizeProxyType(data?.type) || getProxyTypeFromTarget(record.target);
			record.riskLevels = [];
			record.countries = [];
			record.data = data || null;
			record.exitIps = [];
		}

		function getRiskFilterByKey(filterKey) {
			return RISK_RESULT_FILTERS.find(function (filter) {
				return filter.key === filterKey;
			}) || null;
		}

		function getRiskFilterKeyFromLevel(level) {
			const filter = RISK_RESULT_FILTERS.find(function (entry) {
				return entry.labelZh === level;
			});
			return filter ? filter.key : '';
		}

		function getExitRiskFilterKey(exitData) {
			return getRiskFilterKeyFromLevel(getExitRiskMeta(calculateExitRiskScore(exitData)).level);
		}

		function getRiskFilterSeverity(filterKey) {
			if (filterKey === 'unknown') return -1;
			return RISK_RESULT_FILTERS.findIndex(function (filter) {
				return filter.key === filterKey;
			});
		}

		function getHighestExitRiskChipModifier(exitIps) {
			let highestRiskKey = '';
			(Array.isArray(exitIps) ? exitIps : []).forEach(function (entry) {
				const riskKey = getExitRiskFilterKey(entry?.exitData);
				if (riskKey && getRiskFilterSeverity(riskKey) > getRiskFilterSeverity(highestRiskKey)) {
					highestRiskKey = riskKey;
				}
			});
			return highestRiskKey ? 'meta-chip-risk risk-' + highestRiskKey : 'meta-chip-strong';
		}

		function getRiskFilterKeys(exitIps) {
			const riskLevels = [];
			(Array.isArray(exitIps) ? exitIps : []).forEach(function (entry) {
				const riskKey = getExitRiskFilterKey(entry?.exitData);
				if (riskKey && !riskLevels.includes(riskKey)) {
					riskLevels.push(riskKey);
				}
			});
			return riskLevels;
		}

		function isRiskPrimaryFilter(filterKey) {
			return Boolean(getRiskFilterByKey(filterKey));
		}

		function doesRecordMatchPrimaryFilter(record, filterKey) {
			if (filterKey === 'success') {
				return record.status === 'success';
			}
			if (filterKey === 'failed') {
				return record.status === 'error';
			}
			if (isRiskPrimaryFilter(filterKey)) {
				return record.status === 'success' && record.riskLevels.includes(filterKey);
			}
			return true;
		}

		function getRecordCountryKeys(record, filterKey) {
			if (isRiskPrimaryFilter(filterKey)) {
				const countries = [];
				record.exitIps.forEach(function (entry) {
					if (getExitRiskFilterKey(entry?.exitData) !== filterKey) return;
					const country = getExitCountryFilterKey(entry?.exitData);
					if (country && !countries.includes(country)) {
						countries.push(country);
					}
				});
				return countries;
			}
			return record.countries;
		}

		function doesRecordMatchCountryFilter(record, countryKey, filterKey) {
			return countryKey === 'all' || getRecordCountryKeys(record, filterKey).includes(countryKey);
		}

		function getPrimaryFilteredRecords(filterKey) {
			return resultRecords.filter(function (record) {
				return doesRecordMatchPrimaryFilter(record, filterKey);
			});
		}

		function getProtocolFilterCounts(records) {
			const counts = getDefaultProtocolFilterCounts();
			records.forEach(function (record) {
				if (Object.prototype.hasOwnProperty.call(counts, record.proxyType)) {
					counts[record.proxyType]++;
				}
			});
			return counts;
		}

		function syncProtocolFiltersWithCounts(counts) {
			const nextActive = activeProtocolFilters.filter(function (key) {
				return (counts[key] || 0) > 0;
			});

			PROTOCOL_RESULT_FILTERS.forEach(function (filter) {
				const key = filter.key;
				const previousCount = protocolFilterCounts[key] || 0;
				const currentCount = counts[key] || 0;
				if (previousCount === 0 && currentCount > 0 && !nextActive.includes(key)) {
					nextActive.push(key);
				}
			});

			activeProtocolFilters = getOrderedProtocolFilters(nextActive);
			protocolFilterCounts = counts;
		}

		function doesRecordMatchProtocolFilter(record, protocolKey) {
			return record.proxyType === protocolKey;
		}

		function doesRecordMatchProtocolFilters(record) {
			return activeProtocolFilters.includes(record.proxyType);
		}

		function getProtocolFilteredRecords(records) {
			return records.filter(function (record) {
				return doesRecordMatchProtocolFilters(record);
			});
		}

		function toggleProtocolFilter(protocolKey) {
			if (!PROTOCOL_RESULT_FILTERS.some(function (filter) { return filter.key === protocolKey; })) return;
			const nextFilters = activeProtocolFilters.includes(protocolKey)
				? activeProtocolFilters.filter(function (key) { return key !== protocolKey; })
				: activeProtocolFilters.concat(protocolKey);
			activeProtocolFilters = getOrderedProtocolFilters(nextFilters);
		}

		function getCountryFilterOptions(baseRecords, filterKey) {
			const countryCounts = new Map();
			baseRecords.forEach(function (record) {
				getRecordCountryKeys(record, filterKey).forEach(function (country) {
					countryCounts.set(country, (countryCounts.get(country) || 0) + 1);
				});
			});

			const options = [{ key: 'all', label: T('全部', 'All'), count: baseRecords.length }];
			Array.from(countryCounts.entries())
				.sort(function (left, right) {
					return right[1] - left[1] || left[0].localeCompare(right[0]);
				})
				.forEach(function (entry) {
					options.push({ key: entry[0], label: entry[0], count: entry[1] });
				});
			return options;
		}

		function getRiskFilterChipClass(filterKey) {
			return isRiskPrimaryFilter(filterKey) ? 'filter-chip-risk risk-' + filterKey : '';
		}

		function renderFilterChip(attributeName, key, label, count, isActive, isDisabled, extraClass) {
			const className = 'filter-chip'
				+ (extraClass ? ' ' + extraClass : '')
				+ (isActive ? ' is-active' : '')
				+ (isDisabled ? ' is-disabled' : '');
			const disabledAttribute = isDisabled ? ' disabled aria-disabled="true"' : '';
			return '<button type="button" class="' + className + '" data-' + attributeName + '="' + escapeHtml(key) + '" aria-pressed="' + String(isActive) + '"' + disabledAttribute + '>'
				+ escapeHtml(label + '(' + count + ')')
				+ '</button>';
		}

		function applyResultFilters() {
			let visibleCount = 0;
			resultRecords.forEach(function (record) {
				const shouldShow = doesRecordMatchPrimaryFilter(record, activePrimaryFilter)
					&& doesRecordMatchProtocolFilters(record)
					&& doesRecordMatchCountryFilter(record, activeCountryFilter, activePrimaryFilter);
				record.el.hidden = !shouldShow;
				if (shouldShow) {
					visibleCount++;
				}
			});
			return visibleCount;
		}

		function getPrimaryFilterLabel(filterKey) {
			const filter = PRIMARY_RESULT_FILTERS.find(function (entry) {
				return entry.key === filterKey;
			});
			return filter ? filterLabel(filter) : T('全部', 'All');
		}

		function areAllProtocolFiltersActive() {
			return activeProtocolFilters.length === PROTOCOL_RESULT_FILTERS.length
				&& PROTOCOL_RESULT_FILTERS.every(function (filter) {
					return activeProtocolFilters.includes(filter.key);
				});
		}

		function getProtocolFilterLabel() {
			if (!activeProtocolFilters.length) return T('协议：未选择', 'Protocol: none');
			return T('协议：', 'Protocol: ') + PROTOCOL_RESULT_FILTERS
				.filter(function (filter) {
					return activeProtocolFilters.includes(filter.key);
				})
				.map(function (filter) {
					return filter.label;
				})
				.join(' / ');
		}

		function getFilterToggleLabel(visibleCount) {
			const activeParts = [];
			if (activePrimaryFilter !== 'all') {
				activeParts.push(getPrimaryFilterLabel(activePrimaryFilter));
			}
			if (!areAllProtocolFiltersActive()) {
				activeParts.push(getProtocolFilterLabel());
			}
			if (activeCountryFilter !== 'all') {
				activeParts.push(activeCountryFilter);
			}

			if (!activeParts.length) {
				return T('筛选：全部结果', 'Filter: all results');
			}

			return T('筛选：', 'Filter: ') + activeParts.join(' · ') + ' (' + visibleCount + ')';
		}

		function updateFilterPanelState(visibleCount) {
			if (!filterToggle || !filterPanel || !filterToggleText) return;
			filterPanel.hidden = !isFilterPanelExpanded;
			filterToggle.setAttribute('aria-expanded', String(isFilterPanelExpanded));
			filterToggleText.innerText = getFilterToggleLabel(visibleCount);
		}

		function updateExportButtonState() {
			if (!exportGroup) return;
			const csvButton = exportGroup.querySelector('[data-export-format="csv"]');
			if (!csvButton) return;

			const shouldDisable = hasErrorExportRecord();
			csvButton.classList.toggle('is-disabled', shouldDisable);
			if (shouldDisable) {
				csvButton.setAttribute('disabled', 'disabled');
				csvButton.setAttribute('aria-disabled', 'true');
				csvButton.setAttribute('title', T(T('当前筛选包含失败结果，无法导出 CSV', 'Current filter includes failed results; CSV export unavailable'), 'Current filter includes failed results; CSV export unavailable'));
			} else {
				csvButton.removeAttribute('disabled');
				csvButton.removeAttribute('aria-disabled');
				csvButton.removeAttribute('title');
			}
		}

		function updateResultFilters() {
			if (!resultsFilters || !filterToggle || !filterPanel || !filterToggleText || !primaryFilterGroup || !protocolFilterGroup || !countryFilterGroup || !filterEmpty) return;

			if (!resultRecords.length) {
				resultsFilters.hidden = true;
				filterPanel.hidden = true;
				filterToggle.setAttribute('aria-expanded', 'false');
				filterToggleText.innerText = T('筛选：全部结果', 'Filter: all results');
				filterEmpty.hidden = true;
				updateExportButtonState();
				return;
			}

			resultsFilters.hidden = false;
			primaryFilterGroup.innerHTML = PRIMARY_RESULT_FILTERS.map(function (filter) {
				const count = getPrimaryFilteredRecords(filter.key).length;
				const isActive = activePrimaryFilter === filter.key;
				return renderFilterChip('primary-filter', filter.key, filterLabel(filter), count, isActive, count === 0 && !isActive, getRiskFilterChipClass(filter.key));
			}).join('');

			const primaryRecords = getPrimaryFilteredRecords(activePrimaryFilter);
			const protocolCounts = getProtocolFilterCounts(primaryRecords);
			syncProtocolFiltersWithCounts(protocolCounts);
			protocolFilterGroup.innerHTML = PROTOCOL_RESULT_FILTERS.map(function (filter) {
				const count = protocolCounts[filter.key] || 0;
				const isActive = activeProtocolFilters.includes(filter.key);
				return renderFilterChip('protocol-filter', filter.key, filter.label, count, isActive, count === 0 && !isActive);
			}).join('');

			const baseRecords = getProtocolFilteredRecords(primaryRecords);
			const countryOptions = getCountryFilterOptions(baseRecords, activePrimaryFilter);
			if (activeCountryFilter !== 'all' && !countryOptions.some(function (option) { return option.key === activeCountryFilter; })) {
				activeCountryFilter = 'all';
			}

			countryFilterGroup.innerHTML = countryOptions.map(function (option) {
				return renderFilterChip('country-filter', option.key, option.label, option.count, activeCountryFilter === option.key);
			}).join('');

			const visibleCount = applyResultFilters();
			updateFilterPanelState(visibleCount);
			filterEmpty.hidden = visibleCount !== 0;
			updateExportButtonState();
		}

		function getCurrentFilteredRecords() {
			return resultRecords.filter(function (record) {
				return doesRecordMatchPrimaryFilter(record, activePrimaryFilter)
					&& doesRecordMatchProtocolFilters(record)
					&& doesRecordMatchCountryFilter(record, activeCountryFilter, activePrimaryFilter);
			});
		}

		function getExportableRecords() {
			return getCurrentFilteredRecords().filter(function (record) {
				return (record.status === 'success' && Boolean(record.data))
					|| record.status === 'error';
			});
		}

		function hasErrorExportRecord() {
			return getCurrentFilteredRecords().some(function (record) {
				return record.status === 'error';
			});
		}

		function normalizeExportValue(value) {
			if (value === undefined || value === null) {
				return '';
			}
			return String(value).trim();
		}

		function getNestedExportValue(source, path) {
			const parts = path.split('.');
			let current = source;
			for (const part of parts) {
				if (current === undefined || current === null || !Object.prototype.hasOwnProperty.call(current, part)) {
					return '';
				}
				current = current[part];
			}
			return normalizeExportValue(current);
		}

		function getProbeForTextExport(data, stackName) {
			const probe = data?.probe_results?.[stackName];
			return probe?.ok && probe.exit ? probe : null;
		}

		function getTextExportProbeCandidates(data) {
			return [getProbeForTextExport(data, 'ipv6'), getProbeForTextExport(data, 'ipv4')].filter(Boolean);
		}

		function doesProbeMatchActiveRiskFilter(probe) {
			return !isRiskPrimaryFilter(activePrimaryFilter) || getExitRiskFilterKey(probe.exit) === activePrimaryFilter;
		}

		function doesProbeMatchActiveCountryFilter(probe) {
			return activeCountryFilter === 'all' || getExitCountryFilterKey(probe.exit) === activeCountryFilter;
		}

		function getPreferredTextExportProbe(data) {
			const candidates = getTextExportProbeCandidates(data);
			const exactMatchedProbe = candidates.find(function (probe) {
				return doesProbeMatchActiveRiskFilter(probe) && doesProbeMatchActiveCountryFilter(probe);
			});
			if (exactMatchedProbe) {
				return exactMatchedProbe;
			}
			if (activeCountryFilter !== 'all') {
				const countryMatchedProbe = candidates.find(function (probe) {
					return getExitCountryFilterKey(probe.exit) === activeCountryFilter;
				});
				if (countryMatchedProbe) {
					return countryMatchedProbe;
				}
			}
			if (isRiskPrimaryFilter(activePrimaryFilter)) {
				const riskMatchedProbe = candidates.find(function (probe) {
					return getExitRiskFilterKey(probe.exit) === activePrimaryFilter;
				});
				if (riskMatchedProbe) {
					return riskMatchedProbe;
				}
			}
			return candidates[0] || null;
		}

		function getTextExportTarget(data) {
			const link = normalizeExportValue(data?.link).split('#')[0].trim();
			if (link) return link;

			const proxyIP = normalizeExportValue(data?.proxyIP);
			const portRemote = normalizeExportValue(data?.portRemote);
			if (!proxyIP || !portRemote) {
				return '';
			}

			const type = normalizeProxyType(data?.type) || 'socks5';
			const exportHost = isClientRawIPv6(proxyIP) ? '[' + proxyIP + ']' : proxyIP;
			return type + '://' + exportHost + ':' + portRemote;
		}

		function buildTextExportTypeTag(exitData) {
			const typeParts = [
				exitData?.company?.type,
				exitData?.asnInfo?.type
			].map(function (type) {
				return normalizeExportValue(formatExitIpType(type));
			}).filter(function (type) {
				return type && type !== '未知' && type !== 'Unknown';
			});
			return typeParts.length ? '[' + typeParts.join('/') + ']' : '';
		}

		function buildTextExportRiskTag(exitData) {
			const riskText = normalizeExportValue(formatExitRiskText(exitData));
			return riskText && riskText !== '未知' && riskText !== 'Unknown' ? '[' + riskText + ']' : '';
		}

		function getRecordErrorReason(record) {
			const data = record?.data;
			const networkReason = normalizeExportValue(data?.error)
				|| normalizeExportValue(data?.message)
				|| normalizeExportValue(record?.error);
			if (networkReason) return networkReason;

			if (record?.status === 'error' && !data) {
				return T('失败原因未知（无响应数据，可能为接口异常或网络中断）', 'Unknown failure (no response data; API error or network interruption)');
			}

			return T('失败原因未知', 'Unknown failure');
		}

		function sanitizeExportDescription(value) {
			// 本函数体位于 generateHTML() 的模板字符串内（1 层字符串求值），
			// 字符类里的回车/换行转义必须写成双反斜杠，字符串层消费一层后
			// 浏览器才会收到等价的 CR/LF 字符类正则。
			return normalizeExportValue(value).replace(/[\r\n]+/g, ' ');
		}

		function getRecordExportTarget(record) {
			const dataTarget = getTextExportTarget(record?.data);
			if (dataTarget) return dataTarget;
			// 数据缺失（如 data 为 null 的接口异常/网络中断失败记录）时回退到记录自身的原始目标。
			return normalizeExportValue(record?.target).split('#')[0].trim();
		}

		function buildTextExportLine(record) {
			const data = record?.data;
			const exportTarget = getRecordExportTarget(record);
			if (!exportTarget) return '';

			if (record?.status === 'error') {
				return exportTarget + '#' + sanitizeExportDescription(getRecordErrorReason(record));
			}

			const exitData = getPreferredTextExportProbe(data)?.exit || {};
			const country = normalizeExportValue(exitData.country);
			const city = normalizeExportValue(exitData.city);
			const asn = normalizeAsn(exitData.asn);
			const asOrganization = normalizeExportValue(exitData.asOrganization);
			const locationSegment = [country, city].filter(Boolean).join(' ') + buildTextExportTypeTag(exitData);
			const networkSegment = [asn ? asn : '', asOrganization].filter(Boolean).join(' ') + buildTextExportRiskTag(exitData);
			const description = [locationSegment, networkSegment].filter(Boolean).join(' ');
			return exportTarget + (description ? '#' + sanitizeExportDescription(description) : '');
		}

		function buildTextExport(records) {
			return records.map(function (record) {
				return buildTextExportLine(record);
			}).filter(Boolean).join('\n');
		}

		function escapeCsvValue(value) {
			const text = normalizeExportValue(value);
			if (!/[",\r\n]/.test(text)) {
				return text;
			}
			return '"' + text.replace(/"/g, '""') + '"';
		}

		function buildCsvExport(records) {
			const headerLine = EXPORT_CSV_COLUMNS.map(function (column) {
				return escapeCsvValue(column.header);
			}).join(',');
			const rows = records.map(function (record) {
				return EXPORT_CSV_COLUMNS.map(function (column) {
					return escapeCsvValue(getNestedExportValue(record?.data, column.path));
				}).join(',');
			});
			return [headerLine].concat(rows).join('\n');
		}

		function padExportDatePart(value) {
			return String(value).padStart(2, '0');
		}

		function formatExportTimestamp(date) {
			const current = date || new Date();
			return current.getFullYear()
				+ '-' + padExportDatePart(current.getMonth() + 1)
				+ '-' + padExportDatePart(current.getDate())
				+ ' ' + padExportDatePart(current.getHours())
				+ padExportDatePart(current.getMinutes())
				+ padExportDatePart(current.getSeconds());
		}

		function getExportFileLabel() {
			const fallbackText = getFilterToggleLabel(getCurrentFilteredRecords().length);
			const rawText = String(filterToggleText?.innerText || fallbackText || '').trim();
			const label = rawText.replace(/^(?:筛选：|Filter:)\s*/, '').trim() || T('全部结果', 'all-results');
			return label.replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, ' ').trim() || T('全部结果', 'all-results');
		}

		function getExportFileName(extension) {
			return getExportFileLabel() + ' ' + formatExportTimestamp(new Date()) + '.' + extension;
		}

		function downloadTextFile(content, filename, mimeType) {
			const blob = new Blob([content], { type: mimeType + ';charset=utf-8' });
			const url = URL.createObjectURL(blob);
			const link = document.createElement('a');
			link.href = url;
			link.download = filename;
			link.style.display = 'none';
			document.body.appendChild(link);
			link.click();
			link.remove();
			window.setTimeout(function () {
				URL.revokeObjectURL(url);
			}, 1000);
		}

		async function writeTextToClipboard(text) {
			if (navigator.clipboard && window.isSecureContext) {
				await navigator.clipboard.writeText(text);
				return;
			}

			const textArea = document.createElement('textarea');
			textArea.value = text;
			textArea.setAttribute('readonly', '');
			textArea.style.position = 'fixed';
			textArea.style.top = '-1000px';
			textArea.style.left = '-1000px';
			document.body.appendChild(textArea);
			textArea.select();
			const didCopy = document.execCommand('copy');
			textArea.remove();
			if (!didCopy) {
				throw new Error('Clipboard copy command failed');
			}
		}

		function showExportToast(message, tone) {
			let toast = document.getElementById('exportToast');
			if (!toast) {
				toast = document.createElement('div');
				toast.id = 'exportToast';
				toast.className = 'export-toast';
				toast.setAttribute('role', 'status');
				toast.setAttribute('aria-live', 'polite');
				refRoot.appendChild(toast);
			}

			toast.hidden = false;
			toast.innerText = message;
			toast.className = tone === 'error' ? 'export-toast is-error is-visible' : 'export-toast is-visible';
			window.clearTimeout(exportToastTimer);
			exportToastTimer = window.setTimeout(function () {
				toast.classList.remove('is-visible');
				window.setTimeout(function () {
					toast.hidden = true;
				}, 240);
			}, 2400);
		}

		function showToast(message, tone) {
			showExportToast(message, tone);
		}

		async function handleCopyTargetClick(event) {
			const button = event.target.closest('[data-copy-target]');
			if (!button || !resultsDiv.contains(button)) return;

			event.preventDefault();
			const target = button.dataset.copyTarget || button.innerText.trim();
			if (!target) return;

			try {
				await writeTextToClipboard(target);
				showToast(T('已复制候选目标：', 'Target copied: ') + target);
			} catch (error) {
				console.error('Failed to copy candidate target', error);
				showToast(T('复制失败，请检查浏览器权限', 'Copy failed; check browser permissions'), 'error');
			}
		}

		async function handleExport(format) {
			const records = getExportableRecords();
			if (!records.length) {
				showExportToast(T('当前筛选没有可导出的结果', 'No results to export under the current filter'), 'error');
				return;
			}

			try {
				if (format === 'csv') {
					if (hasErrorExportRecord()) {
						showExportToast(T('当前筛选包含失败结果，无法导出 CSV', 'Current filter includes failed results; CSV export unavailable'), 'error');
						return;
					}

					downloadTextFile('\ufeff' + buildCsvExport(records), getExportFileName('csv'), 'text/csv');
					showExportToast(T('已开始下载 CSV 文件', 'CSV download started'));
					return;
				}

				const textContent = buildTextExport(records);
				if (!textContent) {
					showExportToast(T('当前筛选没有可导出的 TXT 内容', 'No TXT content to export under the current filter'), 'error');
					return;
				}

				if (format === 'clipboard') {
					await writeTextToClipboard(textContent);
					showExportToast(T('已经将结果导出到了粘贴板', 'Results copied to clipboard'));
					return;
				}

				if (format === 'txt') {
					downloadTextFile(textContent, getExportFileName('txt'), 'text/plain');
					showExportToast(T('已开始下载 TXT 文件', 'TXT download started'));
				}
			} catch (error) {
				console.error('Failed to export results', error);
				showExportToast(format === 'clipboard' ? T('粘贴板写入失败，请检查浏览器权限', 'Clipboard write failed; check browser permissions') : T('导出失败，请稍后重试', 'Export failed; try again later'), 'error');
			}
		}

		function createInputControl(isBatch, value) {
			let control;

			if (isBatch) {
				control = document.createElement('textarea');
				control.placeholder = T('每行一个代理，例如：\nsocks5://user:pass@proxy.example.com:1080\nhttp://1.1.1.1:8080\nhttps://8.8.8.8:443\nturn://test:test@167.172.34.1:3478\nsstp://vpn:vpn@vpn986755484.opengw.net:1852', 'One proxy per line, e.g.:\nsocks5://user:pass@proxy.example.com:1080\nhttp://1.1.1.1:8080\nhttps://8.8.8.8:443\nturn://test:test@167.172.34.1:3478\nsstp://vpn:vpn@vpn986755484.opengw.net:1852');
			} else {
				control = document.createElement('input');
				control.type = 'text';
				control.placeholder = T('例如：socks5://user:pass@proxy.example.com:1080', 'e.g. socks5://user:pass@proxy.example.com:1080');
			}

			control.id = 'inputList';
			control.className = 'input-control';
			control.value = isBatch ? normalizeBatchInputValue(value || '') : (value || '');
			return control;
		}

		function swapInputMode(isBatch) {
			const currentValue = inputList.value;
			const nextValue = isBatch ? currentValue : currentValue.split('\n')[0];
			const nextControl = createInputControl(isBatch, nextValue);

			inputContainer.innerHTML = '';
			inputContainer.appendChild(nextControl);

			inputList = nextControl;
			setModeVisuals(isBatch);
			bindInputShortcut();
		}

		function formatLatency(value) {
			if (value === undefined || value === null || value === '') {
				return T('延迟未知', 'Latency unknown');
			}
			const text = String(value);
			return text.includes('ms') ? text : text + ' ms';
		}

		function getLatencyTooltipText(data) {
			const coloCode = normalizeColoCode(data?.colo || data?.exit?.colo);
			const coloText = coloCode ? 'Cloudflare ' + coloCode + T(' 机房', ' colo') : T('Cloudflare 测试机房', 'the Cloudflare test colo');
			return T('这个延迟不是你到代理的延迟，而是 ' + coloText + ' 到代理的检测延迟。', 'This is not your latency to the proxy; it is the check latency from ' + coloText + ' to the proxy.');
		}

		function setLatencyTooltip(badge, data, latencyText) {
			if (!badge) return;
			const tooltipText = getLatencyTooltipText(data);
			badge.dataset.tooltip = tooltipText;
			badge.setAttribute('aria-label', latencyText + '。' + tooltipText);
		}

		function joinUniqueValues(values, fallback) {
			const uniqueValues = Array.from(new Set(values.filter(Boolean)));
			return uniqueValues.length ? uniqueValues.join(' / ') : fallback;
		}

		function formatExitLocation(exitData) {
			let country = String(firstNonEmpty(exitData?.country, exitData?.countryCode, exitData?.country_code, exitData?.countryName, exitData?.location?.country) || '').trim();
			const cc = getExitCountryCode(exitData);
			if (cc) {
				try {
					country = new Intl.DisplayNames([document.documentElement.lang === 'en' ? 'en' : 'zh-CN'], { type: 'region' }).of(cc.toUpperCase()) || country;
				} catch { /* keep source name */ }
			}
			const cityRaw = String(firstNonEmpty(exitData?.city, exitData?.location?.city) || '').trim();
			const city = localizeGeoPart(cityRaw, document.documentElement.lang === 'en');
			return [country, city].filter(Boolean).join(' · ');
		}

		function formatExitNetwork(exitData) {
			const asn = normalizeAsn(exitData?.asn);
			const organization = String(exitData?.asOrganization || '').trim();

			if (asn && organization) {
				return asn + ' · ' + organization;
			}

			if (asn) {
				return asn;
			}

			return organization;
		}

		function getExitCountryCode(exitData) {
			const candidates = [
				exitData?.countryCode,
				exitData?.country_code,
				exitData?.countryIsoCode,
				exitData?.country_iso_code,
				exitData?.country
			];

			for (const candidate of candidates) {
				const normalized = String(candidate || '').trim().toLowerCase();
				if (/^[a-z]{2}$/.test(normalized)) {
					return normalized;
				}
			}

			return '';
		}

		function getFlagUrlFromCountryCode(countryCode) {
			const normalized = String(countryCode || '').trim().toLowerCase();
			return /^[a-z]{2}$/.test(normalized)
				? 'https://ipdata.co/flags/' + normalized + '.png'
				: '';
		}

		function getFlagUrlFromExitIps(exitIps) {
			for (const entry of exitIps) {
				const countryCode = getExitCountryCode(entry.exitData);
				if (countryCode) {
					return getFlagUrlFromCountryCode(countryCode);
				}
			}

			return '';
		}

		function updateResultFlag(itemObj, flagUrl) {
			if (!itemObj?.flag) return;

			if (flagUrl) {
				itemObj.el.classList.add('has-flag');
				itemObj.flag.style.backgroundImage = 'url("' + flagUrl + '")';
				return;
			}

			itemObj.el.classList.remove('has-flag');
			itemObj.flag.style.backgroundImage = '';
		}

		function getExitSelectionKey(exitData, fallbackIp) {
			return [
				String(exitData?.ip || fallbackIp || '').trim(),
				String(exitData?.ipType || '').trim().toLowerCase(),
				normalizeColoCode(exitData?.colo),
				String(exitData?.loc || '').trim()
			].join('|');
		}

		function buildExitDetailToggleIcon() {
			return '<svg viewBox="0 0 12 12" fill="none" aria-hidden="true" focusable="false">' +
				'<path d="M2.5 4.25L6 7.75L9.5 4.25" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path>' +
				'</svg>';
		}

		async function copyExitIp(card, rawIp) {
			const value = String(rawIp || '').trim();
			if (!value) {
				return;
			}

			try {
				await writeTextToClipboard(value);
				showToast(T('已复制落地 IP：', 'Exit IP copied: ') + value);
				card.classList.add('is-copied');
				window.setTimeout(function () {
					card.classList.remove('is-copied');
				}, 1200);
			} catch (error) {
				console.error('Failed to copy exit IP', error);
				showToast(T('复制失败，请检查浏览器权限', 'Copy failed; check browser permissions'), 'error');
			}
		}

		function renderExitList(container, exitIps) {
			container.innerHTML = '';

			if (!exitIps.length) {
				const note = document.createElement('span');
				note.className = 'result-detail is-compact';
				note.innerText = T('暂无可展示的出口详情', 'No exit details to show');
				container.appendChild(note);
				return;
			}

			const label = document.createElement('span');
			label.className = 'exit-list-label';
			label.innerText = T('落地 IP', 'Exit IP');
			container.appendChild(label);

			exitIps.forEach(function (entry) {
				const card = document.createElement('div');
				card.className = 'exit-ip-card';
				card.dataset.exitKey = getExitSelectionKey(entry.exitData, entry.ip);

				const copyButton = document.createElement('button');
				copyButton.type = 'button';
				copyButton.className = 'exit-ip-copy';
				copyButton.innerText = entry.ip;
				copyButton.title = T('点击复制 IP', 'Click to copy IP');
				copyButton.setAttribute('aria-label', T('复制落地 IP ', 'Copy exit IP ') + entry.ip);
				copyButton.addEventListener('click', function () {
					copyExitIp(card, entry.ip);
				});

				const detailToggle = document.createElement('button');
				detailToggle.type = 'button';
				detailToggle.className = 'exit-ip-detail-toggle';
				detailToggle.title = T('展开 / 收起 IP 详情', 'Expand / collapse IP details');
				detailToggle.setAttribute('aria-label', T('展开或收起落地 IP ' + entry.ip + ' 的详细信息', 'Expand or collapse details for exit IP ' + entry.ip));
				detailToggle.setAttribute('aria-expanded', 'false');
				detailToggle.innerHTML = buildExitDetailToggleIcon();
				detailToggle.addEventListener('click', function () {
					showDetails(card, entry.exitData);
				});

				card.appendChild(copyButton);
				card.appendChild(detailToggle);
				container.appendChild(card);
			});
		}

		function addResultItem(ip) {
			hideEmptyState();
			const div = document.createElement('div');
			div.className = 'result-item';
			div.innerHTML =
				'<div class="result-flag-overlay" aria-hidden="true"></div>' +
				'<div class="result-top">' +
					'<div class="result-info">' +
						'<span class="result-label">' + T('候选目标', 'Target') + '</span>' +
						buildCopyableTarget(ip) +
						'<span class="result-detail">' + T('已加入检测队列，正在等待返回结果。', 'Queued; waiting for the result.') + '</span>' +
					'</div>' +
					'<span class="status-badge status-pending">' + T('等待中', 'Pending') + '</span>' +
				'</div>' +
				'<div class="result-meta">' +
					buildMetaChip(T('准备建立检测请求', 'Preparing check request'), 'prep') +
				'</div>' +
				'<div class="exit-list"></div>' +
				'<div class="map-container-wrapper">' +
					'<div class="exit-detail-grid">' +
						'<div class="exit-detail-card exit-basic-info-card"></div>' +
						'<div class="exit-detail-card exit-security-info-card"></div>' +
					'</div>' +
				'</div>';

			resultsDiv.appendChild(div);

			const itemObj = {
				el: div,
				flag: div.querySelector('.result-flag-overlay'),
				info: div.querySelector('.result-info'),
				badge: div.querySelector('.status-badge'),
				meta: div.querySelector('.result-meta'),
				exitList: div.querySelector('.exit-list'),
				mapContainer: div.querySelector('.map-container-wrapper')
			};
			createResultRecord(ip, itemObj);
			return itemObj;
		}

		function firstNonEmpty() {
			for (let i = 0; i < arguments.length; i++) {
				const value = arguments[i];
				if (value === undefined || value === null) continue;
				const text = String(value).trim();
				if (text) return value;
			}
			return '';
		}

		function normalizeAsn(raw) {
			if (raw == null) return null;
			const s = String(raw).trim();
			if (!s) return null;
			return s.toUpperCase().startsWith('AS') ? s.toUpperCase() : 'AS' + s;
		}

		function normalizeExitData(exit) {
			if (!exit || typeof exit !== 'object') return null;

			const location = exit.location && typeof exit.location === 'object' ? exit.location : {};
			const asnInfo = exit.asn && typeof exit.asn === 'object' ? exit.asn : {};
			const company = exit.company && typeof exit.company === 'object' ? exit.company : {};
			const latitude = firstNonEmpty(exit.latitude, location.latitude);
			const longitude = firstNonEmpty(exit.longitude, location.longitude);
			const loc = firstNonEmpty(
				exit.loc,
				latitude !== '' && longitude !== '' ? String(latitude) + ',' + String(longitude) : ''
			);
			const asn = normalizeAsn(firstNonEmpty(typeof exit.asn === 'object' ? '' : exit.asn, asnInfo.asn));
			const asOrganization = firstNonEmpty(exit.asOrganization, exit.org, asnInfo.org, asnInfo.descr, asnInfo.name, company.name);
			let countryCode = firstNonEmpty(exit.countryCode, exit.country_code, location.country_code, asnInfo.country);
			if (/^[a-z]{2}$/i.test(String(countryCode || '').trim())) {
				countryCode = String(countryCode).trim().toUpperCase();
			}
			const countryName = firstNonEmpty(exit.countryName, exit.country, location.country);
			const ip = firstNonEmpty(exit.ip);

			return Object.assign({}, exit, {
				ip: ip,
				ipType: firstNonEmpty(exit.ipType, ip && String(ip).includes(':') ? 'ipv6' : (ip ? 'ipv4' : '')),
				asn: asn,
				asnInfo: asnInfo,
				asOrganization: asOrganization,
				org: firstNonEmpty(exit.org, asn ? asn + (asOrganization ? ' ' + asOrganization : '') : asOrganization),
				continent: firstNonEmpty(exit.continent, location.continent),
				country: firstNonEmpty(exit.country, countryCode, countryName),
				countryCode: countryCode,
				country_code: countryCode,
				countryName: countryName,
				region: firstNonEmpty(exit.region, exit.regionName, exit.subdivision, location.state),
				regionCode: firstNonEmpty(exit.regionCode, location.state_code),
				city: firstNonEmpty(exit.city, location.city),
				postalCode: firstNonEmpty(exit.postalCode, exit.postal_code, location.zip),
				timezone: firstNonEmpty(exit.timezone, exit.time_zone, location.timezone),
				loc: loc,
				latitude: latitude,
				longitude: longitude
			});
		}

		function normalizeCheckDataForUi(data, target) {
			const source = data || {};
			let parsed = null;
			try {
				parsed = parseProxyUrl(source.link || target);
			} catch (error) {
				parsed = null;
			}

			const exit = normalizeExitData(source.exit);
			const stack = exit && String(exit.ipType || '').toLowerCase() === 'ipv6' ? 'ipv6' : 'ipv4';
			const probeResults = {
				ipv4: { ok: false },
				ipv6: { ok: false }
			};
			if (exit && exit.ip) {
				probeResults[stack] = {
					ok: true,
					connect_ms: source.responseTime,
					exit: exit
				};
			}

			return Object.assign({}, source, {
				type: normalizeProxyType(source.type) || (parsed ? parsed.scheme : ''),
				exit: exit,
				proxyIP: parsed ? parsed.hostPlain : (source.hostname || source.candidate || target),
				portRemote: parsed ? parsed.port : (source.port || ''),
				supports_ipv4: Boolean(probeResults.ipv4.ok),
				supports_ipv6: Boolean(probeResults.ipv6.ok),
				probe_results: probeResults
			});
		}

		function getExitEntriesFromCheckData(data) {
			const exit = data && data.exit ? data.exit : null;
			if (!exit || !exit.ip) return [];
			const stack = String(exit.ipType || '').toLowerCase() === 'ipv6' ? 'ipv6' : 'ipv4';
			return [{ stack: stack, ip: exit.ip, exitData: exit }];
		}

		async function checkIP(target, itemObj, run) {
			if (isRunStopped(run)) return;
			itemObj = itemObj || addResultItem(target);
			const resultRecord = itemObj.record;

			try {
				const result = await fetchJsonWithTimeout('/api/check-socks5', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ proxy: target }) }, 30000, run?.controller.signal);
				const data = normalizeCheckDataForUi(result.payload || {
					success: false,
					error: T('检测接口没有返回有效 JSON', 'Check API returned no valid JSON')
				}, target);
				if (!result.response.ok || result.payload?.ok === false) {
					data.success = false;
					data.error = data.error || result.payload?.error || ('HTTP ' + result.response.status);
				}
				completedCount++;

				if (data.success) {
					successCount++;
					itemObj.el.className = 'result-item success';
					const latency = formatLatency(data.responseTime);
					itemObj.badge.className = 'status-badge status-success';
					itemObj.badge.innerText = latency;
					setLatencyTooltip(itemObj.badge, data, latency);

					const exitIps = getExitEntriesFromCheckData(data);
					updateResultRecordAsSuccess(resultRecord, data, exitIps);

					const locations = joinUniqueValues(exitIps.map(function (entry) {
						return formatExitLocation(entry.exitData);
					}), T('地区未知', 'Region unknown'));
					const networks = joinUniqueValues(exitIps.map(function (entry) {
						return formatExitNetwork(entry.exitData);
					}), T('ASN / 运营商未知', 'ASN / carrier unknown'));
					const flagUrl = getFlagUrlFromExitIps(exitIps);

					updateResultFlag(itemObj, flagUrl);

					itemObj.info.innerHTML =
						'<span class="result-label">' + T('候选目标', 'Target') + '</span>' +
						buildCopyableTarget(data.link || target) +
						'<span class="result-detail">' + T('代理验证通过，可继续查看出口位置和网络信息。', 'Proxy verified; see exit location and network details below.') + '</span>';

					const typeSummary = joinUniqueValues(exitIps.map(function (entry) {
						return formatExitTypeDetail(entry.exitData);
					}), T('类型未知', 'Type unknown'));
					const riskSummary = joinUniqueValues(exitIps.map(function (entry) {
						return formatExitRiskText(entry.exitData);
					}), T('未知', 'Unknown'));
					const riskModifier = getHighestExitRiskChipModifier(exitIps);
					const metaParts = [
						buildMetaChip(locations, 'location'),
						buildMetaChip(networks, 'network'),
						buildMetaChip(typeSummary, 'network', 'meta-chip-strong'),
						buildMetaChip(riskSummary, 'shield', riskModifier)
					];
					itemObj.meta.innerHTML = metaParts.join('');

					renderExitList(itemObj.exitList, exitIps);
				} else {
					updateResultRecordAsError(resultRecord, data);
					itemObj.el.className = 'result-item error';
					updateResultFlag(itemObj, '');
					itemObj.badge.className = 'status-badge status-error';
					itemObj.badge.innerText = T('不可用', 'Unavailable');
					itemObj.info.innerHTML =
						'<span class="result-label">' + T('候选目标', 'Target') + '</span>' +
						buildCopyableTarget(target) +
						'<span class="result-detail">' + T('无法通过该代理访问 www.iplocate.io，请更换目标后重试。', 'Could not reach www.iplocate.io through this proxy; try another target.') + '</span>';
					itemObj.meta.innerHTML =
						buildMetaChip(T('检测未通过', 'Check failed'), 'error', 'meta-chip-danger') +
						buildMetaChip(localizeErrorText(data.error || data.message || T('远端返回失败结果', 'Remote returned a failure'), document.documentElement.lang === 'en'), 'info');
					itemObj.exitList.innerHTML = '';
				}
			} catch (error) {
				if (isRunStopped(run)) {
					if (resultRecord) resultRecord.status = 'stopped';
					itemObj.badge.className = 'status-badge status-error';
					itemObj.badge.innerText = T('已停止', 'Stopped');
					itemObj.info.innerHTML =
						'<span class="result-label">' + T('候选目标', 'Target') + '</span>' +
						buildCopyableTarget(target) +
						'<span class="result-detail">' + T('检测已手动停止，未继续请求该代理。', 'Stopped manually; this proxy was not checked further.') + '</span>';
					itemObj.meta.innerHTML = buildMetaChip(T('已停止', 'Stopped'), 'info');
					itemObj.exitList.innerHTML = '';
					updateProgress();
					updateResultFilters();
					return;
				}
				completedCount++;
				updateResultRecordAsError(resultRecord, null);
				itemObj.el.className = 'result-item error';
				updateResultFlag(itemObj, '');
				itemObj.badge.className = 'status-badge status-error';
				itemObj.badge.innerText = T('失败', 'Failed');
				itemObj.info.innerHTML =
					'<span class="result-label">' + T('候选目标', 'Target') + '</span>' +
					buildCopyableTarget(target) +
					'<span class="result-detail">' + T('检测请求执行失败，可能是接口异常或网络中断。', 'Check request failed; API error or network interruption.') + '</span>';
				itemObj.meta.innerHTML =
					buildMetaChip(T('请求异常', 'Request error'), 'error', 'meta-chip-danger') +
					buildMetaChip(error && error.name === 'AbortError' ? T('检测请求超时', 'Check request timed out') : T('请稍后重试', 'Please retry later'), 'retry');
				itemObj.exitList.innerHTML = '';
			}

			updateProgress();
			updateResultFilters();
		}

		function showDetails(card, exitData) {
			const item = card.closest('.result-item');
			const container = item.querySelector('.map-container-wrapper');
			const isOpen = container.style.display === 'block';
			const nextSelectionKey = card.dataset.exitKey || getExitSelectionKey(exitData);
			const isSameSelection = isOpen && container.dataset.activeExitKey === nextSelectionKey;
			const toggle = card.querySelector('.exit-ip-detail-toggle');

			document.querySelectorAll('.map-container-wrapper').forEach(function (panel) {
				if (panel !== container) {
					panel.style.display = 'none';
					panel.dataset.activeExitKey = '';
				}
			});
			document.querySelectorAll('.exit-ip-card.is-active').forEach(function (activeCard) {
				activeCard.classList.remove('is-active');
				const activeToggle = activeCard.querySelector('.exit-ip-detail-toggle');
				if (activeToggle) {
					activeToggle.setAttribute('aria-expanded', 'false');
				}
			});

			if (isSameSelection) {
				container.style.display = 'none';
				container.dataset.activeExitKey = '';
				if (toggle) {
					toggle.setAttribute('aria-expanded', 'false');
				}
				return;
			}

			container.dataset.activeExitKey = nextSelectionKey;
			card.classList.add('is-active');
			if (toggle) {
				toggle.setAttribute('aria-expanded', 'true');
			}
			renderExitDetailPanel(container, exitData);
			container.style.display = 'block';
		}

		batchMode.addEventListener('change', function () {
			swapInputMode(batchMode.checked);
		});

		filterToggle.addEventListener('click', function () {
			isFilterPanelExpanded = !isFilterPanelExpanded;
			updateResultFilters();
		});

		primaryFilterGroup.addEventListener('click', function (event) {
			const button = event.target.closest('[data-primary-filter]');
			if (!button || button.disabled) return;

			activePrimaryFilter = button.dataset.primaryFilter || 'all';
			activeCountryFilter = 'all';
			updateResultFilters();
		});

		protocolFilterGroup.addEventListener('click', function (event) {
			const button = event.target.closest('[data-protocol-filter]');
			if (!button || button.disabled) return;

			toggleProtocolFilter(button.dataset.protocolFilter || '');
			activeCountryFilter = 'all';
			updateResultFilters();
		});

		countryFilterGroup.addEventListener('click', function (event) {
			const button = event.target.closest('[data-country-filter]');
			if (!button) return;

			activeCountryFilter = button.dataset.countryFilter || 'all';
			updateResultFilters();
		});

		if (exportGroup) {
			exportGroup.addEventListener('click', function (event) {
				const button = event.target.closest('[data-export-format]');
				if (!button) return;

				handleExport(button.dataset.exportFormat || '');
			});
		}

		resultsDiv.addEventListener('click', handleCopyTargetClick);

		checkBtn.addEventListener('click', async function () {
			if (activeRun) {
				stopActiveRun();
				return;
			}

			const value = batchMode.checked ? normalizeBatchInputValue(inputList.value) : stripTargetLabel(inputList.value);
			if (!value) return;

			const lines = batchMode.checked
				? uniqueTargets(normalizeBatchInputValue(value).split('\n').map(function (line) { return line.trim(); }).filter(Boolean))
				: [value];

			inputList.value = batchMode.checked ? lines.join('\n') : value;

			resultsDiv.innerHTML = '';
			resetResultFilters();
			progressBar.style.width = '0%';
			progressText.innerText = T('正在解析目标...', 'Resolving targets...');
			showEmptyState(T('正在准备检测', 'Preparing'), T('正在解析你输入的目标，请稍候。', 'Resolving your targets, please wait.'));

			completedCount = 0;
			successCount = 0;
			totalTargets = 0;
			inputCount = lines.length;

			const run = {
				controller: new AbortController(),
				cancelled: false
			};
			activeRun = run;
			setCheckButtonRunning(true);
			setAppState('resolving');

			try {
				const resolveJobs = [];
				const targetGroups = lines.map(function (line) {
					const directTarget = getDirectProxyTarget(line);
					if (directTarget) {
						return [directTarget];
					}

					const group = [];
					resolveJobs.push({ line, group });
					return group;
				});

				if (batchMode.checked) {
					await resolveBatchJobs(resolveJobs, run);
				} else {
					for (const job of resolveJobs) {
						await resolveSingleJob(job, run);
					}
				}
				throwIfRunStopped(run);

				const allResolvedTargets = [];
				pushResolvedTargets(targetGroups, allResolvedTargets);

				if (allResolvedTargets.length > 0) {
					totalTargets = allResolvedTargets.length;
					setAppState('running');
					updateProgress();
					throwIfRunStopped(run);

					let checkJobs = [];
					isCreatingResultBatch = true;
					try {
						checkJobs = allResolvedTargets.map(function (target) {
							return {
								target: target,
								itemObj: addResultItem(target)
							};
						});
					} finally {
						isCreatingResultBatch = false;
					}
					updateResultFilters();

					await runWithConcurrency(checkJobs, CHECK_CONCURRENCY, function (job) {
						return checkIP(job.target, job.itemObj, run);
					}, run);
					throwIfRunStopped(run);

					const failCount = Math.max(totalTargets - successCount, 0);
					progressText.innerText = T('总计 ' + totalTargets + ' · 有效 ' + successCount + ' · 失败 ' + failCount, 'Total ' + totalTargets + ' · valid ' + successCount + ' · failed ' + failCount);
					setAppState('done');
				} else {
					progressText.innerText = T('未解析到目标', 'No targets resolved');
					showEmptyState(T('没有可检测的候选目标', 'No checkable targets'), T('请检查输入格式，或确认域名是否存在 A / AAAA 记录。', 'Check the input format, or whether the domain has A / AAAA records.'));
					setAppState('empty');
				}
			} catch (error) {
				if (isRunStopped(run) || error?.name === 'AbortError') {
					progressText.innerText = T('已停止 · 已完成 ' + completedCount + ' / ' + totalTargets + ' · 有效 ' + successCount, 'Stopped · ' + completedCount + ' / ' + totalTargets + ' done · ' + successCount + ' valid');
					setAppState('stopped');
				} else {
					console.error(error);
					progressText.innerText = T('系统错误', 'System error');
					showEmptyState(T('检测流程中断', 'Check interrupted'), T('请求过程中发生异常，请稍后重试。', 'An error occurred during the request; try again later.'));
					setAppState('error');
				}
			} finally {
				if (activeRun === run) activeRun = null;
				setCheckButtonRunning(false);
			}
		});


		// 语言切换时按已存 record 重绘结果卡（信息/徽标/meta/落地 IP/已展开详情），不重跑检测
		function rerenderResultCards() {
			resultRecords.forEach(function (record) {
				const el = record.el;
				if (!el) return;
				const info = el.querySelector('.result-info');
				const badge = el.querySelector('.status-badge');
				const meta = el.querySelector('.result-meta');
				const exitList = el.querySelector('.exit-list');
				const data = record.data;
				if (record.status === 'success' && data) {
					const exitIps = record.exitIps || [];
					const latency = formatLatency(data.responseTime);
					if (badge) {
						badge.className = 'status-badge status-success';
						badge.innerText = latency;
						setLatencyTooltip(badge, data, latency);
					}
					if (info) info.innerHTML =
						'<span class="result-label">' + T('候选目标', 'Target') + '</span>' +
						buildCopyableTarget(data.link || record.target) +
						'<span class="result-detail">' + T('代理验证通过，可继续查看出口位置和网络信息。', 'Proxy verified; see exit location and network details below.') + '</span>';
					if (meta) meta.innerHTML = [
						buildMetaChip(joinUniqueValues(exitIps.map(function (e) { return formatExitLocation(e.exitData); }), T('地区未知', 'Region unknown')), 'location'),
						buildMetaChip(joinUniqueValues(exitIps.map(function (e) { return formatExitNetwork(e.exitData); }), T('ASN / 运营商未知', 'ASN / carrier unknown')), 'network'),
						buildMetaChip(joinUniqueValues(exitIps.map(function (e) { return formatExitTypeDetail(e.exitData); }), T('类型未知', 'Type unknown')), 'network', 'meta-chip-strong'),
						buildMetaChip(joinUniqueValues(exitIps.map(function (e) { return formatExitRiskText(e.exitData); }), T('未知', 'Unknown')), 'shield', getHighestExitRiskChipModifier(exitIps))
					].join('');
					if (exitList) renderExitList(exitList, exitIps);
					const container = el.querySelector('.map-container-wrapper');
					if (container && container.style.display === 'block' && container.dataset.activeExitKey) {
						const active = exitIps.find(function (e) { return getExitSelectionKey(e.exitData, e.ip) === container.dataset.activeExitKey; });
						if (active) {
							renderExitDetailPanel(container, active.exitData);
							const card = exitList?.querySelector('[data-exit-key="' + CSS.escape(container.dataset.activeExitKey) + '"]');
							if (card) {
								card.classList.add('is-active');
								card.querySelector('.exit-ip-detail-toggle')?.setAttribute('aria-expanded', 'true');
							}
						}
					}
				} else if (record.status === 'stopped') {
					if (badge) { badge.className = 'status-badge status-error'; badge.innerText = T('已停止', 'Stopped'); }
					if (info) info.innerHTML =
						'<span class="result-label">' + T('候选目标', 'Target') + '</span>' +
						buildCopyableTarget(record.target) +
						'<span class="result-detail">' + T('检测已手动停止，未继续请求该代理。', 'Stopped manually; this proxy was not checked further.') + '</span>';
					if (meta) meta.innerHTML = buildMetaChip(T('已停止', 'Stopped'), 'info');
				} else if (record.status === 'error') {
					if (badge) { badge.className = 'status-badge status-error'; badge.innerText = data ? T('不可用', 'Unavailable') : T('失败', 'Failed'); }
					if (info) info.innerHTML =
						'<span class="result-label">' + T('候选目标', 'Target') + '</span>' +
						buildCopyableTarget(record.target) +
						'<span class="result-detail">' + (data
							? T('无法通过该代理访问 www.iplocate.io，请更换目标后重试。', 'Could not reach www.iplocate.io through this proxy; try another target.')
							: T('检测请求执行失败，可能是接口异常或网络中断。', 'Check request failed; API error or network interruption.')) + '</span>';
					if (meta) meta.innerHTML = data
						? buildMetaChip(T('检测未通过', 'Check failed'), 'error', 'meta-chip-danger') +
							buildMetaChip(localizeErrorText(data.error || data.message || T('远端返回失败结果', 'Remote returned a failure'), document.documentElement.lang === 'en'), 'info')
						: buildMetaChip(T('请求异常', 'Request error'), 'error', 'meta-chip-danger') +
							buildMetaChip(T('请稍后重试', 'Please retry later'), 'retry');
				} else {
					if (badge) { badge.className = 'status-badge status-pending'; badge.innerText = T('等待中', 'Pending'); }
					if (info) info.innerHTML =
						'<span class="result-label">' + T('候选目标', 'Target') + '</span>' +
						buildCopyableTarget(record.target) +
						'<span class="result-detail">' + T('已加入检测队列，正在等待返回结果。', 'Queued; waiting for the result.') + '</span>';
					if (meta) meta.innerHTML = buildMetaChip(T('准备建立检测请求', 'Preparing check request'), 'prep');
				}
			});
		}

		s5Rerender = function () {
			setModeVisuals(Boolean(batchMode.checked));
			setCheckButtonRunning(Boolean(activeRun));
			// 输入框 placeholder 随语言（保留已输入内容）
			const currentInput = document.getElementById('inputList');
			if (currentInput) {
				currentInput.placeholder = batchMode.checked
					? T('每行一个代理，例如：\nsocks5://user:pass@proxy.example.com:1080\nhttp://1.1.1.1:8080\nhttps://8.8.8.8:443\nturn://test:test@167.172.34.1:3478\nsstp://vpn:vpn@vpn986755484.opengw.net:1852', 'One proxy per line, e.g.:\nsocks5://user:pass@proxy.example.com:1080\nhttp://1.1.1.1:8080\nhttps://8.8.8.8:443\nturn://test:test@167.172.34.1:3478\nsstp://vpn:vpn@vpn986755484.opengw.net:1852')
					: T('例如：socks5://user:pass@proxy.example.com:1080', 'e.g. socks5://user:pass@proxy.example.com:1080');
			}
			renderDashboard();
			updateResultFilters();
			rerenderResultCards();
			// 进度/空状态按当前 appState 恢复（静态 i18n 会先把它们重置为 idle 文案）
			const failCount = Math.max(totalTargets - successCount, 0);
			if (appState === 'done') {
				progressText.innerText = T('总计 ' + totalTargets + ' · 有效 ' + successCount + ' · 失败 ' + failCount, 'Total ' + totalTargets + ' · valid ' + successCount + ' · failed ' + failCount);
			} else if (appState === 'stopped') {
				progressText.innerText = T('已停止 · 已完成 ' + completedCount + ' / ' + totalTargets + ' · 有效 ' + successCount, 'Stopped · ' + completedCount + ' / ' + totalTargets + ' done · ' + successCount + ' valid');
			} else if (appState === 'running' || appState === 'resolving') {
				progressText.innerText = completedCount + ' / ' + totalTargets;
			} else if (appState === 'empty') {
				progressText.innerText = T('未解析到目标', 'No targets resolved');
				showEmptyState(T('没有可检测的候选目标', 'No checkable targets'), T('请检查输入格式，或确认域名是否存在 A / AAAA 记录。', 'Check the input format, or whether the domain has A / AAAA records.'));
			} else if (appState === 'error') {
				progressText.innerText = T('系统错误', 'System error');
				showEmptyState(T('检测流程中断', 'Check interrupted'), T('请求过程中发生异常，请稍后重试。', 'An error occurred during the request; try again later.'));
			} else if (!resultRecords.length) {
				showEmptyState(T('等待开始检测', 'Waiting to start'), T('输入目标后，检测结果和出口信息会在这里展示。', 'Enter targets and results plus exit info will show here.'));
				progressText.innerText = T('尚未开始', 'Not started');
			}
			backendServicePromise = null;
			loadBackendServiceInfo();
		};
		setModeVisuals(false);
		bindInputShortcut();
		renderDashboard();
		updateResultFilters();
		loadCfLocations();
		loadBackendServiceInfo();
		if (initialParam && String(initialParam).length > 3) {
			inputList.value = String(initialParam);
			checkBtn.click();
		}
		return;
	}
	if (initialParam && initialParam !== s5RefAutoParam) {
		s5RefAutoParam = initialParam;
		const input = document.getElementById('inputList');
		const btn = document.getElementById('checkBtn');
		if (input && btn) {
			input.value = String(initialParam);
			btn.click();
		}
	}
}

export function rerenderSocks5Ref() {
	if (s5Rerender) s5Rerender();
}
