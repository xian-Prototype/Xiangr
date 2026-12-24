// 每天把小时快照整理成按物品、按时间窗口预先拆分好的数据文件，前端只下载需要的那一个
// history/items/<slug>.json      日线全集，永久累积（收盘价 = 当天最后一个小时点）
// history/items/7d/<slug>.json   最近 7 天，小时粒度
// history/items/30d/<slug>.json  最近 30 天，小时粒度
// 所有文件只增不删，过期删除会让历史曲线缺段
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"

const ROOT = path.resolve("history")
const HOURLY_DIR = path.join(ROOT, "hourly")
const ITEM_DIR = path.join(ROOT, "items")
/** 小时粒度的最大窗口，更长的历史走日线全集 */
const HOUR_WINDOW_DAYS = 30
const WINDOWS = [7, 30]
const DAY = 24 * 60 * 60 * 1000

function toSlug(hrid) {
  return hrid.split("/").filter(Boolean).pop()
}

/** 北京时间的小时键，例如 2026-12-24T11 */
function hourKey(timestamp) {
  const text = new Date(timestamp * 1000).toLocaleString("sv-SE", { timeZone: "Asia/Shanghai" })
  return `${text.slice(0, 13).replace(" ", "T")}`
}

/** 北京时间的那一天，用于把小时点折叠成日线 */
function dayKey(timestamp) {
  return new Date(timestamp * 1000).toLocaleString("sv-SE", { timeZone: "Asia/Shanghai" }).slice(0, 10)
}

/** 北京时间某天的零点（毫秒），用来对齐日线起点 */
function startOfDay(time) {
  const date = dayKey(time / 1000)
  return new Date(`${date}T00:00:00+08:00`).getTime()
}

/** 读取需要参与计算的小时快照（只回溯到日线起点，不读全部历史） */
async function readSnapshots(since) {
  const names = (await readdir(HOURLY_DIR).catch(() => [])).filter(name => name.endsWith(".json")).sort()
  const snapshots = []
  for (const name of names) {
    const time = new Date(`${name.slice(0, 10)}T${name.slice(11, 13)}:00:00+08:00`).getTime()
    if (Number.isNaN(time) || time < since) {
      continue
    }
    snapshots.push(JSON.parse(await readFile(path.join(HOURLY_DIR, name), "utf8")))
  }
  snapshots.sort((a, b) => a.t - b.t)
  return snapshots
}

/** 读取已有的日线全集，按天折叠（旧文件里可能还是小时点） */
async function readDaily() {
  const names = (await readdir(ITEM_DIR).catch(() => [])).filter(name => name.endsWith(".json"))
  const daily = new Map()
  for (const name of names) {
    const slug = name.slice(0, -5)
    const raw = await readFile(path.join(ITEM_DIR, name), "utf8")
    const points = JSON.parse(raw).points || []
    const byDay = new Map()
    for (const [t, levels] of points) {
      byDay.set(dayKey(t), [t, levels])
    }
    daily.set(slug, byDay)
  }
  return daily
}

/** 内容没变就不落盘，避免无谓的提交 */
async function writeIfChanged(file, payload) {
  const previous = await readFile(file, "utf8").catch(() => null)
  if (previous === payload) {
    return false
  }
  await writeFile(file, payload)
  return true
}

async function main() {
  const now = Date.now()
  const snapshots = await readSnapshots(startOfDay(now - HOUR_WINDOW_DAYS * DAY))
  if (snapshots.length === 0) {
    console.log("没有可用的小时快照，跳过聚合")
    return
  }

  /** slug -> [[timestamp, { level: [ask, bid] }], ...]，只留小时粒度窗口内的点 */
  const hourly = new Map()
  /** slug -> Map(日期 -> 当天最后一个点) */
  const closes = new Map()
  for (const snapshot of snapshots) {
    for (const [slug, levels] of Object.entries(snapshot.i)) {
      let points = hourly.get(slug)
      if (!points) {
        points = []
        hourly.set(slug, points)
      }
      points.push([snapshot.t, levels])

      let byDay = closes.get(slug)
      if (!byDay) {
        byDay = new Map()
        closes.set(slug, byDay)
      }
      byDay.set(dayKey(snapshot.t), [snapshot.t, levels])
    }
  }

  const daily = await readDaily()
  for (const [slug, byDay] of closes) {
    let target = daily.get(slug)
    if (!target) {
      target = new Map()
      daily.set(slug, target)
    }
    for (const [day, point] of byDay) {
      target.set(day, point)
    }
  }

  await mkdir(ITEM_DIR, { recursive: true })
  for (const days of WINDOWS) {
    await mkdir(path.join(ITEM_DIR, `${days}d`), { recursive: true })
  }

  let dailyBytes = 0
  let written = 0
  for (const [slug, byDay] of daily) {
    const points = [...byDay.values()].sort((a, b) => a[0] - b[0])
    const payload = JSON.stringify({ hrid: `/items/${slug}`, points })
    dailyBytes += payload.length
    if (await writeIfChanged(path.join(ITEM_DIR, `${slug}.json`), payload)) {
      written++
    }
  }

  let windowBytes = 0
  for (const days of WINDOWS) {
    const deadline = now / 1000 - days * 24 * 60 * 60
    for (const [slug, points] of hourly) {
      const window = points.filter(point => point[0] >= deadline)
      const payload = JSON.stringify({ hrid: `/items/${slug}`, points: window })
      windowBytes += payload.length
      await writeFile(path.join(ITEM_DIR, `${days}d`, `${slug}.json`), payload)
    }
  }

  await writeFile(
    path.join(ROOT, "index.json"),
    JSON.stringify({
      updated: snapshots.at(-1).t,
      hours: snapshots.length,
      hourWindowDays: HOUR_WINDOW_DAYS,
      items: [...new Set([...daily.keys(), ...hourly.keys()])].sort(),
      files: {
        "daily": "items/<slug>.json",
        "7d": "items/7d/<slug>.json",
        "30d": "items/30d/<slug>.json"
      }
    })
  )

  console.log(
    `日线 ${daily.size} 个物品（${(dailyBytes / 1024 / 1024).toFixed(1)} MB，本轮更新 ${written} 个），`
    + `分档 ${WINDOWS.map(days => `${days}d`).join("/")} 共 ${hourly.size} 个物品（${(windowBytes / 1024 / 1024).toFixed(1)} MB），`
    + `共 ${snapshots.length} 个小时快照`
  )
}

export { dayKey, hourKey, toSlug }

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
