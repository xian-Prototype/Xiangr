<script setup lang="ts">
import type { HistoryPoint } from "@/common/apis/history"
import { getItemDetailOf } from "@/common/apis/game"
import { getItemHistory, isHistoryEnabled } from "@/common/apis/history"
import { useMemory } from "@/common/composables/useMemory"
import { useGameStore } from "@/pinia/stores/game"
import PriceChart from "./PriceChart.vue"

const { t, locale } = useI18n()
const gameStore = useGameStore()

const enabled = isHistoryEnabled()
const hrid = ref("")
const level = ref("0")
const days = ref(7)
const loading = ref(false)
const error = ref("")
const points = ref<HistoryPoint[]>([])

/** 可选时区 */
const TIME_ZONES = [
  { value: "Pacific/Auckland", label: "UTC+12 · Auckland" },
  { value: "Australia/Sydney", label: "UTC+10 · Sydney" },
  { value: "Asia/Seoul", label: "UTC+9 · Seoul" },
  { value: "Asia/Tokyo", label: "UTC+9 · Tokyo" },
  { value: "Asia/Shanghai", label: "UTC+8 · Beijing" },
  { value: "Asia/Taipei", label: "UTC+8 · Taipei" },
  { value: "Asia/Kolkata", label: "UTC+5:30 · India" },
  { value: "Europe/Moscow", label: "UTC+3 · Moscow" },
  { value: "Europe/Berlin", label: "UTC+1 · Berlin" },
  { value: "Europe/Paris", label: "UTC+1 · Paris" },
  { value: "Europe/Madrid", label: "UTC+1 · Madrid" },
  { value: "Europe/London", label: "UTC+0 · London" },
  { value: "America/Sao_Paulo", label: "UTC-3 · São Paulo" },
  { value: "America/New_York", label: "UTC-5 · New York" },
  { value: "America/Los_Angeles", label: "UTC-8 · Los Angeles" }
]

/** 浏览器所在时区 */
const detectedTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone

/** 语言 → 默认时区与货币符号；英文无法确定地区时沿用浏览器时区 */
const LANG_REGION: Record<string, { timeZone: string, currency: string }> = {
  zhCn: { timeZone: "Asia/Shanghai", currency: "¥" },
  zhTw: { timeZone: "Asia/Taipei", currency: "NT$" },
  ja: { timeZone: "Asia/Tokyo", currency: "¥" },
  ko: { timeZone: "Asia/Seoul", currency: "₩" },
  fr: { timeZone: "Europe/Paris", currency: "€" },
  es: { timeZone: "Europe/Madrid", currency: "€" },
  pt: { timeZone: "America/Sao_Paulo", currency: "R$" },
  ru: { timeZone: "Europe/Moscow", currency: "₽" },
  en: { timeZone: detectedTimeZone, currency: "$" }
}

/** 时区按语言分别记忆：切换语言后自动回到该语言的默认地区，手动调整仍会保留 */
const timeZone = useMemory(`pricetrend-timezone-${locale.value}`, LANG_REGION[locale.value]?.timeZone ?? detectedTimeZone)

const timeZoneOptions = computed(() => {
  const list = [...TIME_ZONES]
  if (!list.some(item => item.value === detectedTimeZone)) {
    list.unshift({ value: detectedTimeZone, label: detectedTimeZone })
  }
  return list
})

/** 货币符号跟随界面语言 */
const currency = computed(() => LANG_REGION[locale.value]?.currency ?? "$")

/** 把 /items/advanced_beacon 转成可读名称，用于游戏数据尚未收录的新物品 */
function prettyHrid(hrid: string) {
  const slug = hrid.split("/").filter(Boolean).pop() || hrid
  const text = slug.replace(/_/g, " ")
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** 仅展示当前有行情的物品，按名称排序；未收录的物品排在最后 */
const itemOptions = computed(() => {
  const market = gameStore.marketData?.marketData || {}
  return Object.keys(market)
    .map((key) => {
      const detail = getItemDetailOf(key)
      return detail
        ? { value: key, label: t(detail.name), known: true }
        : { value: key, label: `${prettyHrid(key)}${t("（未收录）")}`, known: false }
    })
    .sort((a, b) => a.known === b.known
      ? a.label.localeCompare(b.label, "zh-CN")
      : (a.known ? -1 : 1))
})

const levelOptions = computed(() => {
  const levels = new Set<string>()
  points.value.forEach(point => Object.keys(point.levels).forEach(key => levels.add(key)))
  return [...levels].sort((a, b) => Number(a) - Number(b))
})

const chartPoints = computed(() =>
  points.value
    .map((point) => {
      const price = point.levels[level.value]
      return { t: point.t, ask: price?.[0] ?? -1, bid: price?.[1] ?? -1 }
    })
    .filter(point => point.ask > 0 || point.bid > 0)
)

const summary = computed(() => {
  const asks = chartPoints.value.map(point => point.ask).filter(value => value > 0)
  const bids = chartPoints.value.map(point => point.bid).filter(value => value > 0)
  const latest = chartPoints.value.at(-1)
  const first = chartPoints.value[0]
  return {
    ask: latest?.ask && latest.ask > 0 ? latest.ask : undefined,
    bid: latest?.bid && latest.bid > 0 ? latest.bid : undefined,
    high: asks.length ? Math.max(...asks) : undefined,
    low: asks.length ? Math.min(...asks) : undefined,
    change: first?.ask && latest?.ask && first.ask > 0 && latest.ask > 0
      ? (latest.ask - first.ask) / first.ask
      : undefined,
    count: bids.length
  }
})

async function loadHistory() {
  if (!hrid.value) {
    return
  }
  loading.value = true
  error.value = ""
  try {
    const history = await getItemHistory(hrid.value, days.value)
    points.value = history.points
    if (!levelOptions.value.includes(level.value)) {
      level.value = levelOptions.value[0] ?? "0"
    }
    if (history.points.length === 0) {
      error.value = t("暂无该物品的历史数据")
    }
  } catch (e) {
    points.value = []
    error.value = t("历史数据加载失败")
    console.error(e)
  } finally {
    loading.value = false
  }
}

watch(hrid, loadHistory)
watch(days, () => {
  points.value = []
  loadHistory()
})

onMounted(() => {
  // 默认选中第一个物品，避免空白页
  hrid.value = itemOptions.value[0]?.value || ""
})

function formatMoney(value?: number) {
  return value === undefined ? "—" : `${currency.value}${formatPrice(value)}`
}

function formatPrice(value: number) {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(2)}M`
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(2)}K`
  }
  return `${Math.round(value)}`
}

