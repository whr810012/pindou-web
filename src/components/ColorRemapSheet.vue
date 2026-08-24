<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { ColorStat, PaletteEntry } from '@wangdandan810012/bead-core'
import { hexToRgb } from '@wangdandan810012/bead-core'
import PButton from '@/components/ui/PButton.vue'
import PDrawer from '@/components/ui/PDrawer.vue'

const props = defineProps<{
  show: boolean
  source: ColorStat | null
  palette: PaletteEntry[]
  codeLookup: (id: string) => string
}>()

const emit = defineEmits<{
  close: []
  replace: [toId: string, toHex: string]
}>()

const keyword = ref('')

watch(
  () => props.show,
  (open) => {
    if (open) keyword.value = ''
  },
)

const choices = computed(() => {
  const q = keyword.value.trim().toLowerCase()
  const currentId = props.source?.paletteId
  return props.palette.filter((entry) => {
    if (entry.id === currentId) return false
    if (!q) return true
    const code = props.codeLookup(entry.id).toLowerCase()
    return code.includes(q) || entry.hex.toLowerCase().includes(q)
  })
})

const title = computed(() =>
  props.source ? `${props.source.displayCode} 换成` : '换成其他色',
)

function chipTextColor(hex: string) {
  const rgb = hexToRgb(hex)
  if (!rgb) return '#fff'
  const lum = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255
  return lum > 0.62 ? '#1a1a1a' : '#fff'
}
</script>

<template>
  <PDrawer :model-value="show" :title="title" @update:model-value="(v) => !v && emit('close')">
    <div v-if="source" class="remap">
      <input
        v-model="keyword"
        class="remap__search"
        type="search"
        placeholder="搜索色号或色值"
      />
      <p v-if="!choices.length" class="remap__empty">没有匹配的色号</p>
      <div v-else class="remap__manual">
        <button
          v-for="entry in choices"
          :key="entry.id"
          type="button"
          class="remap__chip"
          :style="{ backgroundColor: entry.hex, color: chipTextColor(entry.hex) }"
          :title="codeLookup(entry.id)"
          @click="emit('replace', entry.id, entry.hex)"
        >
          <span>{{ codeLookup(entry.id) }}</span>
        </button>
      </div>
    </div>

    <template #footer>
      <PButton block plain text="取消" @click="emit('close')" />
    </template>
  </PDrawer>
</template>

<style scoped lang="scss">
.remap {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.remap__search {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid $pindou-border;
  border-radius: $pindou-radius-sm;
  background: $pindou-bg-elevated;
  font-size: $pindou-font-sm;
}

.remap__empty {
  margin: 0;
  font-size: $pindou-font-sm;
  color: $pindou-text-hint;
}

.remap__manual {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(72px, 1fr));
  gap: 6px;
  max-height: 320px;
  overflow: auto;
}

.remap__chip {
  min-height: 44px;
  padding: 6px 4px;
  border: 1px solid rgba(0, 0, 0, 0.08);
  border-radius: $pindou-radius-sm;
  cursor: pointer;
  font-size: 11px;
  font-weight: 700;

  &:hover {
    transform: translateY(-1px);
  }
}
</style>
