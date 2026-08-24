<script setup lang="ts">
import { useRouter } from 'vue-router'
import PButton from '@/components/ui/PButton.vue'
import PDrawer from '@/components/ui/PDrawer.vue'
import PTag from '@/components/ui/PTag.vue'
import PCell from '@/components/ui/PCell.vue'
import PSwitch from '@/components/ui/PSwitch.vue'
import { showToast, showModal, setClipboardData } from '@/utils/platform-ui'
import type { BrandSystem } from '@wangdandan810012/bead-core'
import { computed, onMounted, ref, watch } from 'vue'
import { usePaletteStore } from '@/stores/palette'
import {
  BRAND_OPTIONS,
  MODE_OPTIONS,
  PALETTE_PRESET_OPTIONS,
} from '@/types/app'
import type { ParamPreset, ProjectParams } from '@/types/app'
import { DEFAULT_IMAGE_ADJUST, DEFAULT_PHOTO_OPTIMIZE } from '@/types/app'
import { getMaxGridWidth } from '@/adapters'
import {
  createParamPresetId,
  loadParamPresets,
  saveParamPresets,
} from '@/utils/paramPresetsStorage'
import { decodeParamPresetShare, encodeParamPresetShare } from '@/utils/paramPresetShare'

const props = defineProps<{
  show: boolean
  params: ProjectParams
  brand: BrandSystem
}>()

const emit = defineEmits<{
  close: []
  confirm: [payload: { params: ProjectParams; brand: BrandSystem }]
  applyPreset: [preset: ParamPreset]
}>()

const router = useRouter()
const paletteStore = usePaletteStore()
const maxGrid = getMaxGridWidth()
const savedPresets = ref<ParamPreset[]>([])
const shareCode = ref('')
const importCode = ref('')
const draftParams = ref<ProjectParams>({ ...props.params })
const draftBrand = ref<BrandSystem>(props.brand)

function syncDraft() {
  draftParams.value = {
    ...props.params,
    imageAdjust: { ...props.params.imageAdjust },
    photoOptimize: { ...props.params.photoOptimize },
  }
  draftBrand.value = props.brand
}

const presetOptions = computed(() => {
  const custom = paletteStore.customPalettes.map((p) => ({
    label: `${p.name} (${p.entries.length})`,
    value: p.id,
  }))
  return [...PALETTE_PRESET_OPTIONS, ...custom]
})

onMounted(() => {
  savedPresets.value = loadParamPresets()
})

watch(
  () => props.show,
  (show) => {
    if (show) syncDraft()
  },
)

function goPaletteEditor() {
  emit('close')
  router.push('/palette')
}

function saveCurrentPreset() {
  showModal({
    title: '保存参数预设',
    editable: true,
    placeholderText: '预设名称',
    success: (res) => {
      if (!res.confirm) return
      const name = res.content?.trim() || `预设 ${savedPresets.value.length + 1}`
      const preset: ParamPreset = {
        id: createParamPresetId(),
        name,
        params: { ...draftParams.value },
        brand: draftBrand.value,
        updatedAt: Date.now(),
      }
      savedPresets.value = [preset, ...savedPresets.value]
      saveParamPresets(savedPresets.value)
      showToast({ title: '已保存预设', icon: 'success' })
    },
  })
}

function applyPreset(preset: ParamPreset) {
  emit('applyPreset', preset)
  showToast({ title: `已应用：${preset.name}`, icon: 'success' })
}

function deletePreset(id: string) {
  savedPresets.value = savedPresets.value.filter((p) => p.id !== id)
  saveParamPresets(savedPresets.value)
}

function exportCurrentPresetShare() {
  shareCode.value = encodeParamPresetShare({
    name: `当前参数 ${draftParams.value.gridWidth}格`,
    params: { ...draftParams.value },
    brand: draftBrand.value,
  })
  setClipboardData({
    data: shareCode.value,
    success: () => showToast({ title: '已复制参数分享码', icon: 'success' }),
    fail: () => showToast({ title: '复制失败，请手动复制分享码', icon: 'none' }),
  })
}

function exportPresetShare(preset: ParamPreset) {
  shareCode.value = encodeParamPresetShare(preset)
  setClipboardData({
    data: shareCode.value,
    success: () => showToast({ title: '已复制分享码', icon: 'success' }),
    fail: () => showToast({ title: '复制失败，请手动复制分享码', icon: 'none' }),
  })
}

function importPresetFromCode() {
  try {
    const preset = decodeParamPresetShare(importCode.value)
    savedPresets.value = [preset, ...savedPresets.value.filter((p) => p.id !== preset.id)]
    saveParamPresets(savedPresets.value)
    importCode.value = ''
    showToast({ title: `已导入：${preset.name}`, icon: 'success' })
  } catch (error) {
    showToast({ title: (error as Error).message || '解析失败', icon: 'none' })
  }
}

