import uiEs from "../ui/es"
import uiFr from "../ui/fr"
import uiJa from "../ui/ja"
import uiKo from "../ui/ko"
import uiPt from "../ui/pt"
import uiRu from "../ui/ru"
import en from "./en"
import es from "./es"
import fr from "./fr"
import ja from "./ja"
import ko from "./ko"
import pt from "./pt"
import ru from "./ru"
import zhCn from "./zh-cn"
import zhTw from "./zh-tw"

// 官方语言包只含物品/动作名，栏目名等界面文案由 ../ui 补充，其余缺失文案用英文兜底
export default {
  en,
  zhCn,
  zhTw,
  ja: { ...en, ...ja, ...uiJa },
  ko: { ...en, ...ko, ...uiKo },
  fr: { ...en, ...fr, ...uiFr },
  es: { ...en, ...es, ...uiEs },
  pt: { ...en, ...pt, ...uiPt },
  ru: { ...en, ...ru, ...uiRu }
}
