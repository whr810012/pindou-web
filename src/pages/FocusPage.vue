<script setup lang="ts">
import PButton from '@/components/ui/PButton.vue'
import PTag from '@/components/ui/PTag.vue'
import PLineProgress from '@/components/ui/PLineProgress.vue'
import { showToast } from '@/utils/platform-ui'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import BeadCanvas from '@/components/BeadCanvas.vue'
import MagnifierOverlay from '@/components/MagnifierOverlay.vue'
import { useFocusStore } from '@/stores/focus'
import { usePaletteStore } from '@/stores/palette'
import { useProjectStore } from '@/stores/project'
import { buildColorStats } from '@/utils/export'
import { ZONE_SPLIT_OPTIONS, zoneLabel } from '@/utils/focusZones'
import { ProjectStorage } from '@/utils/projectStorage'
import { usePageSeo } from '@/utils/seo'

usePageSeo('focus')

const router = useRouter()
const project = useProjectStore()
const paletteStore = usePaletteStore()
const focus = useFocusStore()

const magnifierPos = ref<{ row: number; col: number } | null>(null)

const grid = computed(() => project.grid)
const zoneProgress = computed(() => focus.progress(project.grid))
const totalProgress = computed(() => focus.totalProgress(project.grid))
const statProgressMap = computed(() => focus.paletteProgressMap(project.grid))

const stats = computed(() => {
  if (!project.grid) return []
  return buildColorStats(project.grid, paletteStore.brand, (id) => paletteStore.getDisplayCode(id))
})

const zoneCells = computed(() => {
  const cells: Array<{ zoneRow: number; zoneCol: number; label: string }> = []
  const split = focus.zoneSplit
  for (let r = 0; r < split.rows; r++) {
    for (let c = 0; c < split.cols; c++) {
      cells.push({ zoneRow: r, zoneCol: c, label: zoneLabel(split, r, c) })
    }
  }
  return cells
})

const focusRenderKey = computed(
  () =>
    `${focus.zoneEnabled}-${focus.activeZoneRow}-${focus.activeZoneCol}-${focus.zoneSplit.rows}-${focus.zoneSplit.cols}-${focus.highlightPaletteId ?? ''}`,
)

function isZoneActive(row: number, col: number) {
  return focus.isZoneCellActive(project.grid, row, col)
}

function onCellTap({ row, col }: { row: number; col: number }) {
  if (!project.grid) return
  const cell = project.grid[row][col]
  if (cell.isExternal) return
  if (focus.zoneEnabled && !isZoneActive(row, col)) {
    showToast({ title: '请先切换到该分区', icon: 'none' })
    return
  }
  focus.toggleCell(row, col)
  magnifierPos.value = { row, col }
}

function highlightStat(paletteId: string) {
  focus.setHighlight(paletteId)
}

function markHighlightedComplete() {
  const paletteId = focus.highlightPaletteId
  const stat = stats.value.find((item) => item.paletteId === paletteId)
  if (!project.grid || !paletteId || !stat) return
  const progress = statProgressMap.value.get(paletteId) ?? { done: 0, total: 0 }
  const doneAll = progress.done === progress.total && progress.total > 0
  if (doneAll) focus.unmarkPaletteComplete(project.grid, paletteId)
  else focus.markPaletteComplete(project.grid, paletteId)
  showToast({
    title: doneAll ? '已取消标记' : `已标记 ${stat.count} 豆`,
    icon: 'success',
  })
}

const highlightedDoneAll = computed(() => {
  const paletteId = focus.highlightPaletteId
  if (!paletteId) return false
  const progress = statProgressMap.value.get(paletteId) ?? { done: 0, total: 0 }
  return progress.done === progress.total && progress.total > 0
})

function onStatClick(paletteId: string) {
  highlightStat(paletteId)
}

function statBadge(paletteId: string) {
  return statProgressMap.value.get(paletteId) ?? { done: 0, total: 0 }
}