function onGridWidthInput(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  draftParams.value = { ...draftParams.value, gridWidth: value }
}

function onMergeThresholdInput(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  draftParams.value = { ...draftParams.value, mergeThreshold: value }
}

function onMaxColorsInput(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  draftParams.value = { ...draftParams.value, maxColors: value }
}

function onAdjustInput(key: 'brightness' | 'contrast' | 'saturation', e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  draftParams.value = {
    ...draftParams.value,
    imageAdjust: { ...draftParams.value.imageAdjust, [key]: value },
  }
}

function resetImageAdjust() {
  draftParams.value = {
    ...draftParams.value,
    imageAdjust: { ...DEFAULT_IMAGE_ADJUST },
  }
}

function onPhotoOptimizeChange(key: 'denoise' | 'sharpen', value: boolean) {
  draftParams.value = {
    ...draftParams.value,
    photoOptimize: { ...draftParams.value.photoOptimize, [key]: value },
  }
}

function setMode(mode: string) {
  draftParams.value = { ...draftParams.value, mode: mode as ProjectParams['mode'] }
}

function setDespeckle(value: boolean) {
  draftParams.value = { ...draftParams.value, despeckle: value }
}

function setPalettePreset(palettePresetId: string) {
  draftParams.value = { ...draftParams.value, palettePresetId }
}

function setBeadStyle(beadStyle: 'square' | 'tube') {
  draftParams.value = { ...draftParams.value, beadStyle }
}

function setDraftBrand(brand: BrandSystem) {
  draftBrand.value = brand
}

function modeLabel(mode: string) {
  return MODE_OPTIONS.find((item) => item.value === mode)?.label.replace(/（.+）/, '') ?? mode
}

function confirmDraft() {
  emit('confirm', {
    params: {
      ...draftParams.value,
      imageAdjust: { ...draftParams.value.imageAdjust },
      photoOptimize: { ...draftParams.value.photoOptimize },
    },
    brand: draftBrand.value,
  })
}
</script>

