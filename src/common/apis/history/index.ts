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
  // 每日聚合任务尚未产出时，用空序列占位，交由页面展示空状态
  if (seriesResponse.status === 404) {
    return { hrid, points: [] }
  }
  if (!seriesResponse.ok) {
    throw new Error(`history HTTP ${seriesResponse.status}`)
  }
  const raw = await seriesResponse.json() as RawItemHistory
  const points: HistoryPoint[] = raw.points.map(([t, levels]) => ({ t, levels }))

  if (latestResponse?.ok) {
    const latest = await latestResponse.json() as { t?: number, i?: Record<string, Record<string, [number, number]>> }
    const latestLevels = latest?.i?.[slug]
    if (latest?.t && latestLevels && !points.some(point => point.t === latest.t)) {
      points.push({ t: latest.t, levels: latestLevels })
    }
  }

  const deadline = Date.now() / 1000 - days * 24 * 60 * 60
  return {
    hrid,
    points: points.filter(point => point.t >= deadline).sort((a, b) => a.t - b.t)
  }
}
