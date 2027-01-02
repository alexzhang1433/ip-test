// 节点所在地 / 运营商本地化：英文保持 ping.pe 原文（如 China, Chengdu），中文翻译国家/州省/城市。

const COUNTRY_ZH = {
  Argentina: "阿根廷",
  Australia: "澳大利亚",
  Austria: "奥地利",
  Azerbaijan: "阿塞拜疆",
  Bangladesh: "孟加拉国",
  Brazil: "巴西",
  Canada: "加拿大",
  Chile: "智利",
  China: "中国",
  Colombia: "哥伦比亚",
  Croatia: "克罗地亚",
  Cyprus: "塞浦路斯",
  Finland: "芬兰",
  France: "法国",
  Germany: "德国",
  Ghana: "加纳",
  Greece: "希腊",
  "Hong Kong": "中国香港",
  India: "印度",
  Indonesia: "印度尼西亚",
  Iran: "伊朗",
  Ireland: "爱尔兰",
  Israel: "以色列",
  Italy: "意大利",
  Japan: "日本",
  Kenya: "肯尼亚",
  Kosovo: "科索沃",
  Mongolia: "蒙古",
  Morocco: "摩洛哥",
  Netherlands: "荷兰",
  Nigeria: "尼日利亚",
  Norway: "挪威",
  Pakistan: "巴基斯坦",
  Paraguay: "巴拉圭",
  Poland: "波兰",
  "Puerto Rico": "波多黎各",
  Romania: "罗马尼亚",
  Singapore: "新加坡",
  Slovenia: "斯洛文尼亚",
  "South Africa": "南非",
  Spain: "西班牙",
  Sweden: "瑞典",
  Switzerland: "瑞士",
  Taiwan: "中国台湾",
  Thailand: "泰国",
  Turkey: "土耳其",
  UAE: "阿联酋",
  UK: "英国",
  USA: "美国",
  Ukraine: "乌克兰",
  Vietnam: "越南",
};

// 城市 / 州省 / 地区中文名（同名项在英文模式不改写）。
const PLACE_ZH = {
  "Buenos Aires": "布宜诺斯艾利斯",
  Sydney: "悉尼",
  Vienna: "维也纳",
  Baku: "巴库",
  Chittagong: "吉大港",
  Dhaka: "达卡",
  Jessore: "杰索尔",
  Barueri: "巴鲁埃里",
  Fortaleza: "福塔莱萨",
  "Sao Paulo": "圣保罗",
  BC: "不列颠哥伦比亚",
  Vancouver: "温哥华",
  ON: "安大略",
  Toronto: "多伦多",
  QC: "魁北克",
  Montreal: "蒙特利尔",
  Santiago: "圣地亚哥",
  Chengdu: "成都",
  Chongqing: "重庆",
  Guangzhou: "广州",
  Jiangsu: "江苏",
  Lishui: "丽水",
  Nanjing: "南京",
  Qingdao: "青岛",
  Shanghai: "上海",
  Barranquilla: "巴兰基亚",
  Zagreb: "萨格勒布",
  Limassol: "利马索尔",
  Helsinki: "赫尔辛基",
  Paris: "巴黎",
  Rennes: "雷恩",
  Berlin: "柏林",
  Frankfurt: "法兰克福",
  Nuremberg: "纽伦堡",
  Accra: "阿克拉",
  Athens: "雅典",
  Bengaluru: "班加罗尔",
  Chennai: "金奈",
  Delhi: "德里",
  Mumbai: "孟买",
  Noida: "诺伊达",
  Bandung: "万隆",
  Bogor: "茂物",
  Jakarta: "雅加达",
  Tabriz: "大不里士",
  Tehran: "德黑兰",
  Dublin: "都柏林",
  "Tel Aviv": "特拉维夫",
  Milan: "米兰",
  Tokyo: "东京",
  Nairobi: "内罗毕",
  Prishtine: "普里什蒂纳",
  Ulaanbaatar: "乌兰巴托",
  Fez: "非斯",
  Amsterdam: "阿姆斯特丹",
  Eindhoven: "埃因霍温",
  Eygelshoven: "艾赫尔斯霍芬",
  Steenbergen: "斯滕贝亨",
  Lagos: "拉各斯",
  Sandefjord: "桑讷菲尤尔",
  Karachi: "卡拉奇",
  "C.D.E.": "埃斯特城",
  Warsaw: "华沙",
  Wyszkow: "维什库夫",
  "San Juan": "圣胡安",
  Bacau: "巴克乌",
  Bucharest: "布加勒斯特",
  Maribor: "马里博尔",
  Johannesburg: "约翰内斯堡",
  Madrid: "马德里",
  Stockholm: "斯德哥尔摩",
  Zurich: "苏黎世",
  Taichung: "台中",
  Taipei: "台北",
  Bangkok: "曼谷",
  Ankara: "安卡拉",
  Istanbul: "伊斯坦布尔",
  Dubai: "迪拜",
  London: "伦敦",
  Manchester: "曼彻斯特",
  Newcastle: "纽卡斯尔",
  Slough: "斯劳",
  CA: "加利福尼亚",
  CO: "科罗拉多",
  FL: "佛罗里达",
  IL: "伊利诺伊",
  MI: "密歇根",
  MO: "密苏里",
  NJ: "新泽西",
  NY: "纽约",
  OH: "俄亥俄",
  TX: "得克萨斯",
  UT: "犹他",
  VA: "弗吉尼亚",
  WA: "华盛顿",
  Fremont: "弗里蒙特",
  "Los Angeles": "洛杉矶",
  "San Francisco": "旧金山",
  "Santa Clara": "圣克拉拉",
  Denver: "丹佛",
  Miami: "迈阿密",
  Chicago: "芝加哥",
  Detroit: "底特律",
  "Grand Rapids": "大急流城",
  Southfield: "南菲尔德",
  "Kansas City": "堪萨斯城",
  Secaucus: "锡考克斯",
  Buffalo: "布法罗",
  "New York": "纽约",
  Ottoville: "奥托维尔",
  Dallas: "达拉斯",
  "Fort Worth": "沃思堡",
  Houston: "休斯敦",
  "Salt Lake City": "盐湖城",
  Ashburn: "阿什本",
  Seattle: "西雅图",
  Kyiv: "基辅",
  Hanoi: "河内",
};