<template>
  <PDrawer
    title="生成参数"
    :model-value="show"
    @update:model-value="(v) => !v && emit('close')"
  >
    <div class="settings-sheet">
      <section class="settings-card">
        <header class="settings-card__head">
          <h4>图纸</h4>
          <p>改完点底部「应用」才会重新生成</p>
        </header>

        <div class="settings-field">
          <div class="settings-field__label">
            <span>横向格数</span>
            <strong>{{ draftParams.gridWidth }}</strong>
          </div>
          <input
            type="range"
            class="craft-range"
            :value="draftParams.gridWidth"
            :min="20"
            :max="maxGrid"
            @input="onGridWidthInput"
          />
        </div>

        <div class="settings-field">
          <span class="settings-field__name">解析模式</span>
          <div class="settings-seg" role="group" aria-label="解析模式">
            <button
              v-for="item in MODE_OPTIONS"
              :key="item.value"
              type="button"
              class="settings-seg__btn"
              :class="{ 'is-on': draftParams.mode === item.value }"
              @click="setMode(item.value)"
            >
              {{ item.label.replace(/（.+）/, '') }}
            </button>
          </div>
        </div>

        <div class="settings-field">
          <span class="settings-field__name">图纸外观</span>
          <div class="settings-seg" role="group" aria-label="图纸外观">
            <button
              type="button"
              class="settings-seg__btn"
              :class="{ 'is-on': draftParams.beadStyle !== 'tube' }"
              @click="setBeadStyle('square')"
            >
              方形
            </button>
            <button
              type="button"
              class="settings-seg__btn"
              :class="{ 'is-on': draftParams.beadStyle === 'tube' }"
              @click="setBeadStyle('tube')"
            >
              圆管形
            </button>
          </div>
        </div>

        <div class="settings-field">
          <div class="settings-field__label">
            <span>合并阈值</span>
            <strong>{{ draftParams.mergeThreshold }}</strong>
          </div>
          <input
            type="range"
            class="craft-range"
            :value="draftParams.mergeThreshold"
            :min="0"
            :max="40"
            @input="onMergeThresholdInput"
          />
          <p class="settings-note">照片建议保持 0；卡通图可略提高。</p>
        </div>

        <div class="settings-field settings-field--last">
          <div class="settings-field__label">
            <span>最大颜色数</span>
            <strong>{{ draftParams.maxColors === 0 ? '不限' : draftParams.maxColors }}</strong>
          </div>
          <input
            type="range"
            class="craft-range"
            :value="draftParams.maxColors"
            :min="0"
            :max="48"
            @input="onMaxColorsInput"
          />
          <p class="settings-note">头像建议 12～24；0 为不限制。</p>
        </div>
      </section>

      <section class="settings-card">
        <header class="settings-card__head">
          <h4>色板</h4>
          <button type="button" class="settings-link" @click="goPaletteEditor">自定义编辑器</button>
        </header>
        <div class="settings-field">
          <span class="settings-field__name">规格</span>
          <div class="craft-tags">
            <PTag
              v-for="item in presetOptions"
              :key="item.value"
              :text="item.label"
              :plain="draftParams.palettePresetId !== item.value"
              @click="setPalettePreset(item.value)"
            />
          </div>
        </div>
        <div class="settings-field settings-field--last">
          <span class="settings-field__name">品牌色号</span>
          <div class="craft-tags">
            <PTag
              v-for="item in BRAND_OPTIONS"
              :key="item.value"
              :text="item.label"
              :plain="draftBrand !== item.value"
              @click="setDraftBrand(item.value)"
            />
          </div>
        </div>
      </section>

      <section class="settings-card">
        <header class="settings-card__head">
          <h4>图片调节</h4>
          <button type="button" class="settings-link" @click="resetImageAdjust">重置</button>
        </header>
        <div class="settings-field">
          <div class="settings-field__label">
            <span>亮度</span>
            <strong>{{ draftParams.imageAdjust.brightness }}</strong>
          </div>
          <input
            type="range"
            class="craft-range"
            :value="draftParams.imageAdjust.brightness"
            :min="-100"
            :max="100"
            @input="onAdjustInput('brightness', $event)"
          />
        </div>
        <div class="settings-field">
          <div class="settings-field__label">
            <span>对比度</span>
            <strong>{{ draftParams.imageAdjust.contrast }}</strong>
          </div>
          <input
            type="range"
            class="craft-range"
            :value="draftParams.imageAdjust.contrast"
            :min="-100"
            :max="100"
            @input="onAdjustInput('contrast', $event)"
          />
        </div>
        <div class="settings-field">
          <div class="settings-field__label">
            <span>饱和度</span>
            <strong>{{ draftParams.imageAdjust.saturation }}</strong>
          </div>
          <input
            type="range"
            class="craft-range"
            :value="draftParams.imageAdjust.saturation"
            :min="-100"
            :max="100"
            @input="onAdjustInput('saturation', $event)"
          />
        </div>
        <div class="settings-switch-list">
          <PCell title="降噪">
            <template #value>
              <PSwitch
                :model-value="draftParams.photoOptimize.denoise"
                @update:model-value="onPhotoOptimizeChange('denoise', $event)"
              />
            </template>
          </PCell>
          <PCell title="锐化">
            <template #value>
              <PSwitch
                :model-value="draftParams.photoOptimize.sharpen"
                @update:model-value="onPhotoOptimizeChange('sharpen', $event)"
              />
            </template>
          </PCell>
          <PCell title="去除孤立杂点">
            <template #value>
              <PSwitch
                :model-value="!!draftParams.despeckle"
                @update:model-value="setDespeckle($event)"
              />
            </template>
          </PCell>
        </div>
        <p class="settings-note">适合照片；卡通图建议关掉。去除杂点只在「真实」模式下生效。</p>
      </section>

      <section class="settings-card settings-card--muted">
        <header class="settings-card__head">
          <h4>参数预设</h4>
          <div class="settings-card__actions">
            <PButton size="mini" plain text="分享" @click="exportCurrentPresetShare" />
            <PButton size="mini" type="primary" text="保存当前" @click="saveCurrentPreset" />
          </div>
        </header>
        <div v-if="savedPresets.length" class="preset-list">
          <div
            v-for="preset in savedPresets"
            :key="preset.id"
            class="preset-chip"
            @click="applyPreset(preset)"
          >
            <span class="preset-chip__name">{{ preset.name }}</span>
            <span class="preset-chip__meta">{{ preset.params.gridWidth }}格 · {{ modeLabel(preset.params.mode) }}</span>
            <button
              type="button"
              class="preset-chip__icon"
              title="复制分享码"
              @click.stop="exportPresetShare(preset)"
            >
              ⎘
            </button>
            <button
              type="button"
              class="preset-chip__icon preset-chip__icon--danger"
              title="删除"
              @click.stop="deletePreset(preset.id)"
            >
              ×
            </button>
          </div>
        </div>
        <p v-else class="settings-note">还没有预设。调好后点「保存当前」即可复用。</p>
        <div class="import-row">
          <textarea
            v-model="importCode"
            class="craft-input import-code"
            rows="2"
            placeholder="粘贴分享码导入预设"
          />
          <PButton size="mini" plain text="导入" @click="importPresetFromCode" />
        </div>
      </section>
    </div>

    <template #footer>
      <div class="settings-footer">
        <PButton plain text="取消" @click="emit('close')" />
        <PButton type="primary" text="应用参数" @click="confirmDraft" />
      </div>
    </template>
  </PDrawer>
