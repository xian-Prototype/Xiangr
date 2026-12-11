<script lang="ts" setup>
import { useGreyAndColorWeakness } from "@@/composables/useGreyAndColorWeakness"
import { useTheme } from "@@/composables/useTheme"
import en from "element-plus/es/locale/lang/en"
import es from "element-plus/es/locale/lang/es"
import fr from "element-plus/es/locale/lang/fr"
import ja from "element-plus/es/locale/lang/ja"
import ko from "element-plus/es/locale/lang/ko"
import pt from "element-plus/es/locale/lang/pt"
import ru from "element-plus/es/locale/lang/ru"
import zhCn from "element-plus/es/locale/lang/zh-cn"
import zhTw from "element-plus/es/locale/lang/zh-tw"

const { initTheme } = useTheme()
const { initGreyAndColorWeakness } = useGreyAndColorWeakness()
// 初始化主题
initTheme()
// 初始化灰色模式和色弱模式
initGreyAndColorWeakness()

const { locale } = useI18n()
const elLocale = computed(() => {
  switch (locale.value) {
    case "en":
      return en
    case "zhCn":
      return zhCn
    case "zhTw":
      return zhTw
    case "ja":
      return ja
    case "ko":
      return ko
    case "fr":
      return fr
    case "es":
      return es
    case "pt":
      return pt
    case "ru":
      return ru
    default:
      return en
  }
})
</script>

<template>
  <el-config-provider :locale="elLocale">
    <router-view />
  </el-config-provider>
</template>
