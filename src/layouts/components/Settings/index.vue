<script lang="ts" setup>
import { removeLayoutsConfig } from "@@/utils/cache/local-storage"
import { Refresh } from "@element-plus/icons-vue"
import { useSettingsStore } from "@/pinia/stores/settings"
import MenuOrder from "./MenuOrder.vue"
import SelectLayoutMode from "./SelectLayoutMode.vue"

const settingsStore = useSettingsStore()

// 使用 storeToRefs 将提取的属性保持其响应性
const {
  showThemeSwitch,
  showScreenfull,
  showWatermark,
  showGreyMode,
  showColorWeakness
} = storeToRefs(settingsStore)

const { t } = useI18n()
/** 定义 switch 设置项 */
const switchSettings = {
  [t("显示切换主题按钮")]: showThemeSwitch,
  [t("显示全屏按钮")]: showScreenfull,
  [t("开启系统水印")]: showWatermark,
  [t("显示灰色模式")]: showGreyMode,
  [t("显示色弱模式")]: showColorWeakness
}

/** 重置项目配置 */
function resetLayoutsConfig() {
  removeLayoutsConfig()
  location.reload()
}
</script>

<template>
  <div class="setting-container">
    <h4>{{ t('布局配置') }}</h4>
    <SelectLayoutMode />
    <el-divider />
    <h4>{{ t('功能配置') }}</h4>
    <div v-for="(settingValue, settingName, index) in switchSettings" :key="index" class="setting-item">
      <span class="setting-name">{{ settingName }}</span>
      <el-switch v-model="settingValue.value" />
    </div>
    <el-divider />
    <h4>{{ t('菜单排序') }}</h4>
    <MenuOrder />
    <el-button type="danger" :icon="Refresh" @click="resetLayoutsConfig">
      {{ t('重置') }}
    </el-button>
  </div>
</template>

<style lang="scss" scoped>
.setting-container {
  padding: 20px;
  .setting-item {
    font-size: 14px;
    color: var(--el-text-color-regular);
    padding: 5px 0;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    .setting-name {
      // 文案较长时换行显示，避免被截断
      flex: 1;
      min-width: 0;
      line-height: 1.5;
      word-break: break-word;
    }
    .el-switch {
      flex-shrink: 0;
    }
  }
  .el-button {
    margin-top: 40px;
    width: 100%;
  }
}
</style>
