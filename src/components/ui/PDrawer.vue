<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps<{
  modelValue: boolean
  title?: string
}>()

const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

const panelRef = ref<HTMLElement | null>(null)
const titleId = `p-drawer-title-${Math.random().toString(36).slice(2, 8)}`
let lastFocus: HTMLElement | null = null

function close() {
  emit('update:modelValue', false)
}

function focusableElements() {
  const root = panelRef.value
  if (!root) return []
  return [...root.querySelectorAll<HTMLElement>(
    'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
  )].filter((el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true')
}

function onKeydown(event: KeyboardEvent) {
  if (!props.modelValue) return
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
    return
  }
  if (event.key !== 'Tab') return
  const items = focusableElements()
  if (!items.length) return
  const first = items[0]!
  const last = items[items.length - 1]!
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

watch(
  () => props.modelValue,
  async (open) => {
    if (open) {
      lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
      await nextTick()
      document.addEventListener('keydown', onKeydown)
      const items = focusableElements()
      ;(items[0] ?? panelRef.value)?.focus()
      return
    }
    document.removeEventListener('keydown', onKeydown)
    if (lastFocus?.isConnected) lastFocus.focus()
    lastFocus = null
  },
)

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <Teleport to="body">
    <div v-if="modelValue" class="p-modal" @click.self="close">
      <div
        ref="panelRef"
        class="p-modal__panel"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="title ? titleId : undefined"
        tabindex="-1"
      >
        <header v-if="title" class="p-modal__header">
          <h3 :id="titleId">{{ title }}</h3>
          <button type="button" class="p-modal__close" aria-label="关闭" @click="close">×</button>
        </header>
        <div class="p-modal__body">
          <slot />
        </div>
        <footer v-if="$slots.footer" class="p-modal__footer">
          <slot name="footer" />
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.p-modal {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba($pindou-text, 0.42);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: $pindou-space-md;
  animation: modal-fade-in 0.2s $pindou-ease-out both;

  @media (min-width: 640px) {
    align-items: center;
  }
}

@keyframes modal-fade-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.p-modal__panel {
  width: 100%;
  max-width: 480px;
  max-height: 90vh;
  background: $pindou-bg-card;
  border: 1px solid $pindou-border;
  border-radius: $pindou-radius-lg $pindou-radius-lg 0 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  box-shadow: $pindou-shadow-dock;
  animation: modal-slide-up 0.28s $pindou-ease-out both;

  &:focus {
    outline: none;
  }

  @media (min-width: 640px) {
    border-radius: $pindou-radius-lg;
  }
}

@keyframes modal-slide-up {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.p-modal__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: $pindou-space-md $pindou-space-lg;
  border-bottom: 1px solid $pindou-border-light;
  background: $pindou-bg-subtle;

  h3 {
    margin: 0;
    font-family: $pindou-font-display;
    font-size: $pindou-font-lg;
    font-weight: 700;
  }
}

.p-modal__close {
  border: none;
  background: $pindou-bg-muted;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
  color: $pindou-text-muted;
  transition: background $pindou-duration-fast;

  &:hover {
    background: pindou-darken($pindou-bg-muted, 4%);
    color: $pindou-text;
  }
}

.p-modal__body {
  padding: $pindou-space-lg;
  overflow: auto;
  flex: 1;
}

.p-modal__footer {
  padding: $pindou-space-md $pindou-space-lg;
  border-top: 1px solid $pindou-border-light;
  display: flex;
  gap: $pindou-space-sm;
  justify-content: flex-end;
  background: $pindou-bg-subtle;
}
</style>

