import { h } from "vue"
import locales from "@/locales"
import { useGameStoreOutside } from "@/pinia/stores/game"

const { t } = locales.global

/**
 * 计算完成提示：第一行显示耗时，第二行显示行情数据更新时间
 * @param startTime 计算开始时间戳
 */
export function showCalcSuccessMessage(startTime: number) {
  const timestamp = useGameStoreOutside().marketData?.timestamp
  const updateTime = timestamp ? new Date(timestamp * 1000).toLocaleString() : "--"
  ElMessage.success({
    message: h("span", { style: "display: block; text-align: center" }, [
      t("计算完成，耗时{0}秒", [(Date.now() - startTime) / 1000]),
      h("br"),
      t("数据更新于：{0}", [updateTime])
    ]),
    // 内容变为两行，展示时长在默认 3 秒基础上增加 1 秒
    duration: 4000
  })
}
