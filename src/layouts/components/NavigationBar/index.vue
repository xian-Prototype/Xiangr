<script lang="ts" setup>
import Globalization from "@@/components/Globalization/index.vue"
import Screenfull from "@@/components/Screenfull/index.vue"
import ThemeSwitch from "@@/components/ThemeSwitch/index.vue"
import { useDevice } from "@@/composables/useDevice"
import { useLayoutMode } from "@@/composables/useLayoutMode"
import { Setting } from "@element-plus/icons-vue"
import { useAppStore } from "@/pinia/stores/app"
import { useSettingsStore } from "@/pinia/stores/settings"
import { Breadcrumb, Hamburger, Settings, Sidebar } from "../index"

const { isMobile } = useDevice()
const { isTop } = useLayoutMode()
const appStore = useAppStore()
const settingsStore = useSettingsStore()
const { showThemeSwitch, showScreenfull } = storeToRefs(settingsStore)

const { t } = useI18n()

/** 设置抽屉显示状态 */
const settingsVisible = ref(false)

/** 切换侧边栏 */
function toggleSidebar() {
  appStore.toggleSidebar(false)
}
</script>

<template>
  <div class="navigation-bar">
    <Hamburger
      v-if="!isTop || isMobile"
      :is-active="appStore.sidebar.opened"
      class="hamburger"
      @toggle-click="toggleSidebar"
    />
    <Breadcrumb v-if="!isTop || isMobile" class="breadcrumb" />
    <Sidebar v-if="isTop && !isMobile" class="sidebar" />
    <div class="right-menu">
      <!-- <SearchMenu v-if="showSearchMenu" class="right-menu-item" /> -->
      <Globalization class="right-menu-item" />
      <el-tooltip effect="dark" :content="t('设置')" placement="bottom">
        <el-icon class="right-menu-item" :size="20" @click="settingsVisible = true">
          <Setting />
        </el-icon>
      </el-tooltip>
      <Screenfull v-if="showScreenfull" class="right-menu-item" />
      <ThemeSwitch v-if="showThemeSwitch" class="right-menu-item" />
      <!-- <Notify v-if="showNotify" class="right-menu-item" /> -->
    </div>
    <el-drawer v-model="settingsVisible" size="300px" :with-header="false">
      <Settings />
    </el-drawer>
  </div>
</template>

<style lang="scss" scoped>
.navigation-bar {
  height: var(--v3-navigationbar-height);
  overflow: hidden;
  color: var(--v3-navigationbar-text-color);
  display: flex;
  justify-content: space-between;
  .hamburger {
    display: flex;
    align-items: center;
    height: 100%;
    padding: 0 15px;
    cursor: pointer;
  }
  .breadcrumb {
    flex: 1;
    // 参考 Bootstrap 的响应式设计将宽度设置为 576
    @media screen and (max-width: 576px) {
      display: none;
    }
  }
  .sidebar {
    flex: 1;
    // 设置 min-width 是为了让 Sidebar 里的 el-menu 宽度自适应
    min-width: 0px;
    :deep(.el-menu) {
      background-color: transparent;
    }
    :deep(.el-sub-menu) {
      &.is-active {
        .el-sub-menu__title {
          color: var(--el-color-primary);
        }
      }
    }
  }
  .right-menu {
    margin-right: 10px;
    height: 100%;
    display: flex;
    align-items: center;
    gap: 20px;
    &-item {
      display: flex;
      align-items: center;
      cursor: pointer;
    }
    .user {
      display: flex;
      align-items: center;
      .el-avatar {
        margin-right: 10px;
      }
      span {
        font-size: 16px;
      }
    }
  }
}
</style>
