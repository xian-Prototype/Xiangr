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
  timeZone: string
  currency: string
}>()

const ASK_COLOR = "#409eff"
const BID_COLOR = "#e6a23c"
const HEIGHT = 340
const PADDING = { top: 16, right: 16, bottom: 26, left: 60 }

const { t, locale } = useI18n()

/** 英文环境使用半角冒号，中文环境使用全角冒号 */
const labelSeparator = computed(() => locale.value === "en" ? ": " : "：")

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

/** 按所选时区拆分年月日时分 */
function timePartsOf(time: number) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: props.timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  })
  const parts = formatter.formatToParts(new Date(time * 1000))
  const pick = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value ?? ""
  return {
    year: pick("year"),
    month: pick("month"),
    day: pick("day"),
    hour: pick("hour"),
    minute: pick("minute")
  }
}

function formatTick(time: number) {
  const { month, day, hour } = timePartsOf(time)
  if (spanHours.value > 48) {
    return `${month}-${day}`
  }
  return `${month}-${day} ${hour}${t("时")}`
}

const xTicks = computed(() => {
  const { start, end } = timeRange.value
  return Array.from({ length: 6 }, (_, index) => {
    const t = start + ((end - start) * index) / 5
    return { t, x: scaleX(t), label: formatTick(t) }
  })
})

/** 根据指针横坐标找到最近的数据点，鼠标与手指滑动共用 */
function updateActiveByClientX(clientX: number, element: SVGSVGElement) {
  const rect = element.getBoundingClientRect()
  // svg 会按容器宽度等比缩放，需要换算回内部坐标
  const ratio = rect.width > 0 ? width.value / rect.width : 1
  const x = (clientX - rect.left) * ratio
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

function handlePointerMove(event: PointerEvent) {
  updateActiveByClientX(event.clientX, event.currentTarget as SVGSVGElement)
}

function handlePointerDown(event: PointerEvent) {
  updateActiveByClientX(event.clientX, event.currentTarget as SVGSVGElement)
}

/** 手指抬起后保留提示框，方便查看；鼠标移出才清除 */
function handlePointerLeave(event: PointerEvent) {
  if (event.pointerType === "mouse") {
    activeIndex.value = -1
  }
}

const activePoint = computed(() => validPoints.value[activeIndex.value])

const TOOLTIP_HEIGHT = 76
const TOOLTIP_WIDTH = 150
const TOOLTIP_GAP = 12

/**
 * 提示框贴在竖线侧面而不是压在竖线上：
 * 纵向比较当前点上下留白，横向优先放右侧，右侧空间不足时翻到左侧。
 */
const tooltipStyle = computed(() => {
  const point = activePoint.value
  if (!point) {
    return {}
  }
  const x = scaleX(point.t)
  const plotTop = PADDING.top
  const plotBottom = HEIGHT - PADDING.bottom
  const plotRight = width.value - PADDING.right
  const ys = [point.ask, point.bid].filter(value => value > 0).map(value => scaleY(value))
  const topLineY = ys.length ? Math.min(...ys) : plotTop
  const bottomLineY = ys.length ? Math.max(...ys) : plotBottom
  const spaceAbove = topLineY - plotTop
  const spaceBelow = plotBottom - bottomLineY
  const top = spaceAbove >= spaceBelow
    ? plotTop
    : Math.max(plotTop, plotBottom - TOOLTIP_HEIGHT)
  // 优先放右侧，右侧放不下再看左侧，两侧都放不下时选空间更大的一侧
  const fitsRight = x + TOOLTIP_GAP + TOOLTIP_WIDTH <= plotRight
  const fitsLeft = x - TOOLTIP_GAP - TOOLTIP_WIDTH >= PADDING.left
  const placeLeft = fitsRight ? false : (fitsLeft || (x - PADDING.left) > (plotRight - x))
  const rawLeft = placeLeft ? x - TOOLTIP_GAP : x + TOOLTIP_GAP
  const left = Math.min(Math.max(rawLeft, PADDING.left), plotRight)
  return {
    left: `${left}px`,
    top: `${top}px`,
    transform: `translateX(${placeLeft ? -100 : 0}%)`
  }
})

function formatFullTime(time: number) {
  const { year, month, day, hour, minute } = timePartsOf(time)
  return `${year}-${month}-${day} ${hour}:${minute}`
}
</script>

<template>
  <div ref="wrapRef" class="chart-wrapper">
    <svg
      :width="width"
      :height="HEIGHT"
      class="chart"
      @pointerdown="handlePointerDown"
      @pointermove="handlePointerMove"
      @pointerleave="handlePointerLeave"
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
        <span class="dot" :style="{ background: ASK_COLOR }" />{{ askLabel }}{{ labelSeparator }}
        {{ activePoint.ask > 0 ? `${currency}${Format.price(activePoint.ask)}` : "—" }}
      </div>
      <div class="row">
        <span class="dot" :style="{ background: BID_COLOR }" />{{ bidLabel }}{{ labelSeparator }}
        {{ activePoint.bid > 0 ? `${currency}${Format.price(activePoint.bid)}` : "—" }}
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
  // 手指横向滑动查看价格，纵向滑动仍可滚动页面
  touch-action: pan-y;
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
  // 上下翻转带轻微回弹，左右跟进与侧边翻转用缓出，避免生硬瞬移
  transition:
    top 0.32s cubic-bezier(0.34, 1.56, 0.64, 1),
    left 0.1s cubic-bezier(0.25, 0.8, 0.4, 1),
    transform 0.24s cubic-bezier(0.34, 1.56, 0.64, 1);
  will-change: left, top, transform;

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
