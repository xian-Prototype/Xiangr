<script setup lang="ts">
import * as Format from "@@/utils/format"

interface ChartPoint {
  t: number
  ask: number
  bid: number
}

const props = defineProps<{
  points: ChartPoint[]
  askLabel: string
  bidLabel: string
}>()

const ASK_COLOR = "#409eff"
const BID_COLOR = "#e6a23c"
const HEIGHT = 340
const PADDING = { top: 16, right: 16, bottom: 26, left: 60 }

const wrapRef = ref<HTMLDivElement>()
const width = ref(880)
const activeIndex = ref(-1)
let observer: ResizeObserver | undefined

onMounted(() => {
  if (!wrapRef.value) {
    return
  }
  observer = new ResizeObserver((entries) => {
    const entry = entries[0]
    if (entry) {
      width.value = Math.max(entry.contentRect.width, 320)
    }
  })
  observer.observe(wrapRef.value)
})

onBeforeUnmount(() => observer?.disconnect())

const plotWidth = computed(() => Math.max(width.value - PADDING.left - PADDING.right, 10))
const plotHeight = HEIGHT - PADDING.top - PADDING.bottom

const validPoints = computed(() => props.points.filter(point => point.ask > 0 || point.bid > 0))

const timeRange = computed(() => {
  const list = validPoints.value
  if (list.length === 0) {
    return { start: 0, end: 1 }
  }
  const start = list[0].t
  const end = list[list.length - 1].t
  return { start, end: end === start ? start + 3600 : end }
})

const priceRange = computed(() => {
  const values = validPoints.value.flatMap(point => [point.ask, point.bid]).filter(value => value > 0)
  if (values.length === 0) {
    return { min: 0, max: 1 }
  }
  const min = Math.min(...values)
  const max = Math.max(...values)
  const padding = (max - min) * 0.08 || max * 0.02 || 1
  return { min: Math.max(min - padding, 0), max: max + padding }
})

function scaleX(t: number) {
  const { start, end } = timeRange.value
  return PADDING.left + ((t - start) / (end - start)) * plotWidth.value
}

function scaleY(value: number) {
  const { min, max } = priceRange.value
  return PADDING.top + (1 - (value - min) / (max - min)) * plotHeight
}

function buildPath(key: "ask" | "bid") {
  const segments: string[] = []
  let drawing = false
  for (const point of validPoints.value) {
    const value = point[key]
    if (value <= 0) {
      drawing = false
      continue
    }
    const command = drawing ? "L" : "M"
    segments.push(`${command}${scaleX(point.t).toFixed(2)} ${scaleY(value).toFixed(2)}`)
    drawing = true
  }
  return segments.join(" ")
}

const askPath = computed(() => buildPath("ask"))
const bidPath = computed(() => buildPath("bid"))

const yTicks = computed(() => {
  const { min, max } = priceRange.value
  return Array.from({ length: 5 }, (_, index) => {
    const value = min + ((max - min) * index) / 4
    return { value, y: scaleY(value) }
  })
})

const spanHours = computed(() => (timeRange.value.end - timeRange.value.start) / 3600)

function formatTick(t: number) {
  const date = new Date(t * 1000)
  const month = `${date.getMonth() + 1}`.padStart(2, "0")
  const day = `${date.getDate()}`.padStart(2, "0")
  if (spanHours.value > 48) {
    return `${month}-${day}`
  }
  const hour = `${date.getHours()}`.padStart(2, "0")
  return `${month}-${day} ${hour}时`
}

const xTicks = computed(() => {
  const { start, end } = timeRange.value
  return Array.from({ length: 6 }, (_, index) => {
    const t = start + ((end - start) * index) / 5
    return { t, x: scaleX(t), label: formatTick(t) }
  })
})

function handleMove(event: MouseEvent) {
  const rect = (event.currentTarget as SVGSVGElement).getBoundingClientRect()
  const x = event.clientX - rect.left
  let nearest = -1
  let distance = Number.POSITIVE_INFINITY
  validPoints.value.forEach((point, index) => {
    const dx = Math.abs(scaleX(point.t) - x)
    if (dx < distance) {
      distance = dx
      nearest = index
    }
  })
  activeIndex.value = nearest
}

const activePoint = computed(() => validPoints.value[activeIndex.value])

const tooltipStyle = computed(() => {
  if (!activePoint.value) {
    return {}
  }
  const x = scaleX(activePoint.value.t)
  return {
    left: `${Math.min(Math.max(x, 80), width.value - 80)}px`,
    top: `${PADDING.top}px`
  }
})

