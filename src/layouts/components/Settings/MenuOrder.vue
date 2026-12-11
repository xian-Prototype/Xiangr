<script lang="ts" setup>
import type { RouteRecordRaw } from "vue-router"
import { DEFAULT_MENU_ORDER } from "@/layouts/config"
import { usePermissionStore } from "@/pinia/stores/permission"
import { useSettingsStore } from "@/pinia/stores/settings"

const permissionStore = usePermissionStore()
const settingsStore = useSettingsStore()
const { t } = useI18n()

interface MenuEntry {
  name: string
  title: string
}

/** 拖动状态：起点、当前落点 */
const dragIndex = ref(-1)
const overIndex = ref(-1)
const listRef = ref<HTMLDivElement>()

function visibleChildOf(item: RouteRecordRaw) {
  return item.children?.find(child => !child.meta?.hidden)
}

function menuNameOf(item: RouteRecordRaw) {
  return (visibleChildOf(item)?.name ?? item.name ?? "").toString()
}

/** 当前可见菜单，按设置里的顺序排列 */
const menuEntries = computed<MenuEntry[]>(() => {
  const list = permissionStore.routes
    .filter(item => !item.meta?.hidden)
    .map(item => ({
      name: menuNameOf(item),
      title: (visibleChildOf(item)?.meta?.title ?? item.meta?.title ?? menuNameOf(item)).toString()
    }))
    .filter(item => item.name)
  const order = settingsStore.menuOrder || []
  const sorted = list.filter(item => order.includes(item.name))
    .sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name))
  return [...sorted, ...list.filter(item => !order.includes(item.name))]
})

/** 指针按下开始拖动；触屏只允许从手柄拖动，避免与抽屉滚动冲突 */
function startDrag(index: number, event: PointerEvent) {
  if (event.pointerType !== "mouse" && !(event.target as HTMLElement).closest(".handle")) {
    return
  }
  dragIndex.value = index
  overIndex.value = index
  window.addEventListener("pointermove", onPointerMove)
  window.addEventListener("pointerup", stopDrag, { once: true })
  window.addEventListener("pointercancel", stopDrag, { once: true })
}

/** 拖动过程中按指针纵坐标实时计算落点 */
function onPointerMove(event: PointerEvent) {
  if (dragIndex.value === -1) {
    return
  }
  const rows = listRef.value?.querySelectorAll<HTMLElement>(".menu-order-item")
  if (!rows || rows.length === 0) {
    return
  }
  let target = rows.length - 1
  for (let i = 0; i < rows.length; i++) {
    const rect = rows[i].getBoundingClientRect()
    if (event.clientY < rect.top + rect.height / 2) {
      target = i
      break
    }
  }
  overIndex.value = target
  event.preventDefault()
}

function stopDrag() {
  const from = dragIndex.value
  const to = overIndex.value
  if (from !== -1 && to !== -1 && from !== to) {
    const names = menuEntries.value.map(item => item.name)
    const moved = names.splice(from, 1)[0]
    names.splice(to, 0, moved)
    settingsStore.menuOrder = names
  }
  dragIndex.value = -1
  overIndex.value = -1
  window.removeEventListener("pointermove", onPointerMove)
}

function resetOrder() {
  settingsStore.menuOrder = [...DEFAULT_MENU_ORDER]
}
</script>

<template>
  <div ref="listRef" class="menu-order" :class="{ 'dragging-active': dragIndex !== -1 }">
    <div
      v-for="(item, index) in menuEntries"
      :key="item.name"
      class="menu-order-item"
      :class="{
        'dragging': dragIndex === index,
        'drop-target': overIndex === index && dragIndex !== -1 && dragIndex !== index,
      }"
      @pointerdown="startDrag(index, $event)"
    >
      <svg class="handle" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <g fill="currentColor">
          <circle cx="5" cy="3" r="1.4" />
          <circle cx="11" cy="3" r="1.4" />
          <circle cx="5" cy="8" r="1.4" />
          <circle cx="11" cy="8" r="1.4" />
          <circle cx="5" cy="13" r="1.4" />
          <circle cx="11" cy="13" r="1.4" />
        </g>
      </svg>
      <span class="menu-order-name">{{ item.title }}</span>
    </div>
    <el-button size="small" class="reset-order" @click="resetOrder">
      {{ t('恢复默认顺序') }}
    </el-button>
  </div>
</template>

<style lang="scss" scoped>
.menu-order {
  display: flex;
  flex-direction: column;
  gap: 4px;

  &.dragging-active {
    user-select: none;

    .menu-order-item {
      cursor: grabbing;
    }
  }

  &-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 4px;
    background: var(--el-bg-color);
    font-size: 14px;
    color: var(--el-text-color-regular);
    cursor: grab;
    transition:
      opacity 0.15s,
      border-color 0.15s,
      transform 0.15s;

    &.dragging {
      opacity: 0.45;
    }

    &.drop-target {
      border-color: var(--el-color-primary);
      transform: translateY(1px);
    }

    .handle {
      color: var(--el-text-color-placeholder);
      cursor: grab;
      flex-shrink: 0;
      // 触屏拖动手柄时不触发页面滚动
      touch-action: none;
    }
  }

  &-name {
    // 菜单名较长时换行显示，避免被截断
    flex: 1;
    min-width: 0;
    line-height: 1.5;
    word-break: break-word;
  }

  .reset-order {
    align-self: flex-start;
    margin-top: 6px;
  }
}
</style>
