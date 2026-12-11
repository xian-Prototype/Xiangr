import { LayoutModeEnum } from "@@/constants/app-key"
import { getLayoutsConfig } from "@@/utils/cache/local-storage"

/** 项目配置类型 */
export interface LayoutsConfig {
  /** 布局模式 */
  layoutMode: LayoutModeEnum
  /** 是否显示消息通知 */
  showNotify: boolean
  /** 是否显示切换主题按钮 */
  showThemeSwitch: boolean
  /** 是否显示全屏按钮 */
  showScreenfull: boolean
  /** 是否显示搜索按钮 */
  showSearchMenu: boolean
  /** 开启系统水印 */
  showWatermark: boolean
  /** 是否显示灰色模式 */
  showGreyMode: boolean
  /** 是否显示色弱模式 */
  showColorWeakness: boolean
  /** 菜单排序，存放路由 name */
  menuOrder: string[]
}

/** 默认菜单排序 */
export const DEFAULT_MENU_ORDER = [
  "Dashboard",
  "PriceTrend",
  "Manualchemy",
  "Jungle",
  "Enhancer",
  "Enhanposer",
  "Enhancest",
  "Enhanposest",
  "About"
]

/** 默认配置 */
const DEFAULT_CONFIG: LayoutsConfig = {
  layoutMode: LayoutModeEnum.Top,
  showNotify: false,
  showThemeSwitch: true,
  showScreenfull: true,
  showSearchMenu: false,
  showWatermark: false,
  showGreyMode: false,
  showColorWeakness: false,
  menuOrder: DEFAULT_MENU_ORDER
}

/** 项目配置 */
export const layoutsConfig: LayoutsConfig = { ...DEFAULT_CONFIG, ...getLayoutsConfig() }