function formatFullTime(t: number) {
  return new Date(t * 1000).toLocaleString()
}
</script>

<template>
  <div ref="wrapRef" class="chart-wrapper">
    <svg
      :width="width"
      :height="HEIGHT"
      class="chart"
      @mousemove="handleMove"
      @mouseleave="activeIndex = -1"
    >
      <!-- 横向网格与价格刻度 -->
      <g v-for="tick in yTicks" :key="`y-${tick.value}`">
        <line :x1="PADDING.left" :x2="width - PADDING.right" :y1="tick.y" :y2="tick.y" class="grid" />
        <text :x="PADDING.left - 8" :y="tick.y + 4" class="axis-label" text-anchor="end">
          {{ Format.price(tick.value) }}
        </text>
      </g>

      <!-- 时间刻度 -->
      <text
        v-for="tick in xTicks"
        :key="`x-${tick.t}`"
        :x="tick.x"
        :y="HEIGHT - 8"
        class="axis-label"
        text-anchor="middle"
      >
        {{ tick.label }}
      </text>

      <path :d="askPath" :stroke="ASK_COLOR" class="line" />
      <path :d="bidPath" :stroke="BID_COLOR" class="line" />

      <!-- 悬停指示 -->
      <template v-if="activePoint">
        <line
          :x1="scaleX(activePoint.t)"
          :x2="scaleX(activePoint.t)"
          :y1="PADDING.top"
          :y2="HEIGHT - PADDING.bottom"
          class="cursor"
        />
        <circle
          v-if="activePoint.ask > 0"
          :cx="scaleX(activePoint.t)"
          :cy="scaleY(activePoint.ask)"
          r="3.5"
          :fill="ASK_COLOR"
        />
        <circle
          v-if="activePoint.bid > 0"
          :cx="scaleX(activePoint.t)"
          :cy="scaleY(activePoint.bid)"
          r="3.5"
          :fill="BID_COLOR"
        />
      </template>
    </svg>

    <div v-if="activePoint" class="tooltip" :style="tooltipStyle">
      <div class="time">
        {{ formatFullTime(activePoint.t) }}
      </div>
      <div class="row">
        <span class="dot" :style="{ background: ASK_COLOR }" />{{ askLabel }}：
        {{ activePoint.ask > 0 ? `¥${Format.price(activePoint.ask)}` : "—" }}
      </div>
      <div class="row">
        <span class="dot" :style="{ background: BID_COLOR }" />{{ bidLabel }}：
        {{ activePoint.bid > 0 ? `¥${Format.price(activePoint.bid)}` : "—" }}
      </div>
    </div>

    <div class="legend">
      <span><i :style="{ background: ASK_COLOR }" />{{ askLabel }}</span>
      <span><i :style="{ background: BID_COLOR }" />{{ bidLabel }}</span>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.chart-wrapper {
  position: relative;
  width: 100%;
}

.chart {
  display: block;
  width: 100%;
}

.grid {
  stroke: var(--el-border-color-lighter);
  stroke-width: 1;
  stroke-dasharray: 4 4;
}

.axis-label {
  fill: var(--el-text-color-secondary);
  font-size: 11px;
}

.line {
  fill: none;
  stroke-width: 1.8;
  stroke-linejoin: round;
  stroke-linecap: round;
}

.cursor {
  stroke: var(--el-text-color-placeholder);
  stroke-width: 1;
  stroke-dasharray: 3 3;
}

.tooltip {
  position: absolute;
  transform: translateX(-50%);
  padding: 6px 10px;
  border-radius: 4px;
  border: 1px solid var(--el-border-color);
  background: var(--el-bg-color-overlay);
  box-shadow: var(--el-box-shadow-light);
  font-size: 12px;
  line-height: 20px;
  pointer-events: none;
  white-space: nowrap;
  z-index: 2;

  .time {
    color: var(--el-text-color-secondary);
  }

  .row {
    display: flex;
    align-items: center;
  }

  .dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    margin-right: 6px;
  }
}

.legend {
  display: flex;
  gap: 16px;
  justify-content: center;
  font-size: 12px;
  color: var(--el-text-color-regular);
  margin-top: 4px;

  i {
    display: inline-block;
    width: 10px;
    height: 2px;
    margin-right: 6px;
    vertical-align: middle;
  }
}
</style>
