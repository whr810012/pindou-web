<script setup lang="ts">
import { computed } from 'vue'
import PButton from '@/components/ui/PButton.vue'
import PDrawer from '@/components/ui/PDrawer.vue'
import { useEditorStore } from '@/stores/editor'

defineProps<{ show: boolean }>()

const emit = defineEmits<{
  close: []
  jump: [index: number]
  clear: []
}>()

const editor = useEditorStore()

const steps = computed(() => {
  const items = editor.historySteps.map((step) => ({
    ...step,
    time: formatTime(step.at),
  }))
  items.push({
    index: editor.history.length,
    at: Date.now(),
    label: '当前',
    time: '现在',
  })
  return items
})

function formatTime(ts: number) {
  const d = new Date(ts)
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}:${d.getSeconds().toString().padStart(2, '0')}`
}
</script>

<template>
  <PDrawer :model-value="show" title="编辑历史" @update:model-value="(v) => !v && emit('close')">
    <div class="history-sheet">
      <div class="history-head">
        <div>
          <span class="title">编辑历史（{{ editor.snapshotCount }} 步）</span>
          <p class="hint">点击任一步骤可回退到该状态</p>
        </div>
        <PButton size="sm" plain text="清空" @click="emit('clear')" />
      </div>
      <div class="list">
      <div
        v-for="step in steps"
        :key="step.index"
        class="row"
        :class="{ current: step.label === '当前' }"
        @click="emit('jump', step.index)"
      >
        <span class="row-main">
          <span class="label">{{ step.label }}</span>
          <span class="time">{{ step.time }}</span>
        </span>
        <span class="jump">{{ step.label === '当前' ? '当前' : '回到这里' }}</span>
      </div>
      </div>
    </div>
  </PDrawer>
</template>

<style scoped lang="scss">
.history-sheet {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.history-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid rgba($pindou-primary, 0.12);
  border-radius: $pindou-radius-md;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba($pindou-primary-light, 0.45));
}

.title {
  display: block;
  font-family: $pindou-font-display;
  font-size: $pindou-font-md;
  font-weight: 800;
}

.hint {
  margin: 6px 0 0;
  font-size: $pindou-font-xs;
  color: $pindou-text-muted;
}

.list {
  max-height: 52vh;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid $pindou-border-light;
  border-radius: $pindou-radius-sm;
  background: $pindou-bg-card;
  cursor: pointer;

  &:hover {
    border-color: rgba($pindou-primary, 0.24);
    box-shadow: $pindou-shadow-sm;
  }
}

.row-main {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.row.current {
  background: rgba($pindou-primary, 0.08);
  border-color: rgba($pindou-primary, 0.22);
}

.label {
  font-size: $pindou-font-sm;
  font-weight: 700;
  color: $pindou-text;
}

.time {
  font-size: $pindou-font-xs;
  color: $pindou-text-muted;
}

.jump {
  flex-shrink: 0;
  font-size: $pindou-font-xs;
  font-weight: 700;
  color: $pindou-primary;
}
</style>
