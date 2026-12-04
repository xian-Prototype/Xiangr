// 市场历史数据接口：读取 data 分支中按物品聚合的折线数据
// 数据由 .github/workflows/market-history-*.yml 定时生成

// 主源与镜像源，按顺序尝试；任意一个可用即可
const BASE_URLS = [import.meta.env.VITE_HISTORY_BASE_URL, import.meta.env.VITE_HISTORY_MIRROR_URL]
  .map(url => (url || "").replace(/\/+$/, ""))
  .filter(Boolean)

/** 单个源的超时时间，超时后切换到下一个源 */
const REQUEST_TIMEOUT = 8000

/** 记录最近一次响应成功的源，避免每次请求都先等主源超时 */
let availableBase: string | null = null

export interface HistoryPoint {
  /** 行情时间戳（秒） */
  t: number
  /** 等级 -> [最低卖价, 最高买价]，-1 表示无报价 */
  levels: Record<string, [number, number]>
}

export interface ItemHistory {
  hrid: string
  points: HistoryPoint[]
}

interface RawItemHistory {
  hrid: string
  points: [number, Record<string, [number, number]>][]
}

/** 小时快照：每小时一份，包含全量物品 */
interface HourlySnapshot {
  t: number
  i: Record<string, Record<string, [number, number]>>
}

/** 最多补多少个小时的未聚合数据，防止聚合任务长期失败时请求过多 */
const MAX_EXTRA_HOURS = 30

/** 按会话缓存小时快照，切换物品时不必重复下载 */
const hourlyCache = new Map<string, Promise<HourlySnapshot | null>>()

/** 与采集脚本一致：用北京时间命名的小时键，如 2026-12-04T22 */
function hourKey(t: number) {
  const text = new Date(t * 1000).toLocaleString("sv-SE", { timeZone: "Asia/Shanghai" })
  return text.slice(0, 13).replace(" ", "T")
}

function loadHourly(key: string) {
  const cached = hourlyCache.get(key)
  if (cached) {
    return cached
  }
  const request = fetchHistoryFile(`/hourly/${key}.json`)
    .then(response => (response.ok ? response.json() as Promise<HourlySnapshot> : null))
    .catch(() => null)
  hourlyCache.set(key, request)
  return request
}

/**
 * 补上每日聚合之后尚未合并进序列的小时数据
 * items/*.json 每天才重建一次，中间的点只存在于 hourly/*.json 中
 */
async function fetchPendingPoints(slug: string, since: number): Promise<HistoryPoint[]> {
  const now = Math.floor(Date.now() / 1000)
  const start = Math.max(Math.floor(since / 3600) * 3600, now - MAX_EXTRA_HOURS * 3600)
  const keys: string[] = []
  for (let t = start; t <= now; t += 3600) {
    keys.push(hourKey(t))
  }
  const snapshots = await Promise.all(keys.map(loadHourly))
  const points: HistoryPoint[] = []
  for (const snapshot of snapshots) {
    if (!snapshot?.t || snapshot.t <= since) {
      continue
    }
    const levels = snapshot.i?.[slug]
    if (levels) {
      points.push({ t: snapshot.t, levels })
    }
  }
  return points
}

/** 是否配置了历史数据源 */
export function isHistoryEnabled() {
  return BASE_URLS.length > 0
}

async function fetchWithTimeout(url: string, init?: RequestInit) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

/** 依次尝试主源和镜像，返回第一个可用的响应 */
async function fetchHistoryFile(path: string, init?: RequestInit) {
  const bases = availableBase ? [availableBase, ...BASE_URLS.filter(base => base !== availableBase)] : BASE_URLS
  let error: unknown = new Error("history source is not configured")
  for (const base of bases) {
    try {
      const response = await fetchWithTimeout(`${base}${path}`, init)
      // 404 表示该物品还没有聚合数据，属于有效响应，不应触发镜像切换
      if (response.ok || response.status === 404) {
        availableBase = base
        return response
      }
      error = new Error(`history HTTP ${response.status}`)
    } catch (err) {
      error = err
    }
  }
  throw error
}

/** 把 /items/abyssal_essence 转成数据文件名 abyssal_essence */
function toSlug(hrid: string) {
  return hrid.split("/").filter(Boolean).pop() || hrid
}

/**
 * 获取某个物品的历史序列
 * @param hrid 物品 hrid
 * @param days 只保留最近多少天
 */
export async function getItemHistory(hrid: string, days: number): Promise<ItemHistory> {
  if (!isHistoryEnabled()) {
    throw new Error("history source is not configured")
  }
  const slug = toSlug(hrid)
  // latest.json 用于补上当天尚未被每日聚合覆盖的最新一个点
  const [seriesResponse, latestResponse] = await Promise.all([
    fetchHistoryFile(`/items/${slug}.json`),
    fetchHistoryFile(`/latest.json`, { cache: "no-cache" }).catch(() => null)
  ])
  // 每日聚合任务尚未产出时，用空序列占位，后续仍可由小时快照补点
  if (!seriesResponse.ok && seriesResponse.status !== 404) {
    throw new Error(`history HTTP ${seriesResponse.status}`)
  }
  const raw = seriesResponse.status === 404
    ? { hrid, points: [] as RawItemHistory["points"] }
    : await seriesResponse.json() as RawItemHistory
  const points: HistoryPoint[] = raw.points.map(([t, levels]) => ({ t, levels }))

  // 聚合是每天一次，中间的小时点从 hourly 快照补齐
  const lastAggregated = points.length > 0 ? points[points.length - 1].t : 0
  points.push(...await fetchPendingPoints(slug, lastAggregated))

  if (latestResponse?.ok) {
    const latest = await latestResponse.json() as { t?: number, i?: Record<string, Record<string, [number, number]>> }
    const latestLevels = latest?.i?.[slug]
    if (latest?.t && latestLevels) {
      points.push({ t: latest.t, levels: latestLevels })
    }
  }

  const deadline = Date.now() / 1000 - days * 24 * 60 * 60
  // 同一时间点可能同时来自聚合序列、小时快照和 latest，按时间戳去重
  const unique = new Map<number, HistoryPoint>()
  for (const point of points) {
    unique.set(point.t, point)
  }
  return {
    hrid,
    points: [...unique.values()].filter(point => point.t >= deadline).sort((a, b) => a.t - b.t)
  }
}
