// 把 geo-locations.json 按国家分片：index.json 只含国家名，选国家后按需下分片
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
const data = JSON.parse(readFileSync("scripts/geo-locations.source.json", "utf8"));
rmSync("public/data/geo", { recursive: true, force: true });
mkdirSync("public/data/geo", { recursive: true });
const index = {};
for (const [cc, v] of Object.entries(data)) {
	index[cc] = v.n;
	writeFileSync(`public/data/geo/${cc}.json`, JSON.stringify(v));
}
writeFileSync("public/data/geo/index.json", JSON.stringify(index));
console.log(Object.keys(index).length, "shards");