function formatChange(value?: number) {
  if (value === undefined) {
    return "—"
  }
  return `${value >= 0 ? "+" : ""}${(value * 100).toFixed(2)}%`
}
</script>

<template>
  <div class="pricetrend-page">
    <el-card v-if="enabled" shadow="never">
      <div class="toolbar">
        <div class="field">
          <span class="label">{{ t("物品") }}</span>
          <el-select v-model="hrid" filterable :placeholder="t('选择物品')" class="item-select">
            <el-option v-for="item in itemOptions" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </div>
        <div class="field">
          <span class="label">{{ t("等级") }}</span>
          <el-select v-model="level" class="level-select">
            <el-option v-for="item in levelOptions" :key="item" :label="`+${item}`" :value="item" />
          </el-select>
        </div>
        <div class="field">
          <span class="label">{{ t("时间范围") }}</span>
          <el-radio-group v-model="days">
            <el-radio-button :value="7">
              {{ t("近 7 天") }}
            </el-radio-button>
            <el-radio-button :value="30">
              {{ t("近 30 天") }}
            </el-radio-button>
          </el-radio-group>
        </div>
        <div class="field">
          <span class="label">{{ t("时区") }}</span>
          <el-select v-model="timeZone" class="zone-select">
            <el-option v-for="item in timeZoneOptions" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </div>
      </div>

      <div v-loading="loading" class="chart-area">
        <el-alert
          v-if="error"
          :title="error"
          type="info"
          :closable="false"
          show-icon
          class="alert"
        />
        <PriceChart
          v-else-if="chartPoints.length > 1"
          :points="chartPoints"
          :ask-label="t('左价')"
          :bid-label="t('右价')"
          :time-zone="timeZone"
          :currency="currency"
        />
        <el-empty v-else-if="!loading" :description="t('暂无该物品的历史数据')" />
      </div>

      <div v-if="chartPoints.length > 0" class="summary">
        <span>{{ t("左价") }}：{{ formatMoney(summary.ask) }}</span>
        <span>{{ t("右价") }}：{{ formatMoney(summary.bid) }}</span>
        <span>{{ t("区间最高") }}：{{ formatMoney(summary.high) }}</span>
        <span>{{ t("区间最低") }}：{{ formatMoney(summary.low) }}</span>
        <span>
          {{ t("区间变化") }}：
          <em :class="Number(summary.change) >= 0 ? 'up' : 'down'">{{ formatChange(summary.change) }}</em>
        </span>
        <span class="muted">{{ t("共 {0} 个数据点", [summary.count]) }}</span>
      </div>
    </el-card>

    <el-card v-else shadow="never">
      <el-empty :description="t('尚未配置历史数据源')">
        <div class="hint">
          {{ t("请在 .env.public 中设置 VITE_HISTORY_BASE_URL，指向数据分支的 history 目录。") }}
        </div>
      </el-empty>
    </el-card>
  </div>
</template>

<style lang="scss" scoped>
.pricetrend-page {
  padding: 16px;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 20px;
  align-items: center;
  margin-bottom: 12px;

  .field {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .label {
    color: var(--el-text-color-secondary);
    font-size: 13px;
  }
}

.item-select {
  width: 240px;
}

.level-select {
  width: 96px;
}

.zone-select {
  width: 180px;
}

.chart-area {
  min-height: 380px;
}

.alert {
  margin-bottom: 12px;
}

.summary {
  display: flex;
  flex-wrap: wrap;
  gap: 18px;
  margin-top: 8px;
  font-size: 13px;
  color: var(--el-text-color-regular);

  .up {
    color: #67c23a;
    font-style: normal;
  }

  .down {
    color: #f56c6c;
    font-style: normal;
  }

  .muted {
    color: var(--el-text-color-secondary);
  }
}

.hint {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  max-width: 420px;
  line-height: 1.7;
}

@media (max-width: 576px) {
  .pricetrend-page {
    padding: 8px;
  }

  .toolbar {
    gap: 10px;

    .field {
      flex: 1 1 100%;
    }
  }

  .item-select {
    flex: 1;
    width: auto;
  }

  .level-select {
    width: 120px;
  }

  .zone-select {
    flex: 1;
    width: auto;
  }

  .chart-area {
    min-height: 300px;
  }

  .summary {
    gap: 10px;
    font-size: 12px;
  }
}
</style>
