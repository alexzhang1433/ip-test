import { json, intel, isIp, isDomain } from "../_lib.js";

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const target = (url.searchParams.get("target") || request.headers.get("cf-connecting-ip") || "").trim();
  const lang = url.searchParams.get("lang") || "zh";
  if (!target) return json({ ok: false, error: "缺少 target" }, 400);
  if (!isIp(target) && !isDomain(target)) return json({ ok: false, error: "target 需为合法 IP 或域名" }, 400);
  if (lang !== "zh" && lang !== "en") return json({ ok: false, error: "lang 仅支持 zh/en" }, 400);
  try {
    const data = await intel(target, lang);
    return json({ ...data, countryName: data.country });
  } catch (e) {
    // 上游查询失败回 200 + ok:false，避免浏览器控制台红字；参数非法才用 400
    return json({ ok: false, error: String((e && e.message) || e) }, 200);
  }
}
