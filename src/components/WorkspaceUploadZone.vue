<script setup lang="ts">
import { computed } from 'vue'

defineProps<{
  dragOver?: boolean
}>()

const emit = defineEmits<{
  pick: []
  template: []
  ai: []
  xhs: []
  pixelText: []
}>()

const pasteShortcut = computed(() => {
  if (typeof navigator === 'undefined') return 'Ctrl+V'
  return /Mac|iPhone|iPad/i.test(navigator.userAgent) ? '⌘V' : 'Ctrl+V'
})

const primaryEntries = [
  {
    key: 'pick' as const,
    label: '上传图片',
    desc: '本地照片 / 插画直接做图纸',
    note: '拖拽或粘贴也行',
    tone: 'primary',
  },
  {
    key: 'ai' as const,
    label: 'AI 拼豆图纸',
    desc: '选图后由 AI 生成拼豆图',
    note: '推荐模糊照片',
    tone: 'violet',
  },
  {
    key: 'template' as const,
    label: '素材库',
    desc: '现成图一键试效果',
    note: '免上传',
    tone: 'accent',
  },
]

const secondaryEntries = [
  { key: 'xhs' as const, label: '小红书导入' },
  { key: 'text' as const, label: '像素文字' },
]

function onPrimary(key: (typeof primaryEntries)[number]['key']) {
  if (key === 'pick') emit('pick')
  else if (key === 'ai') emit('ai')
  else emit('template')
}

function onSecondary(key: (typeof secondaryEntries)[number]['key']) {
  if (key === 'xhs') emit('xhs')
  else emit('pixelText')
}
</script>

<template>
  <div
    class="upload-zone"
    :class="{ 'upload-zone--drag': dragOver }"
    aria-label="选择开始方式"
  >
    <div class="upload-zone__aura" aria-hidden="true" />
    <div class="upload-zone__ring" aria-hidden="true" />

    <div class="upload-zone__layout">
      <header class="upload-zone__hero">
        <span class="upload-zone__badge">本地处理</span>
        <p class="upload-zone__eyebrow">开始做拼豆</p>
        <h2 class="upload-zone__title">{{ dragOver ? '松开即可上传图片' : '选一种开始方式' }}</h2>
        <p class="upload-zone__desc">
          不必先埋头找菜单：上传、AI 出图、素材库都在这里
        </p>
      </header>

      <div class="entry-grid" role="list">
        <button
          v-for="item in primaryEntries"
          :key="item.key"
          type="button"
          class="entry-card"
          :class="`entry-card--${item.tone}`"
          role="listitem"
          @click="onPrimary(item.key)"
        >
          <span class="entry-card__note">{{ item.note }}</span>
          <span class="entry-card__label">{{ item.label }}</span>
          <span class="entry-card__desc">{{ item.desc }}</span>
          <span class="entry-card__go" aria-hidden="true">→</span>
        </button>
      </div>

      <p class="upload-zone__hint">
        也可拖拽图片到此处，或 {{ pasteShortcut }} 粘贴
      </p>

      <div class="upload-secondary" aria-label="其他方式">
        <button
          v-for="item in secondaryEntries"
          :key="item.key"
          type="button"
          class="upload-secondary__link"
          @click="onSecondary(item.key)"
        >
          {{ item.label }}
        </button>
      </div>
    </div>

    <div v-if="dragOver" class="upload-zone__drop-layer" aria-hidden="true">
      <div class="upload-zone__drop-ring">
        <span class="upload-zone__drop-icon">↧</span>
      </div>
      <span class="upload-zone__drop-text">松开鼠标，导入图片</span>
    </div>
  </div>
</template>