const PROVIDER_ZH = {
  Tencent: "腾讯云",
  Aliyun: "阿里云",
  "China Telecom": "中国电信",
  "China Unicom": "中国联通",
  "China Mobile": "中国移动",
};

export function formatNodeLocation(location, isEn) {
  const raw = String(location || "").trim();
  if (!raw) return isEn ? "China" : "中国";
  if (isEn) return raw;
  if (/^China,\s*/i.test(raw)) {
    const city = raw.replace(/^China,\s*/i, "").trim();
    return PLACE_ZH[city] || PLACE_ZH[city.replace(/\s+/g, " ")] || city;
  }
  const parts = raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (!parts.length) return "中国";
  return parts
    .map((part, idx) => {
      if (idx === 0) return COUNTRY_ZH[part] || PLACE_ZH[part] || part;
      return PLACE_ZH[part] || part;
    })
    .join(", ");
}

// 国内探针（ipip/腾讯）归属地是中文省/市名，英文界面靠这张表翻译，
// 不拿国外库的首都默认坐标反查区县（假精度）。未收录的市在英文模式会被
// localizeGeoPart 丢弃、只留省级，宁可少一级也不混排/造假。
const CN_PLACE_EN = {
  // 省级
  北京: "Beijing", 天津: "Tianjin", 上海: "Shanghai", 重庆: "Chongqing",
  河北: "Hebei", 山西: "Shanxi", 辽宁: "Liaoning", 吉林: "Jilin",
  黑龙江: "Heilongjiang", 江苏: "Jiangsu", 浙江: "Zhejiang", 安徽: "Anhui",
  福建: "Fujian", 江西: "Jiangxi", 山东: "Shandong", 河南: "Henan",
  湖北: "Hubei", 湖南: "Hunan", 广东: "Guangdong", 海南: "Hainan",
  四川: "Sichuan", 贵州: "Guizhou", 云南: "Yunnan", 陕西: "Shaanxi",
  甘肃: "Gansu", 青海: "Qinghai", 内蒙古: "Inner Mongolia", 广西: "Guangxi",
  西藏: "Tibet", 宁夏: "Ningxia", 新疆: "Xinjiang",
  // 省会与主要城市
  石家庄: "Shijiazhuang", 唐山: "Tangshan", 秦皇岛: "Qinhuangdao", 邯郸: "Handan",
  保定: "Baoding", 太原: "Taiyuan", 大同: "Datong", 沈阳: "Shenyang",
  大连: "Dalian", 鞍山: "Anshan", 长春: "Changchun", 哈尔滨: "Harbin",
  南京: "Nanjing", 无锡: "Wuxi", 徐州: "Xuzhou", 常州: "Changzhou",
  苏州: "Suzhou", 南通: "Nantong", 扬州: "Yangzhou", 镇江: "Zhenjiang",
  杭州: "Hangzhou", 宁波: "Ningbo", 温州: "Wenzhou", 嘉兴: "Jiaxing",
  湖州: "Huzhou", 绍兴: "Shaoxing", 金华: "Jinhua", 台州: "Taizhou",
  丽水: "Lishui", 合肥: "Hefei", 芜湖: "Wuhu", 福州: "Fuzhou",
  厦门: "Xiamen", 泉州: "Quanzhou", 南昌: "Nanchang", 九江: "Jiujiang",
  赣州: "Ganzhou", 济南: "Jinan", 青岛: "Qingdao", 烟台: "Yantai",
  潍坊: "Weifang", 济宁: "Jining", 临沂: "Linyi", 郑州: "Zhengzhou",
  洛阳: "Luoyang", 开封: "Kaifeng", 新乡: "Xinxiang", 武汉: "Wuhan",
  宜昌: "Yichang", 襄阳: "Xiangyang", 长沙: "Changsha", 株洲: "Zhuzhou",
  湘潭: "Xiangtan", 衡阳: "Hengyang", 广州: "Guangzhou", 深圳: "Shenzhen",
  珠海: "Zhuhai", 汕头: "Shantou", 佛山: "Foshan", 惠州: "Huizhou",
  东莞: "Dongguan", 中山: "Zhongshan", 江门: "Jiangmen", 湛江: "Zhanjiang",
  肇庆: "Zhaoqing", 南宁: "Nanning", 柳州: "Liuzhou", 桂林: "Guilin",
  梧州: "Wuzhou", 北海: "Beihai", 钦州: "Qinzhou", 贵港: "Guigang",
  玉林: "Yulin", 百色: "Baise", 河池: "Hechi", 海口: "Haikou",
  三亚: "Sanya", 成都: "Chengdu", 绵阳: "Mianyang", 德阳: "Deyang",
  乐山: "Leshan", 贵阳: "Guiyang", 遵义: "Zunyi", 昆明: "Kunming",
  曲靖: "Qujing", 大理: "Dali", 拉萨: "Lhasa", 西安: "Xi'an",
  宝鸡: "Baoji", 咸阳: "Xianyang", 兰州: "Lanzhou", 西宁: "Xining",
  银川: "Yinchuan", 乌鲁木齐: "Urumqi", 呼和浩特: "Hohhot", 包头: "Baotou",
  鄂尔多斯: "Ordos",
  // 国内探针归属地尾巴的运营商
  电信: "China Telecom", 联通: "China Unicom", 移动: "China Mobile",
  广电: "China Broadnet", 铁通: "China Tietong",
};
// 国外库给的英文省级全称 → 中文（中文界面翻译用）
const CN_PLACE_ZH_ALIAS = {
  "Guangxi Zhuang Autonomous Region": "广西",
  "Inner Mongolia Autonomous Region": "内蒙古",
  "Ningxia Hui Autonomous Region": "宁夏",
  "Xinjiang Uygur Autonomous Region": "新疆",
  "Xinjiang Uyghur Autonomous Region": "新疆",
  "Tibet Autonomous Region": "西藏",
  Xizang: "西藏",
  "Shaanxi Province": "陕西",
};
const CN_PLACE_ZH = { ...CN_PLACE_ZH_ALIAS };
for (const [zh, en] of Object.entries(CN_PLACE_EN)) {
  if (!(en in CN_PLACE_ZH)) CN_PLACE_ZH[en] = zh;
}

