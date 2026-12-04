// 把 history/hourly 下的小时快照按物品聚合成折线图可直接使用的序列
// 输出 history/items/<slug>.json 与 history/index.json，每天执行一次
import { mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises"
import path from "node:path"

const ROOT = path.resolve("history")
const HOURLY_DIR = path.join(ROOT, "hourly")
const ITEM_DIR = path.join(ROOT, "items")
const KEEP_DAYS = 30

function toSlug(hrid) {
  return hrid.split("/").filter(Boolean).pop()
}

function hourKey(timestamp) {
  const text = new Date(timestamp * 1000).toLocaleString("sv-SE", { timeZone: "Asia/Shanghai" })
  return `${text.slice(0, 13).replace(" ", "T")}`
}

async function readSnapshots() {
  const names = (await readdir(HOURLY_DIR).catch(() => [])).filter(name => name.endsWith(".json")).sort()
  const deadline = Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000
  const snapshots = []
  for (const name of names) {
    const time = new Date(`${name.slice(0, 10)}T${name.slice(11, 13)}:00:00+08:00`).getTime()
    if (Number.isNaN(time) || time < deadline) {
      continue
    }
    const raw = await readFile(path.join(HOURLY_DIR, name), "utf8")
    snapshots.push(JSON.parse(raw))
  }
  snapshots.sort((a, b) => a.t - b.t)
  return snapshots
}

async function main() {
  const snapshots = await readSnapshots()
  if (snapshots.length === 0) {
    console.log("没有可用的小时快照，跳过聚合")
    return
  }

  /** slug -> [[timestamp, { level: [ask, bid] }], ...] */
  const series = new Map()
  for (const snapshot of snapshots) {
    for (const [slug, levels] of Object.entries(snapshot.i)) {
      let points = series.get(slug)
      if (!points) {
        points = []
        series.set(slug, points)
      }
      points.push([snapshot.t, levels])
    }
  }

  await mkdir(ITEM_DIR, { recursive: true })

  // 清理已经不在数据窗口内的物品文件
  const existing = (await readdir(ITEM_DIR).catch(() => [])).filter(name => name.endsWith(".json"))
  for (const name of existing) {
    if (!series.has(name.slice(0, -5))) {
      await unlink(path.join(ITEM_DIR, name))
    }
  }

  let bytes = 0
  for (const [slug, points] of series) {
    const payload = JSON.stringify({ hrid: `/items/${slug}`, points })
    bytes += payload.length
    await writeFile(path.join(ITEM_DIR, `${slug}.json`), payload)
  }

  await writeFile(
    path.join(ROOT, "index.json"),
    JSON.stringify({
      updated: snapshots.at(-1).t,
      days: KEEP_DAYS,
      hours: snapshots.length,
      items: [...series.keys()].sort()
    })
  )
  console.log(`已聚合 ${series.size} 个物品，共 ${snapshots.length} 个小时快照，约 ${(bytes / 1024 / 1024).toFixed(1)} MB`)
}

// 保留导出，便于将来复用
export { hourKey, toSlug }

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