function snapshotProgress() {
  return focus.exportCompleted().slice().sort().join('|')
}

let progressSnapshot = snapshotProgress()
let persistTimer: ReturnType<typeof setTimeout> | null = null

function persistFocusProgress() {
  const next = snapshotProgress()
  if (next === progressSnapshot) return
  progressSnapshot = next
  if (!project.savedProjectId) {
    project.dirty = true
    return
  }
  try {
    ProjectStorage.updateCompletedCells(project.savedProjectId, focus.exportCompleted())
  } catch (error) {
    console.error(error)
    showToast({ title: '进度保存失败，请稍后重试', icon: 'none' })
  }
}

function schedulePersistFocusProgress() {
  if (persistTimer) clearTimeout(persistTimer)
  persistTimer = setTimeout(() => {
    persistTimer = null
    persistFocusProgress()
  }, 400)
}

watch(
  () => focus.completedCells,
  () => schedulePersistFocusProgress(),
)

onBeforeUnmount(() => {
  if (persistTimer) clearTimeout(persistTimer)
  persistFocusProgress()
})

</script>

<template>
  <div class="page page--dock">
    <header class="immersive-bar">
      <PButton size="mini" plain text="← 工作台" @click="router.push('/workspace')" />
      <span class="immersive-bar__title">专心拼豆</span>
    </header>
    <div v-if="!grid" class="empty">请先在工作台生成图纸</div>
    <template v-else>
      <div class="progress card">
        <span v-if="focus.zoneEnabled">
          当前分区 {{ zoneProgress.percent }}%（{{ zoneProgress.done }}/{{ zoneProgress.total }}）
          · 总进度 {{ totalProgress.percent }}%
        </span>
        <span v-else>总进度 {{ zoneProgress.percent }}%（{{ zoneProgress.done }}/{{ zoneProgress.total }}）</span>
        <PLineProgress :percentage="zoneProgress.percent" :height="8" />
      </div>

      <div class="card zone-bar">
        <div class="zone-row">
          <PButton
            size="mini"
            :type="focus.zoneEnabled ? 'primary' : 'default'"
            :text="focus.zoneEnabled ? '分区中' : '分区'"
            @click="focus.toggleZoneMode()"
          />
          <PButton v-if="focus.zoneEnabled" size="mini" plain text="下一区" @click="focus.nextZone()" />
          <template v-if="focus.zoneEnabled">
            <button
              v-for="zone in zoneCells"
              :key="`${zone.zoneRow}-${zone.zoneCol}`"
              type="button"
              class="zone-tab"
              :class="{
                'chip--active':
                  focus.activeZoneRow === zone.zoneRow && focus.activeZoneCol === zone.zoneCol,
              }"
              @click="focus.setActiveZone(zone.zoneRow, zone.zoneCol)"
            >
              {{ zone.label }}
            </button>
            <PTag
              v-for="(split, index) in ZONE_SPLIT_OPTIONS"
              :key="index"
              :text="`${split.rows}×${split.cols}`"
              size="mini"
              :plain="
                focus.zoneSplit.rows !== split.rows || focus.zoneSplit.cols !== split.cols
              "
              @click="focus.setZoneSplit(split)"
            />
          </template>
        </div>
      </div>

      <div class="palette-block">
        <div scroll-x class="palette-row">
          <button
            v-for="stat in stats"
            :key="stat.paletteId"
            type="button"
            class="chip"
            :class="{ 'chip--outline-active': focus.highlightPaletteId === stat.paletteId }"
            @click="onStatClick(stat.paletteId)"
          >
            <div class="swatch" :style="{ backgroundColor: stat.hex }">
              <span v-if="statBadge(stat.paletteId).total" class="badge">
                {{ statBadge(stat.paletteId).done }}/{{ statBadge(stat.paletteId).total }}
              </span>
            </div>
            <span>{{ stat.displayCode }}</span>
          </button>
        </div>
        <PButton
          v-if="focus.highlightPaletteId"
          size="mini"
          :plain="highlightedDoneAll"
          :text="highlightedDoneAll ? '取消此色标记' : '标记此色完成'"
          @click="markHighlightedComplete"
        />
      </div>

      <div class="canvas-scroll" scroll-x scroll-y>
        <BeadCanvas
          :grid="grid"
          :cell-size="12"
          :show-grid="true"
          :bead-style="project.params.beadStyle"
          :interactive="true"
          :simple-external="true"
          :highlight-palette-id="focus.highlightPaletteId"
          :completed-cells="focus.completedCells"
          :render-key="focusRenderKey"
          :is-zone-active="focus.zoneEnabled ? isZoneActive : undefined"
          :code-lookup="(id) => paletteStore.getDisplayCode(id)"
          @cell-tap="onCellTap"
        />
      </div>

      <MagnifierOverlay
        v-if="magnifierPos"
        :visible="focus.magnifierEnabled"
        :grid="grid"
        :row="magnifierPos.row"
        :col="magnifierPos.col"
        :cell-size="12"
        :bead-style="project.params.beadStyle"
        :code-lookup="(id) => paletteStore.getDisplayCode(id)"
      />

      <div class="bottom-dock">
        <PButton
          size="small"
          :text="focus.magnifierEnabled ? '关闭放大镜' : '打开放大镜'"
          @click="focus.toggleMagnifier()"
        />
      </div>
    </template>
  </div>
