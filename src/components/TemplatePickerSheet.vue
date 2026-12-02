<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import PDrawer from '@/components/ui/PDrawer.vue'
import { showToast } from '@/utils/platform-ui'
import { assetUrl } from '@/utils/assetUrl'

interface TemplateItem {
  id: string
  title: string
  thumbnail: string
  image: string
  credit?: string
  kind?: string
}

const props = defineProps<{ show: boolean }>()
const emit = defineEmits<{
  close: []
  pick: [imagePath: string]
}>()

const items = ref<TemplateItem[]>([])
const loading = ref(false)
const loadError = ref('')
const loadedOnce = ref(false)

async function loadTemplates() {
  if (loadedOnce.value && items.value.length) return
  loading.value = true
  loadError.value = ''
  try {
    const res = await fetch(assetUrl('/static/templates/templates.json'))
    if (!res.ok) throw new Error(`素材库加载失败（${res.status}）`)
    const data = (await res.json()) as { items: TemplateItem[] }
    items.value = (data.items ?? [])
      .filter((item) => item.kind !== 'svg')
      .map((item) => ({
        ...item,
        thumbnail: assetUrl(item.thumbnail),
        image: assetUrl(item.image),
      }))
    if (!items.value.length) loadError.value = '素材库是空的'
    loadedOnce.value = true
  } catch (error) {
    console.error(error)
    loadError.value = error instanceof Error ? error.message : '素材库加载失败'
    showToast({ title: loadError.value, icon: 'none' })
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  if (props.show) void loadTemplates()
})

watch(
  () => props.show,
  (visible) => {
    if (visible) void loadTemplates()
  },
)

function onPick(item: TemplateItem) {
  emit('pick', item.image)
  emit('close')
}
</script>

<template>
  <PDrawer :model-value="show" @update:model-value="(v) => !v && emit('close')">
    <div class="craft-drawer">
      <h2 class="craft-drawer__title">素材库</h2>
      <p class="craft-hint">真实照片试做拼豆；点选后进入工作台生成图纸</p>
      <div v-if="loading" class="template-loading">加载中…</div>
      <p v-else-if="loadError" class="template-loading">{{ loadError }}</p>
      <div v-else class="template-grid">
        <button
          v-for="item in items"
          :key="item.id"
          type="button"
          class="template-item"
          @click="onPick(item)"
        >
          <img class="template-item__thumb" :src="item.thumbnail" :alt="item.title" loading="lazy" />
          <span class="template-item__label">{{ item.title }}</span>
          <span v-if="item.credit" class="template-item__credit">{{ item.credit }}</span>
        </button>
      </div>
    </div>
  </PDrawer>
</template>

<style scoped lang="scss">
.template-loading {
  padding: 24px;
  text-align: center;
  color: $pindou-text-muted;
  font-size: $pindou-font-sm;
}

.template-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(124px, 1fr));
  gap: 12px;
}

.template-item {
  border: 1px solid $pindou-border-light;
  border-radius: $pindou-radius-sm;
  padding: 8px;
  background: $pindou-bg-card;
  cursor: pointer;
  transition: border-color $pindou-duration-fast, box-shadow $pindou-duration-fast,
    transform $pindou-duration-fast;

  &:hover {
    border-color: rgba($pindou-primary, 0.35);
    box-shadow: $pindou-shadow-sm;
    transform: translateY(-1px);
  }
}

.template-item__thumb {
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: $pindou-radius-sm;
  display: block;
  border: 1px solid $pindou-border-light;
  background: $pindou-bg-subtle;
}

.template-item__label {
  display: block;
  margin-top: 6px;
  font-size: $pindou-font-xs;
  font-weight: 700;
  text-align: center;
  color: $pindou-text;
}

.template-item__credit {
  display: block;
  margin-top: 2px;
  font-size: 10px;
  text-align: center;
  color: $pindou-text-hint;
  line-height: 1.3;
}
</style>
