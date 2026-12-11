<script setup lang="ts">
import type { Lang } from "@/locales"
import GlobalizationIcon from "@@/assets/icons/globalization.svg?component"
import locales, { setLang } from "@/locales"

const { locale } = locales.global

const langOptions: Array<{ value: Lang, label: string }> = [
  { value: "en", label: "English" },
  { value: "zhCn", label: "简体中文" },
  { value: "zhTw", label: "繁體中文" },
  { value: "ja", label: "日本語" },
  { value: "ko", label: "한국어" },
  { value: "fr", label: "Français" },
  { value: "es", label: "Español" },
  { value: "pt", label: "Português" },
  { value: "ru", label: "Русский" }
]

function onSelectLang(value: Lang) {
  if (value === locale.value) {
    return
  }
  setLang(value)
  // 路由与菜单标题在启动时生成，重载后整体切换语言
  location.reload()
}
</script>

<template>
  <el-dropdown trigger="hover">
    <GlobalizationIcon class="lang-icon" />
    <template #dropdown>
      <el-dropdown-menu>
        <el-dropdown-item
          v-for="item in langOptions"
          :key="item.value"
          :class="locale === item.value ? 'selected' : ''"
          @click="onSelectLang(item.value)"
        >
          <div>
            {{ item.label }}
          </div>
        </el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<style lang="scss" scoped>
.lang-icon {
  width: 20px;
  height: 20px;
  cursor: pointer;
  outline: none;
}

:deep(.selected) {
  background-color: #f5f7fa;
  color: #409eff;
}
</style>
