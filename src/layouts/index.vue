<script lang="ts" setup>
import AnnouncementBanner from "@@/components/AnnouncementBanner/index.vue"
import { useDevice } from "@@/composables/useDevice"
import { useLayoutMode } from "@@/composables/useLayoutMode"
import { useWatermark } from "@@/composables/useWatermark"
import { setCssVar } from "@@/utils/css"
import { useSettingsStore } from "@/pinia/stores/settings"
import { useResize } from "./composables/useResize"
import LeftMode from "./modes/LeftMode.vue"
import LeftTopMode from "./modes/LeftTopMode.vue"
import TopMode from "./modes/TopMode.vue"

// Layout 布局响应式
useResize()

const { setWatermark, clearWatermark } = useWatermark()
const { isMobile } = useDevice()
const { isLeft, isTop, isLeftTop } = useLayoutMode()
const settingsStore = useSettingsStore()
const { showWatermark } = storeToRefs(settingsStore)

// 标签栏已移除，其高度置零，保证 Logo 组件高度和 Header 区域高度始终一致
setCssVar("--v3-tagsview-height", "0px")

// 开启或关闭系统水印
watchEffect(() => {
  showWatermark.value ? setWatermark(import.meta.env.VITE_APP_TITLE) : clearWatermark()
})
</script>

<template>
  <div class="layout-wrapper">
    <!-- 公告横幅 -->
    <AnnouncementBanner />

    <!-- 主布局 -->
    <div class="layout-main">
      <!-- 左侧模式 -->
      <LeftMode v-if="isLeft || isMobile" />
      <!-- 顶部模式 -->
      <TopMode v-else-if="isTop" />
      <!-- 混合模式 -->
      <LeftTopMode v-else-if="isLeftTop" />
    </div>
  </div>
</template>

<style scoped lang="scss">
.layout-wrapper {
  width: 100%;
  height: 100%;
}

.layout-main {
  width: 100%;
  height: 100%;
}
</style>