const PLACE_EN = {};
for (const [en, zh] of Object.entries({ ...COUNTRY_ZH, ...PLACE_ZH })) {
  if (!(zh in PLACE_EN)) PLACE_EN[zh] = en;
}
Object.assign(PLACE_EN, CN_PLACE_EN);
// 东京都/大阪府等带行政后缀的常见译名，逆地理中文名转英文时用
Object.assign(PLACE_EN, {
  "东京都": "Tokyo", "大阪府": "Osaka", "京都府": "Kyoto", "北海道": "Hokkaido",
  "千叶县": "Chiba", "神奈川县": "Kanagawa", "埼玉县": "Saitama", "爱知县": "Aichi",
  "福冈县": "Fukuoka", "兵库县": "Hyogo", "中野区": "Nakano", "新宿区": "Shinjuku",
  "涩谷区": "Shibuya", "港区": "Minato", "千代田区": "Chiyoda", "中央区": "Chuo",
  "印西市": "Inzai", "千叶市": "Chiba", "横滨市": "Yokohama", "川崎市": "Kawasaki",
});

/** 单个地名按界面语言转换：已知译名互译，未知原样返回（调用方再按文字脚本过滤混排）。 */
export function localizePlaceName(name, isEn) {
  const raw = String(name || "").trim();
  if (!raw) return "";
  // "中野区 (Tokyo)" 这类上游混排：英文取括号内，中文取括号外
  const paren = raw.match(/^(.+?)\s*\(([A-Za-z][^)]*)\)\s*$/);
  if (paren) return isEn ? paren[2].trim() : paren[1].trim();
  if (isEn) {
    if (PLACE_EN[raw]) return PLACE_EN[raw];
    // 国内探针带行政后缀的写法：广西壮族自治区 / 广东省 / 柳州市 → 查表名
    const bare = raw.replace(
      /(壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区|自治州|地区|省|市)$/u,
      "",
    );
    return PLACE_EN[bare] || raw;
  }
  return COUNTRY_ZH[raw] || PLACE_ZH[raw] || CN_PLACE_ZH[raw] || raw;
}

export function formatNodeProvider(provider, isEn) {
  const raw = String(provider || "").trim();
  if (!raw) return "-";
  return isEn ? raw : PROVIDER_ZH[raw] || raw;
}
