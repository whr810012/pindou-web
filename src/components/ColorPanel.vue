<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import PButton from '@/components/ui/PButton.vue'
import type { ColorStat } from '@wangdandan810012/bead-core'
import { countMinorColors, DEFAULT_MINOR_MERGE_MAX } from '@pindou/app-shared'

const MINOR_MAX_KEY = 'pindou.merge.minorMax'

function readMinorMax(): number {
  try {
    const value = Number(localStorage.getItem(MINOR_MAX_KEY))
    if (Number.isFinite(value) && value >= 1 && value <= 99) return Math.round(value)
  } catch {
    /* ignore */
  }
  return DEFAULT_MINOR_MERGE_MAX
}

const props = defineProps<{
  stats: ColorStat[]
  excludedIds: string[]
  remapCount?: number
}>()

const emit = defineEmits<{
  replace: [fromId: string, toId: string, toHex: string]
  remove: [paletteId: string]
  pickOther: [paletteId: string]
  restoreAll: []
  mergeMinors: [maxCount: number]
}>()

const selectedId = ref<string | null>(null)
const minorMax = ref(readMinorMax())

const totalBeads = computed(() => props.stats.reduce((sum, s) => sum + s.count, 0))
const restoreCount = computed(() => props.excludedIds.length + (props.remapCount ?? 0))
const selected = computed(() => props.stats.find((item) => item.paletteId === selectedId.value) ?? null)
const minorCount = computed(() => countMinorColors(props.stats, minorMax.value))

watch(
  () => props.stats.map((item) => item.paletteId).join(','),
  () => {
    if (selectedId.value && !props.stats.some((item) => item.paletteId === selectedId.value)) {
      selectedId.value = null
    }
  },
)

watch(minorMax, (value) => {
  const next = Number(value)
  if (!Number.isFinite(next)) return
  const clamped = Math.min(99, Math.max(1, Math.round(next)))
  if (clamped !== value) minorMax.value = clamped
  try {
    localStorage.setItem(MINOR_MAX_KEY, String(clamped))
  } catch {
    /* ignore quota */
  }
})

function onMergeMinors() {
  const maxCount = Math.min(99, Math.max(1, Math.round(Number(minorMax.value) || DEFAULT_MINOR_MERGE_MAX)))
  minorMax.value = maxCount
  emit('mergeMinors', maxCount)
}

function onColorClick(stat: ColorStat) {
  if (!selectedId.value) {
    selectedId.value = stat.paletteId
    return
  }
  if (selectedId.value === stat.paletteId) {
    selectedId.value = null
    return
  }
  emit('replace', selectedId.value, stat.paletteId, stat.hex)
  selectedId.value = null
}
</script>

<template>
  <div class="color-panel">
    <div class="color-panel__head">
      <div>
        <span class="color-panel__title">采购清单</span>
        <span class="color-panel__summary">{{ stats.length }} 色 · 共 {{ totalBeads }} 豆</span>
      </div>
      <PButton
        v-if="restoreCount"
        size="mini"
        plain
        :text="`恢复 ${restoreCount} 色`"
        @click="emit('restoreAll')"
      />
    </div>
    <p class="color-panel__hint">
      <template v-if="selected">
        已选 {{ selected.displayCode }} · 再点另一种色替换
      </template>
      <template v-else>点一种色，再点另一种即可替换</template>
    </p>
    <div class="color-panel__merge">
      <span>将</span>
      <input
        v-model.number="minorMax"
        class="color-panel__merge-input"
        type="number"
        min="1"
        max="99"
        inputmode="numeric"
        aria-label="合并颗数上限"
      />
      <span>粒及以下并入相近主色</span>
      <PButton
        size="mini"
        type="primary"
        plain
        :disabled="!minorCount"
        :text="minorCount ? `合并 ${minorCount} 色` : '合并'"
        @click="onMergeMinors"
      />
    </div>
    <div v-if="selected" class="color-panel__actions">
      <PButton
        size="mini"
        type="error"
        plain
        text="删除"
        :disabled="stats.length < 2"
        @click="emit('remove', selected.paletteId)"
      />
      <PButton size="mini" plain text="其他色…" @click="emit('pickOther', selected.paletteId)" />
      <PButton size="mini" plain text="取消" @click="selectedId = null" />
    </div>
    <div class="color-panel__list">
      <button
        v-for="stat in stats"
        :key="stat.paletteId"
        type="button"
        class="color-item"
        :class="{
          'color-item--excluded': excludedIds.includes(stat.paletteId),
          'color-item--selected': selectedId === stat.paletteId,
        }"
        @click="onColorClick(stat)"
      >
        <span class="color-item__swatch" :style="{ backgroundColor: stat.hex }" />
        <span class="color-item__code">{{ stat.displayCode }}</span>
        <span class="color-item__count">{{ stat.count }} 粒</span>
      </button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.color-panel {
  background: $pindou-bg-card;
  border: 1px solid $pindou-border;
  border-radius: $pindou-radius-md;
  padding: $pindou-space-md;
  margin-bottom: $pindou-space-md;
  box-shadow: $pindou-shadow-sm;
}

.color-panel__head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 6px;
}

.color-panel__title {
  display: block;
  font-family: $pindou-font-display;
  font-weight: 800;
  font-size: $pindou-font-md;
}

.color-panel__summary {
  display: block;
  margin-top: 4px;
  font-size: $pindou-font-sm;
  color: $pindou-text-muted;
}

.color-panel__hint {
  margin: 0 0 10px;
  font-size: $pindou-font-xs;
  color: $pindou-text-hint;
  line-height: 1.4;
}

.color-panel__merge {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  margin-bottom: 10px;
  font-size: $pindou-font-xs;
  color: $pindou-text-muted;
  line-height: 1.4;
}

.color-panel__merge-input {
  width: 48px;
  height: 28px;
  padding: 0 6px;
  border: 1px solid $pindou-border;
  border-radius: $pindou-radius-sm;
  background: #fff;
  text-align: center;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: $pindou-text;
  -moz-appearance: textfield;

  &::-webkit-outer-spin-button,
  &::-webkit-inner-spin-button {
    -webkit-appearance: none;
    margin: 0;
  }
}

.color-panel__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}

.color-panel__list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(148px, 1fr));
  gap: 8px;
  max-height: 280px;
  overflow-y: auto;
  padding-right: 2px;
}

.color-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px 10px;
  border: 1px solid $pindou-border-light;
  border-radius: $pindou-radius-sm;
  background: $pindou-bg-subtle;
  cursor: pointer;
  text-align: left;
  transition: border-color 0.15s, background 0.15s, transform 0.1s;

  &:hover {
    border-color: rgba($pindou-primary, 0.3);
    background: #fff;
  }

  &:active {
    transform: scale(0.98);
  }

  &--excluded {
    opacity: 0.5;
    text-decoration: line-through;
  }

  &--selected {
    border-color: $pindou-primary;
    background: rgba($pindou-primary, 0.08);
    box-shadow: 0 0 0 1px rgba($pindou-primary, 0.2);
  }
}

.color-item__swatch {
  width: 22px;
  height: 22px;
  border-radius: 6px;
  flex-shrink: 0;
  border: 1px solid rgba(0, 0, 0, 0.08);
}

.color-item__code {
  flex: 1;
  font-size: $pindou-font-sm;
  font-weight: 600;
  color: $pindou-text;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.color-item__count {
  font-size: $pindou-font-xs;
  color: $pindou-text-muted;
  flex-shrink: 0;
}
</style>
