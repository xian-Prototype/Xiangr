import { createI18n } from "vue-i18n"
import lang from "./lang"

export type MessageSchema = typeof lang
export type Lang = keyof MessageSchema

const storageKey = "lang-storage-key"
const defaultLang: Lang = "en"

/** 根据浏览器/系统语言推断默认语言：中文与官方支持的其它语言按语言代码匹配，剩余回退英文 */
function detectLang(): Lang {
  const code = (navigator.languages?.[0] || navigator.language || "").toLowerCase()
  if (code.startsWith("zh")) {
    // zh-TW / zh-HK / zh-MO / zh-Hant 视为繁体，其余中文（zh-CN / zh-SG / zh-Hans）视为简体
    const isTraditional = /-(tw|hk|mo)\b/.test(code) || code.includes("hant")
    return isTraditional ? "zhTw" : "zhCn"
  }
  const matched = ["ja", "ko", "fr", "es", "pt", "ru"].find(item => code.startsWith(item))
  return (matched as Lang) || defaultLang
}

export function getLang(): Lang {
  const saved = localStorage.getItem(storageKey) as Lang | null
  return saved && saved in lang ? saved : detectLang()
}

export function setLang(value: string) {
  return localStorage.setItem(storageKey, value)
}

/**
 * 直接获取翻译文本，用于简单的文本映射，优化性能
 * @param key 翻译键
 */
export function getTrans(key: string) {
  const messages = toRaw(lang[i18n.global.locale.value]) as Record<string, string>
  return messages[key] || key
}

const i18n = createI18n({
  legacy: false,
  locale: getLang(),
  globalInjection: true,
  messages: lang,
  missingWarn: false
})
export default i18n
