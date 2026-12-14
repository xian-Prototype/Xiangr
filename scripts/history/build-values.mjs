// 把 history/mv 下的每日参考市值快照按物品聚合成折线可直接使用的序列
// 输出 history/mv-items/<slug>.json，与 build-items.mjs 的产物结构平行，每天执行一次
import { mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises"
import path from "node:path"

const ROOT = path.resolve("history")
const MV_DIR = path.join(ROOT, "mv")
const OUT_DIR = path.join(ROOT, "mv-items")
const KEEP_DAYS = 60

function toSlug(hrid) {
  return hrid.split("/").filter(Boolean).pop()
}

async function readSnapshots() {
  const names = (await readdir(MV_DIR).catch(() => [])).filter(name => name.endsWith(".json")).sort()
  const deadline = Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000
  const snapshots = []
  for (const name of names) {
    const time = new Date(`${name.slice(0, 10)}T00:00:00+08:00`).getTime()
    if (!Number.isNaN(time) && time < deadline) {
      continue
    }
    snapshots.push(JSON.parse(await readFile(path.join(MV_DIR, name), "utf8")))
  }
  // 最新一份可能还没进按日快照，补上
  const latest = await readFile(path.join(ROOT, "mv-latest.json"), "utf8")
    .then(text => JSON.parse(text))
    .catch(() => null)
  if (latest?.t && !snapshots.some(snapshot => snapshot.t === latest.t)) {
    snapshots.push(latest)
  }
  snapshots.sort((a, b) => a.t - b.t)
  return snapshots
}

async function main() {
  const snapshots = await readSnapshots()
  if (snapshots.length === 0) {
    console.log("没有可用的参考市值快照，跳过聚合")
    return
  }

  /** slug -> [[版本时间戳, 各等级参考市值], ...] */
  const series = new Map()
  for (const snapshot of snapshots) {
    for (const [key, values] of Object.entries(snapshot.v)) {
      // 键可能带 /items/ 前缀，也可能不带，统一成 slug
      const slug = toSlug(key)
      let points = series.get(slug)
      if (!points) {
        points = []
        series.set(slug, points)
      }
      points.push([snapshot.t, values])
    }
  }

  await mkdir(OUT_DIR, { recursive: true })
  const existing = (await readdir(OUT_DIR).catch(() => [])).filter(name => name.endsWith(".json"))
  for (const name of existing) {
    if (!series.has(name.slice(0, -5))) {
      await unlink(path.join(OUT_DIR, name))
    }
  }

  let bytes = 0
  for (const [slug, points] of series) {
    const payload = JSON.stringify({ hrid: `/items/${slug}`, points })
    bytes += payload.length
    await writeFile(path.join(OUT_DIR, `${slug}.json`), payload)
  }
  console.log(`已聚合 ${series.size} 个物品的参考市值，共 ${snapshots.length} 个快照，约 ${(bytes / 1024).toFixed(1)} KB`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
