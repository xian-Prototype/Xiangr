// 每小时抓取一次市场行情，写入 history/hourly/<YYYY-MM-DDTHH>.json
// 同时抓取官方参考市值 market_values.json，按版本去重后写入 history/mv/<YYYY-MM-DD>.json
// 数据目录位于 data 分支，由 GitHub Actions 定时执行
import { mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises"
import path from "node:path"

const MARKET_URL = "https://www.milkywayidle.com/game_data/marketplace.json"
const VALUES_URL = "https://www.milkywayidle.com/game_data/market_values.json"
const ROOT = path.resolve("history")
const HOURLY_DIR = path.join(ROOT, "hourly")
const MV_DIR = path.join(ROOT, "mv")
const KEEP_DAYS = 30
const MV_KEEP_DAYS = 60

/** 把 hrid 精简为 slug，例如 /items/abyssal_essence -> abyssal_essence */
function toSlug(hrid) {
  return hrid.split("/").filter(Boolean).pop()
}

/** 用北京时间命名文件，便于人工排查 */
function hourKey(timestamp) {
  const text = new Date(timestamp * 1000).toLocaleString("sv-SE", { timeZone: "Asia/Shanghai" })
  return `${text.slice(0, 13).replace(" ", "T")}`
}

/** 只保留有报价的等级，丢弃无效值以压缩体积 */
function compact(marketData) {
  const items = {}
  for (const [hrid, levels] of Object.entries(marketData)) {
    const entry = {}
    for (const [level, price] of Object.entries(levels)) {
      const ask = Number.isFinite(price.a) ? price.a : -1
      const bid = Number.isFinite(price.b) ? price.b : -1
      if (ask < 0 && bid < 0) {
        continue
      }
      entry[level] = [ask, bid]
    }
    if (Object.keys(entry).length > 0) {
      items[toSlug(hrid)] = entry
    }
  }
  return items
}

async function prune() {
  const files = (await readdir(HOURLY_DIR).catch(() => [])).filter(name => name.endsWith(".json"))
  const deadline = Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000
  let removed = 0
  for (const name of files) {
    const time = new Date(`${name.slice(0, 10)}T${name.slice(11, 13)}:00:00+08:00`).getTime()
    if (Number.isNaN(time)) {
      continue
    }
    if (time < deadline) {
      await unlink(path.join(HOURLY_DIR, name))
      removed++
    }
  }
  return { kept: files.length - removed, removed }
}

/**
 * 采集官方参考市值（每件物品每个强化等级一个标量）
 * marketValuesVersion 是官方更新时刻，用它去重：只有新版本才落一份按天命名的快照
 */
async function collectValues() {
  const response = await fetch(VALUES_URL, { headers: { "user-agent": "XiangR-history-collector" } })
  if (!response.ok) {
    throw new Error(`market_values.json 请求失败：HTTP ${response.status}`)
  }
  const data = await response.json()
  const version = data.marketValuesVersion
  const values = data.marketItemValues
  if (!version || !values) {
    throw new Error("market_values.json 结构异常，缺少 marketValuesVersion 或 marketItemValues")
  }

  const latestFile = path.join(ROOT, "mv-latest.json")
  const previous = await readFile(latestFile, "utf8")
    .then(text => JSON.parse(text).t)
    .catch(() => 0)
  if (previous === version) {
    return `参考市值未更新（${new Date(version).toISOString()}）`
  }

  await mkdir(MV_DIR, { recursive: true })
  const payload = JSON.stringify({ t: version, v: values })
  const stamp = new Date(version).toLocaleString("sv-SE", { timeZone: "Asia/Shanghai" }).slice(0, 10)
  await writeFile(path.join(MV_DIR, `${stamp}.json`), payload)
  await writeFile(latestFile, payload)

  const files = (await readdir(MV_DIR).catch(() => [])).filter(name => name.endsWith(".json"))
  const deadline = Date.now() - MV_KEEP_DAYS * 24 * 60 * 60 * 1000
  let removed = 0
  for (const name of files) {
    const time = new Date(`${name.slice(0, 10)}T00:00:00+08:00`).getTime()
    if (!Number.isNaN(time) && time < deadline) {
      await unlink(path.join(MV_DIR, name))
      removed++
    }
  }
  return `已写入参考市值 ${stamp}.json：${Object.keys(values).length} 个物品，保留 ${files.length - removed} 天`
}

async function main() {
  const response = await fetch(MARKET_URL, { headers: { "user-agent": "XiangR-history-collector" } })
  if (!response.ok) {
    throw new Error(`marketplace.json 请求失败：HTTP ${response.status}`)
  }
  const data = await response.json()
  const timestamp = data.timestamp
  if (!timestamp || !data.marketData) {
    throw new Error("marketplace.json 结构异常，缺少 timestamp 或 marketData")
  }

  await mkdir(HOURLY_DIR, { recursive: true })
  const items = compact(data.marketData)
  const payload = JSON.stringify({ t: timestamp, i: items })
  const key = hourKey(timestamp)

  await writeFile(path.join(HOURLY_DIR, `${key}.json`), payload)
  await writeFile(path.join(ROOT, "latest.json"), payload)

  const { kept } = await prune()
  await writeFile(
    path.join(ROOT, "meta.json"),
    JSON.stringify({ updated: timestamp, hour: key, items: Object.keys(items).length, retained: kept })
  )
  console.log(`已写入 ${key}.json：${Object.keys(items).length} 个物品，保留 ${kept} 个小时快照`)

  try {
    console.log(await collectValues())
  } catch (error) {
    // 参考市值抓取失败不应影响价格快照
    console.error("参考市值采集失败：", error)
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
