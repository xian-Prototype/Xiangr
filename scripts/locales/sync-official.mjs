// 从 MilkyWayIdle 官方客户端抓取各语言的语言包，生成物品/动作名称的 TS 译文文件
// 用法：node scripts/locales/sync-official.mjs
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const GAME_ORIGIN = "https://www.milkywayidle.com"
const LANGS = ["ja", "ko", "fr", "es", "pt", "ru"]
/** 官方语言包里的命名空间 → 项目 data.json 里对应的详情表 */
const NAMESPACES = {
  itemNames: "itemDetailMap",
  actionNames: "actionDetailMap",
  skillNames: "skillDetailMap",
  abilityNames: "abilityDetailMap",
  monsterNames: "monsterDetailMap"
}

async function fetchText(url) {
  const res = await fetch(url)
  if (!res.ok) {
    throw new Error(`请求失败 ${res.status}: ${url}`)
  }
  return res.text()
}

/** 解析 index.html 里 webpack runtime 的 chunk 哈希表 */
function parseChunkHashes(html) {
  const match = html.match(/\+\{([^}]+)\}\[e\]\+"\.chunk\.js"/)
  if (!match) {
    throw new Error("未能从 index.html 中解析 chunk 哈希表")
  }
  const hashes = {}
  for (const item of match[1].split(",")) {
    const [id, hash] = item.split(":").map(text => text.trim().replace(/"/g, ""))
    hashes[id] = hash
  }
  return hashes
}

/** 解析 main chunk 里 ./{lang}/index.js 对应的 [模块号, chunk 号] */
function parseLocaleChunkMap(mainJs) {
  const map = {}
  const regex = /"\.\/([a-z-]+)\/index\.js":\[(\d+),(\d+)\]/gi
  let match = regex.exec(mainJs)
  while (match) {
    map[match[1]] = match[3]
    match = regex.exec(mainJs)
  }
  return map
}

/** 解析 JS 字符串字面量里的转义（兼容 \uXXXX、\xXX 与 \'） */
function decodeJsString(text) {
  return text.replace(/\\(u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|.)/g, (_, esc) => {
    if (esc[0] === "u" || esc[0] === "x") {
      return String.fromCharCode(Number.parseInt(esc.slice(1), 16))
    }
    switch (esc) {
      case "n": return "\n"
      case "t": return "\t"
      case "r": return "\r"
      default: return esc
    }
  })
}

/** 取出语言包里 itemNames / actionNames 对象的源码片段（跳过字符串，按大括号配对） */
function extractObject(js, key) {
  const start = js.indexOf(`${key}:{`)
  if (start === -1) {
    return ""
  }
  const begin = js.indexOf("{", start)
  let depth = 0
  let inString = false
  let escaped = false
  for (let i = begin; i < js.length; i++) {
    const char = js[i]
    if (inString) {
      if (escaped) {
        escaped = false
      } else if (char === "\\") {
        escaped = true
      } else if (char === "\"") {
        inString = false
      }
      continue
    }
    if (char === "\"") {
      inString = true
    } else if (char === "{") {
      depth++
    } else if (char === "}") {
      depth--
      if (depth === 0) {
        return js.slice(begin + 1, i)
      }
    }
  }
  return ""
}

/** 从语言包里抽取 hrid → 译名（只取名称，不含描述） */
function parseNames(chunkJs) {
  const source = Object.keys(NAMESPACES)
    .map(key => extractObject(chunkJs, key))
    .join(",")
  const result = {}
  const regex = /"(\/(?:items|actions|skills|abilities|monsters)\/[\w/]+)":"((?:[^"\\]|\\.)*)"/gi
  let match = regex.exec(source)
  while (match) {
    result[match[1]] = decodeJsString(match[2])
    match = regex.exec(source)
  }
  return result
}

/** 把 hrid 译名转换成「英文名 → 译名」，与项目现有语言包结构保持一致 */
function buildLocaleObject(names, detailMap) {
  const output = {}
  for (const hrid of Object.keys(names)) {
    const detail = detailMap?.[hrid]
    if (detail?.name) {
      output[detail.name] = names[hrid]
    }
  }
  return Object.keys(output).sort().reduce((result, key) => {
    result[key] = output[key]
    return result
  }, {})
}

function writeLocaleFile(lang, data) {
  const body = Object.entries(data)
    .map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)}`)
    .join(",\n")
  const content = `// 由 scripts/locales/sync-official.mjs 自动生成，译文来自 MilkyWayIdle 官方客户端\n// 仅包含物品与动作名称，其余界面文案回退英文\nexport default {\n${body}\n}\n`
  const target = path.join(ROOT, "src", "locales", "lang", `${lang}.ts`)
  fs.writeFileSync(target, content, "utf8")
  return Object.keys(data).length
}

async function main() {
  const html = await fetchText(`${GAME_ORIGIN}/`)
  const hashes = parseChunkHashes(html)
  const mainMatch = html.match(/src="(\/static\/js\/main\.[a-z0-9]+\.chunk\.js)"/)
  if (!mainMatch) {
    throw new Error("未能从 index.html 中解析 main chunk 地址")
  }
  const mainJs = await fetchText(`${GAME_ORIGIN}${mainMatch[1]}`)
  const localeChunks = parseLocaleChunkMap(mainJs)
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, "public", "data", "data.json"), "utf8"))

  for (const lang of LANGS) {
    const chunkId = localeChunks[lang]
    if (!chunkId || !hashes[chunkId]) {
      console.warn(`跳过 ${lang}：未找到对应的 chunk`)
      continue
    }
    const url = `${GAME_ORIGIN}/static/js/${chunkId}.${hashes[chunkId]}.chunk.js`
    const chunkJs = await fetchText(url)
    const names = parseNames(chunkJs)
    const detailMap = Object.values(NAMESPACES).reduce((result, key) => ({ ...result, ...data[key] }), {})
    const localeData = buildLocaleObject(names, detailMap)
    const count = writeLocaleFile(lang, localeData)
    console.log(`${lang}: 抓取 ${Object.keys(names).length} 条，写入 ${count} 条`)
  }
  console.log("完成")
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