<style scoped lang="scss">
.upload-zone {
  position: relative;
  padding: 3px;
  border-radius: calc(#{$pindou-radius-lg} + 4px);
  isolation: isolate;
}

.upload-zone__aura {
  position: absolute;
  inset: 8% 12%;
  background: radial-gradient(ellipse at 30% 20%, rgba($pindou-primary, 0.12), transparent 65%);
  pointer-events: none;
  z-index: 0;
}

.upload-zone__ring {
  position: absolute;
  inset: 0;
  z-index: 0;
  border-radius: inherit;
  padding: 2px;
  background: linear-gradient(
    125deg,
    rgba($pindou-primary, 0.45),
    rgba($pindou-accent, 0.35),
    rgba($pindou-primary, 0.4)
  );
  opacity: 0.55;
  pointer-events: none;

  &::before {
    content: '';
    display: block;
    width: 100%;
    height: 100%;
    border-radius: calc(#{$pindou-radius-lg} + 2px);
    background: $pindou-bg-page;
  }
}

.upload-zone__layout {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 20px 16px 18px;
  border: 2px dashed rgba($pindou-primary, 0.18);
  border-radius: $pindou-radius-lg;
  background-color: rgba($pindou-bg-card, 0.96);
}

.upload-zone--drag .upload-zone__layout {
  border-color: transparent;
  background-color: rgba($pindou-primary-light, 0.55);
}

.upload-zone__hero {
  position: relative;
  text-align: center;
}

.upload-zone__badge {
  position: absolute;
  top: 0;
  right: 0;
  padding: 4px 9px;
  border-radius: $pindou-radius-pill;
  background: rgba($pindou-success-bg, 0.95);
  border: 1px solid rgba($pindou-success, 0.22);
  color: $pindou-success;
  font-size: 9px;
  font-weight: 700;
}

.upload-zone__eyebrow {
  margin: 0;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: $pindou-primary;
}

.upload-zone__title {
  margin: 6px 0 0;
  font-family: $pindou-font-display;
  font-size: clamp(18px, 4.5vw, 22px);
  font-weight: 800;
  letter-spacing: -0.02em;
  color: $pindou-text;
  line-height: 1.2;
}

.upload-zone__desc {
  margin: 6px 0 0;
  font-size: $pindou-font-sm;
  color: $pindou-text-muted;
  line-height: 1.45;
}

.entry-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 10px;

  @media (min-width: 560px) {
    grid-template-columns: repeat(3, 1fr);
  }
}

.entry-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  min-height: 118px;
  padding: 14px 14px 16px;
  border: 1px solid $pindou-border-light;
  border-radius: $pindou-radius-md;
  background: $pindou-bg-subtle;
  text-align: left;
  cursor: pointer;
  transition:
    border-color $pindou-duration-fast,
    background $pindou-duration-fast,
    transform $pindou-duration-fast,
    box-shadow $pindou-duration-fast;

  &:hover {
    transform: translateY(-1px);
    box-shadow: $pindou-shadow-sm;
  }

  &--primary {
    border-color: rgba($pindou-primary, 0.28);
    background: linear-gradient(165deg, rgba($pindou-primary-light, 0.75), #fff 70%);

    &:hover {
      border-color: rgba($pindou-primary, 0.45);
    }
  }

  &--violet {
    border-color: rgba(#6b5fc7, 0.28);
    background: linear-gradient(165deg, rgba(#6b5fc7, 0.1), #fff 72%);

    &:hover {
      border-color: rgba(#6b5fc7, 0.45);
    }

    .entry-card__note {
      color: #6b5fc7;
    }
  }

  &--accent {
    border-color: rgba($pindou-accent, 0.35);
    background: linear-gradient(165deg, rgba($pindou-accent, 0.12), #fff 72%);

    &:hover {
      border-color: rgba($pindou-accent, 0.5);
    }

    .entry-card__note {
      color: pindou-darken($pindou-accent, 8%);
    }
  }
}

.entry-card__note {
  font-size: 10px;
  font-weight: 700;
  color: $pindou-primary;
}

.entry-card__label {
  font-family: $pindou-font-display;
  font-size: $pindou-font-lg;
  font-weight: 800;
  color: $pindou-text;
  line-height: 1.2;
}

.entry-card__desc {
  font-size: $pindou-font-xs;
  color: $pindou-text-muted;
  line-height: 1.4;
}

.entry-card__go {
  position: absolute;
  right: 12px;
  bottom: 12px;
  font-size: 16px;
  color: $pindou-text-hint;
}

.upload-zone__hint {
  margin: 0;
  text-align: center;
  font-size: $pindou-font-xs;
  color: $pindou-text-hint;
}

.upload-secondary {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px 16px;
}

.upload-secondary__link {
  border: none;
  background: none;
  padding: 4px 0;
  color: $pindou-text-muted;
  font-size: $pindou-font-sm;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    color: $pindou-primary;
    text-decoration: underline;
  }
}

.upload-zone__drop-layer {
  position: absolute;
  inset: 3px;
  z-index: 5;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  border-radius: $pindou-radius-lg;
  background: rgba($pindou-primary-light, 0.88);
  backdrop-filter: blur(6px);
}

.upload-zone__drop-ring {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 72px;
  height: 72px;
  border-radius: 50%;
  border: 2px dashed $pindou-primary;
  background: rgba(#fff, 0.75);
}

.upload-zone__drop-icon {
  font-size: 28px;
  font-weight: 700;
  color: $pindou-primary;
  line-height: 1;
}

.upload-zone__drop-text {
  font-family: $pindou-font-display;
  font-size: $pindou-font-lg;
  font-weight: 800;
  color: $pindou-primary-dark;
}
</style>