</template>

<style scoped lang="scss">
.settings-footer {
  display: grid;
  grid-template-columns: 1fr 1.4fr;
  gap: 8px;
  width: 100%;
}

.settings-sheet {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.settings-card {
  padding: 14px;
  border: 1px solid $pindou-border-light;
  border-radius: $pindou-radius-md;
  background: $pindou-bg-subtle;

  &--muted {
    background: rgba($pindou-bg-muted, 0.35);
  }
}

.settings-card__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;

  h4 {
    margin: 0;
    font-family: $pindou-font-display;
    font-size: $pindou-font-md;
    font-weight: 800;
    letter-spacing: -0.02em;
  }

  p {
    margin: 0;
    font-size: $pindou-font-xs;
    color: $pindou-text-muted;
  }
}

.settings-card__actions {
  display: flex;
  gap: 6px;
  flex-shrink: 0;
}

.settings-link {
  border: none;
  background: none;
  padding: 0;
  color: $pindou-primary;
  font-size: $pindou-font-xs;
  font-weight: 700;
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }
}

.settings-field {
  margin-bottom: 14px;

  &--last {
    margin-bottom: 0;
  }

  :deep(.craft-range) {
    width: 100%;
  }
}

.settings-field__name,
.settings-field__label span {
  display: block;
  font-size: $pindou-font-sm;
  font-weight: 600;
  color: $pindou-text-secondary;
  margin-bottom: 8px;
}

.settings-field__label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;

  span {
    margin-bottom: 0;
  }

  strong {
    font-family: $pindou-font-display;
    font-size: $pindou-font-sm;
    font-weight: 800;
    color: $pindou-primary;
    font-variant-numeric: tabular-nums;
  }
}

.settings-seg {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 4px;
  border-radius: $pindou-radius-pill;
  background: rgba($pindou-bg-muted, 0.7);
  border: 1px solid $pindou-border-light;
}

.settings-seg__btn {
  border: none;
  border-radius: $pindou-radius-pill;
  background: transparent;
  min-height: 36px;
  padding: 8px 10px;
  font-size: $pindou-font-sm;
  font-weight: 700;
  color: $pindou-text-muted;
  cursor: pointer;

  &.is-on {
    background: $pindou-bg-card;
    color: $pindou-primary;
    box-shadow: $pindou-shadow-sm;
  }

  &:hover:not(.is-on) {
    color: $pindou-text;
  }
}

.settings-note {
  margin: 8px 0 0;
  font-size: $pindou-font-xs;
  color: $pindou-text-hint;
  line-height: 1.45;
}

.settings-switch-list {
  margin-top: 4px;
  padding: 0 2px;

  :deep(.p-cell) {
    padding: 10px 0;
  }

  :deep(.p-cell__title) {
    font-size: $pindou-font-sm;
    font-weight: 600;
    color: $pindou-text-secondary;
  }
}

.preset-list {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 4px;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
}

.preset-chip {
  flex: 0 0 auto;
  display: grid;
  grid-template-columns: 1fr auto auto;
  grid-template-rows: auto auto;
  column-gap: 2px;
  min-width: 132px;
  padding: 10px 10px 10px 12px;
  border-radius: $pindou-radius-sm;
  background: $pindou-bg-card;
  border: 1px solid rgba($pindou-primary, 0.16);
  cursor: pointer;

  &:hover {
    border-color: rgba($pindou-primary, 0.35);
  }

  &__name {
    grid-column: 1;
    font-size: $pindou-font-sm;
    font-weight: 700;
  }

  &__meta {
    grid-column: 1;
    font-size: $pindou-font-xs;
    color: $pindou-text-muted;
  }

  &__icon {
    grid-row: 1 / span 2;
    align-self: center;
    width: 24px;
    height: 24px;
    border: none;
    border-radius: 50%;
    background: transparent;
    color: $pindou-text-muted;
    cursor: pointer;

    &:hover {
      background: rgba($pindou-text, 0.06);
      color: $pindou-primary;
    }

    &--danger:hover {
      color: $pindou-accent;
    }
  }
}

.import-row {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  margin-top: 12px;
}

.import-code {
  flex: 1;
  min-height: 64px;
  margin: 0;
  font-size: $pindou-font-xs;
  resize: vertical;
}
</style>
