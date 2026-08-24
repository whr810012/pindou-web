<script setup lang="ts">
import { computed } from 'vue'
import type { EditorTool } from '@/types/app'
import { EDITOR_TOOL_META } from '@/utils/editorHints'

defineProps<{
  tool: EditorTool
  canUndo?: boolean
  canRedo?: boolean
  historyCount?: number
}>()

const emit = defineEmits<{
  change: [tool: EditorTool]
  undo: []
  redo: []
  history: []
}>()

const tools = Object.entries(EDITOR_TOOL_META).map(([key, meta]) => ({
  key: key as EditorTool,
  ...meta,
}))

const paintTools = computed(() => tools.filter((item) => ['brush', 'fill', 'rect'].includes(item.key)))
const pickTools = computed(() => tools.filter((item) => ['picker', 'replace', 'eraser'].includes(item.key)))
</script>

<template>
  <div class="toolbar">
    <div class="tool-group">
      <div class="tool-group__head">
        <span class="tool-group__title">绘制</span>
        <span class="tool-group__hint">画 / 填 / 框</span>
      </div>
      <div class="tool-row">
        <button
          v-for="item in paintTools"
          :key="item.key"
          type="button"
          class="tool"
          :class="{ active: tool === item.key }"
          :title="`${item.label}（${item.shortcut}）— ${item.hint}`"
          @click="emit('change', item.key)"
        >
          <span class="tool-icon">{{ item.icon }}</span>
          <span class="tool-label">{{ item.label }}</span>
        </button>
      </div>
    </div>

    <div class="tool-group">
      <div class="tool-group__head">
        <span class="tool-group__title">整理</span>
        <span class="tool-group__hint">吸 / 换 / 擦</span>
      </div>
      <div class="tool-row">
        <button
          v-for="item in pickTools"
          :key="item.key"
          type="button"
          class="tool"
          :class="{ active: tool === item.key }"
          :title="`${item.label}（${item.shortcut}）— ${item.hint}`"
          @click="emit('change', item.key)"
        >
          <span class="tool-icon">{{ item.icon }}</span>
          <span class="tool-label">{{ item.label }}</span>
        </button>
      </div>
    </div>

    <div class="history-row">
      <button
        type="button"
        class="tool tool--sm"
        :class="{ disabled: !canUndo }"
        title="撤销（Ctrl+Z）"
        @click="canUndo && emit('undo')"
      >
        ↩ 撤销
      </button>
      <button
        type="button"
        class="tool tool--sm"
        :class="{ disabled: !canRedo }"
        title="重做（Ctrl+Y）"
        @click="canRedo && emit('redo')"
      >
        ↪ 重做
      </button>
      <button type="button" class="tool tool--sm" title="查看编辑历史" @click="emit('history')">
        历史{{ historyCount ? ` (${historyCount})` : '' }}
      </button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.toolbar {
  background: rgba(255, 255, 255, 0.98);
  border-radius: $pindou-radius-md;
  padding: 10px;
  border: 1px solid rgba($pindou-primary, 0.12);
  box-shadow: $pindou-shadow-md;
}

.tool-group + .tool-group {
  margin-top: 8px;
}

.tool-group__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.tool-group__title {
  font-size: $pindou-font-xs;
  font-weight: 700;
  color: $pindou-text-secondary;
  letter-spacing: 0.04em;
}

.tool-group__hint {
  font-size: 10px;
  color: $pindou-text-hint;
}

.tool-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}

.history-row {
  display: flex;
  gap: 6px;
  margin-top: 6px;
}

.tool {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-height: 54px;
  padding: 8px 6px;
  border: 1px solid transparent;
  border-radius: $pindou-radius-sm;
  font-size: $pindou-font-sm;
  background: linear-gradient(180deg, #fff 0%, $pindou-bg-subtle 100%);
  color: $pindou-text-secondary;
  cursor: pointer;
  transition: background 0.15s, color 0.15s, border-color 0.15s, transform 0.15s;

  &:hover {
    transform: translateY(-1px);
    border-color: rgba($pindou-primary, 0.2);
    color: $pindou-text;
  }
}

.tool--sm {
  flex: 1;
  flex-direction: row;
  min-height: 38px;
  font-size: $pindou-font-xs;
}

.tool-icon {
  font-size: 17px;
  line-height: 1;
}

.tool-label {
  font-size: 11px;
  line-height: 1.2;
  font-weight: 600;
}

.tool.active {
  background: linear-gradient(180deg, rgba($pindou-primary, 0.96), $pindou-primary-dark);
  color: #fff;
  border-color: rgba($pindou-primary-dark, 0.8);
  box-shadow: $pindou-shadow-glow;
  font-weight: 600;
}

.tool.disabled {
  opacity: 0.35;
  cursor: not-allowed;
  pointer-events: none;
}
</style>