</template>

<style scoped lang="scss">
.progress text {
  display: block;
  margin-bottom: $pindou-space-sm;
  font-size: 13px;
}

.zone-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: $pindou-space-sm;
}

.immersive-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: $pindou-space-md;
}

.immersive-bar__title {
  font-family: $pindou-font-display;
  font-weight: 700;
  font-size: $pindou-font-md;
}

.palette-block {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: $pindou-space-sm;
}

.zone-tabs {
  white-space: nowrap;
  margin-bottom: $pindou-space-sm;
}

.zone-tab {
  display: inline-flex;
  align-items: center;
  padding: 4px 10px;
  border: 1px solid $pindou-border-light;
  border-radius: $pindou-radius-pill;
  background: $pindou-bg-subtle;
  font: inherit;
  font-size: $pindou-font-xs;
  font-weight: 600;
  color: $pindou-text-secondary;
  cursor: pointer;

  &.chip--active {
    border-color: rgba($pindou-primary, 0.4);
    background: rgba($pindou-primary, 0.1);
    color: $pindou-primary;
  }
}

.split-row {
  white-space: nowrap;
}

.palette-row {
  white-space: nowrap;
  margin-bottom: $pindou-space-md;
}

.canvas-scroll {
  max-height: min(68vh, 720px);
  overflow: auto;
  -webkit-overflow-scrolling: touch;
  margin-bottom: $pindou-space-md;
  border-radius: $pindou-radius-sm;
  background: $pindou-bg-muted;
  border: 1px solid $pindou-border-light;
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.04);
}

.chip {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  margin-right: 10px;
  padding: 8px 10px;
  border-radius: $pindou-radius-sm;
  border: 1px solid transparent;
  background: $pindou-bg-subtle;
  font: inherit;
  color: inherit;
  cursor: pointer;
  transition: border-color $pindou-duration-fast, background $pindou-duration-fast,
    box-shadow $pindou-duration-fast;

  &--active,
  &--outline-active {
    border-color: rgba($pindou-primary, 0.4);
    background: rgba($pindou-primary-light, 0.55);
    box-shadow: $pindou-shadow-sm;
  }
}

.swatch {
  width: 24px;
  height: 24px;
  border-radius: 4px;
  margin-bottom: $pindou-space-xs;
  position: relative;
}

.badge {
  position: absolute;
  right: -4px;
  top: -6px;
  background: rgba(0, 0, 0, 0.72);
  color: #fff;
  font-size: 9px;
  padding: 1px 4px;
  border-radius: $pindou-radius-pill;
  line-height: 1.2;
}
</style>
