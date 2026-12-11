import type { RouteRecordRaw } from "vue-router"
import locale from "@/locales"

const Layouts = () => import("@/layouts/index.vue")
const { t } = locale.global

/**
 * 私有路由配置
 * 这些路由只会在私有版本中包含
 * 在构建公开版本时，这些路由和对应的页面文件将不会被打包
 */
export const privateRoutes: RouteRecordRaw[] = [
  {
    path: "/",
    component: Layouts,
    redirect: "/enhancest",
    children: [
      {
        path: "enhancest",
        component: () => import("@/pages/enhancest/index.vue"),
        name: "Enhancest",
        meta: {
          title: t("超级强化计算"),
          elIcon: "MagicStick",
          affix: false,
          sort: 70
        }
      }
    ]
  },
  {
    path: "/",
    component: Layouts,
    redirect: "/jungle",
    meta: {
      title: t("打野工具"),
      elIcon: "Compass",
      sort: 40
    },
    children: [
      {
        path: "jungle",
        component: () => import("@/pages/jungle/index.vue"),
        name: "Jungle",
        meta: {
          title: t("打野工具"),
          affix: false,
          elIcon: "Compass"
        }
      },
      {
        path: "junglest",
        component: () => import("@/pages/junglest/index.vue"),
        name: "junglest",
        meta: {
          title: t("超级打野工具"),
          affix: false,
          elIcon: "Compass"
        }
      },
      {
        path: "junglerit",
        component: () => import("@/pages/junglest/inherit.vue"),
        name: "junglerit",
        meta: {
          title: t("继承打野工具"),
          affix: false,
          elIcon: "Compass"
        }
      },
      {
        path: "inherit",
        component: () => import("@/pages/inherit/index.vue"),
        name: "inherit",
        meta: {
          title: t("继承"),
          affix: false,
          elIcon: "Compass"
        }
      },
      {
        path: "decompose",
        component: () => import("@/pages/decompose/index.vue"),
        name: "decompose",
        meta: {
          title: t("分解"),
          affix: false,
          elIcon: "Compass"
        }
      },
      {
        path: "pickout",
        component: () => import("@/pages/jungle/pickout.vue"),
        name: "Pickout",
        meta: {
          title: t("捡漏工具"),
          affix: false,
          elIcon: "Compass"
        }
      }
    ]
  },
  {
    path: "/",
    component: Layouts,
    redirect: "/manualchemy",
    children: [
      {
        path: "manualchemy",
        component: () => import("@/pages/manualchemy/index.vue"),
        name: "Manualchemy",
        meta: {
          title: t("制作炼金"),
          svgIcon: "dashboard",
          sort: 30
        }
      }
    ]
  },
  {
    path: "/",
    component: Layouts,
    redirect: "/enhanposer",
    meta: {
      sort: 80
    },
    children: [
      {
        path: "enhanposest",
        component: () => import("@/pages/enhanposer/enhanposest.vue"),
        name: "Enhanposest",
        meta: {
          title: t("超级强化分解"),
          affix: false,
          svgIcon: "dashboard",
          sort: 80
        }
      }
    ]
  },
  {
    path: "/",
    component: Layouts,
    redirect: "/about",
    meta: {
      sort: 90
    },
    children: [
      {
        path: "about",
        component: () => import("@/pages/about/index.vue"),
        name: "About",
        meta: {
          title: t("关于"),
          affix: false,
          elIcon: "InfoFilled",
          sort: 90
        }
      }
    ]
  }
]
