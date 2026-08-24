<script setup lang="ts">
import PButton from '@/components/ui/PButton.vue'
import PDrawer from '@/components/ui/PDrawer.vue'
import type { ImportModeGroup } from '@pindou/app-shared'

withDefaults(
  defineProps<{
    show: boolean
    recommendedGroup?: ImportModeGroup
    recommendedReason?: string
    analyzing?: boolean
  }>(),
  {
    recommendedGroup: 'direct',
    recommendedReason: '',
    analyzing: false,
  },
)

const emit = defineEmits<{
  close: []
  choose: [group: ImportModeGroup]
}>()

const groups: Array<{ id: ImportModeGroup; title: string; desc: string }> = [
  {
    id: 'direct',
    title: '直接生成图纸',
    desc: '适合拼豆原图/像素稿，以及追求图片还原度的情况。按格子直接铺，尽量贴近原图。',
  },
  {
    id: 'simplify',
    title: '先简化再生成',
    desc: '适合照片等其他图片。先做成中间图再出图纸，色块更干净、更好拼。',
  },
]
</script>

<template>
  <PDrawer :model-value="show" title="选择生成方式" @update:model-value="emit('close')">
    <div class="import-mode__intro">
      <p class="import-mode__lead">
        拼豆原图、追求图片还原度：选「直接生成图纸」。其他图片：选「先简化再生成」。
      </p>
      <p v-if="analyzing" class="import-mode__hint">正在识别图片类型…</p>
      <p v-else-if="recommendedReason" class="import-mode__hint">
        {{ recommendedReason }} 也可点另一种方式。
      </p>
    </div>

    <div class="import-mode__options">
      <button
        v-for="item in groups"
        :key="item.id"
        type="button"
        class="import-mode__card"
        :class="{ 'import-mode__card--accent': item.id === recommendedGroup }"
        @click="emit('choose', item.id)"
      >
        <span
          class="import-mode__badge"
          :class="{ 'import-mode__badge--primary': item.id !== recommendedGroup }"
        >
          {{ item.id === recommendedGroup ? '推荐' : '备选' }}
        </span>
        <strong>{{ item.title }}</strong>
        <p>{{ item.desc }}</p>
      </button>
    </div>

    <template #footer>
      <PButton block plain text="取消" @click="emit('close')" />
      <PButton
        block
        type="primary"
        :disabled="analyzing"
        :text="analyzing ? '识别中…' : '使用推荐方式'"
        @click="emit('choose', recommendedGroup)"
      />
    </template>
  </PDrawer>
</template>

<style scoped lang="scss">
.import-mode__intro {
  margin: 0 0 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.import-mode__lead {
  margin: 0;
  font-size: $pindou-font-sm;
  color: $pindou-text;
  line-height: 1.65;
}

.import-mode__hint {
  margin: 0;
  font-size: $pindou-font-sm;
  color: $pindou-text-secondary;
  line-height: 1.65;
}

.import-mode__options {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.import-mode__card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
  padding: 16px;
  border: 1px solid $pindou-border-light;
  border-radius: $pindou-radius-md;
  background: $pindou-bg-subtle;
  text-align: left;
  cursor: pointer;
  transition:
    border-color $pindou-duration-fast,
    box-shadow $pindou-duration-fast,
    transform $pindou-duration-fast;

  strong {
    font-size: $pindou-font-md;
    color: $pindou-text;
    line-height: 1.4;
  }

  p {
    margin: 0;
    font-size: $pindou-font-sm;
    color: $pindou-text-muted;
    line-height: 1.6;
  }

  &:hover {
    border-color: rgba($pindou-primary, 0.28);
    box-shadow: $pindou-shadow-sm;
    transform: translateY(-1px);
  }

  &--accent {
    background: rgba($pindou-primary, 0.05);
    border-color: rgba($pindou-primary, 0.18);
  }
}

.import-mode__badge {
  display: inline-flex;
  padding: 3px 8px;
  border-radius: $pindou-radius-pill;
  background: rgba($pindou-accent, 0.12);
  color: $pindou-accent;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.04em;

  &--primary {
    background: rgba($pindou-primary, 0.1);
    color: $pindou-primary;
  }
}
</style>
