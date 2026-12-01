<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import PButton from '@/components/ui/PButton.vue'
import PDrawer from '@/components/ui/PDrawer.vue'
import PLineProgress from '@/components/ui/PLineProgress.vue'
import { showToast } from '@/utils/platform-ui'
import {
  AI_ARK_MODEL_OPTIONS,
  AI_MOCK_ENABLED,
  AI_PREPROCESS_ENABLED,
  AI_STYLE_OPTIONS,
  DEFAULT_AI_ARK_MODEL,
  isAiTimeoutError,
  resolveAiArkModel,
  runAiPreprocess,
} from '@/utils/aiPreprocess'
import type { AiArkModelId, AiPreprocessProgress, AiPreprocessStyle } from '@/utils/aiPreprocess'
import {
  clearJimengApiKey,
  getJimengApiKey,
  getJimengModel,
  JIMENG_ARK_API_KEY_URL,
  JIMENG_IAM_KEY_URL,
  JIMENG_VISUAL_DOC_URL,
  setJimengApiKey,
  setJimengModel,
} from '@/utils/aiKeyStorage'

const props = defineProps<{
  show: boolean
  imagePath: string
}>()

const emit = defineEmits<{
  close: []
  done: [path: string]
}>()

const style = ref<AiPreprocessStyle>('enhance')
const modelId = ref<AiArkModelId>(DEFAULT_AI_ARK_MODEL)
const loading = ref(false)
const apiKeyDraft = ref('')
const showKey = ref(false)
const progress = ref<AiPreprocessProgress | null>(null)
const lastError = ref('')

watch(
  () => props.show,
  (visible) => {
    if (visible) {
      apiKeyDraft.value = getJimengApiKey()
      modelId.value = resolveAiArkModel(getJimengModel())
      progress.value = null
      lastError.value = ''
    }
  },
  { immediate: true },
)

const selectedModel = computed(
  () => AI_ARK_MODEL_OPTIONS.find((item) => item.id === modelId.value) ?? AI_ARK_MODEL_OPTIONS[0],
)

const hintText = computed(() => {
  if (AI_MOCK_ENABLED) {
    return '本地 Mock 已开启：将用 Canvas 滤镜模拟 AI 效果，无需 API Key'
  }
  if (!AI_PREPROCESS_ENABLED) {
    return '请配置 VITE_AI_PREPROCESS_URL，或使用生产环境的 Cloudflare Pages Functions'
  }
  if (!apiKeyDraft.value.trim()) {
    return '推荐：粘贴方舟 Ark API Key，并在下方选择 Seedream 图像模型。语言模型免费 tokens 不能用于拼豆预处理。'
  }
  return `将使用 ${selectedModel.value.label} 处理图片。请先在方舟「视觉模型」开通该模型；免费额度看图像模型张数，不是对话 tokens。`
})

function hasJimengApiKeyFromStorage() {
  return getJimengApiKey().length > 0
}

const canRun = computed(() => {
  if (!props.imagePath) return false
  if (loading.value) return false
  if (AI_MOCK_ENABLED) return true
  if (!AI_PREPROCESS_ENABLED) return false
  return Boolean(apiKeyDraft.value.trim()) || hasJimengApiKeyFromStorage()
})

const runButtonText = computed(() => {
  if (loading.value) return '处理中…'
  if (lastError.value) return '重试'
  if (AI_MOCK_ENABLED) return '开始处理（Mock）'
  if (!AI_PREPROCESS_ENABLED) return '服务未配置'
  if (!apiKeyDraft.value.trim() && !hasJimengApiKeyFromStorage()) return '请先填写凭证'
  return '开始处理'
})

const progressPercent = computed(() => progress.value?.percent ?? 0)
const progressMessage = computed(() => progress.value?.message ?? '')

function saveKey() {
  const key = apiKeyDraft.value.trim()
  if (!key) {
    showToast({ title: '请输入 API Key', icon: 'none' })
    return
  }
  setJimengApiKey(key)
  setJimengModel(modelId.value)
  showToast({ title: '已保存到本机', icon: 'success' })
}

function onClearKey() {
  apiKeyDraft.value = ''
  clearJimengApiKey()
  showToast({ title: '已清除 API Key', icon: 'none' })
}

function selectModel(id: AiArkModelId) {
  modelId.value = id
  setJimengModel(id)
}

function onProgress(update: AiPreprocessProgress) {
  progress.value = update
}

async function run(forceAggressive = false) {
  if (!props.imagePath || (!canRun.value && !lastError.value)) return

  if (!AI_MOCK_ENABLED && apiKeyDraft.value.trim()) {
    setJimengApiKey(apiKeyDraft.value)
  }

  loading.value = true
  lastError.value = ''
  progress.value = null

  try {
    setJimengModel(modelId.value)
    const result = await runAiPreprocess(
      props.imagePath,
      {
        style: style.value,
        model: modelId.value,
        onProgress,
        autoRetryOnTimeout: !forceAggressive,
        compress: forceAggressive
          ? { maxEdge: 512, quality: 0.72, maxBytes: 2 * 1024 * 1024 }
          : undefined,
      },
      apiKeyDraft.value.trim(),
    )
    emit('done', result)
    emit('close')
  } catch (error) {
    const message = (error as Error).message || '处理失败'
    lastError.value = message
    if (isAiTimeoutError(message)) {
      showToast({
        title: '处理超时，可点「缩小重试」或换更小图片',
        icon: 'none',
      })
    } else {
      showToast({ title: message, icon: 'none' })
    }
  } finally {
    loading.value = false
  }
}

function retryAggressive() {
  run(true)
}

onUnmounted(() => {
  progress.value = null
})
</script>

<template>
  <PDrawer :model-value="show" @update:model-value="(v) => !v && emit('close')">
    <div class="craft-drawer">
      <span class="craft-drawer__title">AI 预处理</span>
      <p class="craft-hint">{{ hintText }}</p>

      <div v-if="!AI_MOCK_ENABLED && AI_PREPROCESS_ENABLED" class="key-section">
        <label class="craft-label" for="jimeng-api-key">火山引擎凭证</label>
        <div class="key-row">
          <textarea
            id="jimeng-api-key"
            v-model="apiKeyDraft"
            class="craft-textarea key-input"
            :class="{ 'key-input--masked': !showKey }"
            placeholder="推荐：方舟 Ark API Key 单行；兼容：AccessKey.txt 全文"
            autocomplete="off"
            rows="3"
          />
          <button type="button" class="key-toggle" @click="showKey = !showKey">
            {{ showKey ? '隐藏' : '显示' }}
          </button>
        </div>
        <div class="key-actions">
          <PButton plain size="sm" text="保存到本机" @click="saveKey" />
          <PButton plain size="sm" text="清除" @click="onClearKey" />
        </div>
        <div class="key-links">
          <a class="key-link" :href="JIMENG_ARK_API_KEY_URL" target="_blank" rel="noopener noreferrer">
            方舟 Ark API Key（推荐）→
          </a>
          <a
            class="key-link key-link--secondary"
            :href="JIMENG_VISUAL_DOC_URL"
            target="_blank"
            rel="noopener noreferrer"
          >
            图像生成大模型文档（兼容）→
          </a>
          <a class="key-link key-link--secondary" :href="JIMENG_IAM_KEY_URL" target="_blank" rel="noopener noreferrer">
            IAM AccessKey →
          </a>
        </div>
        <p class="privacy-note">
          你截图里的「每模型 50 万 tokens」是语言模型额度，不能直接用于拼豆图生图。请到方舟控制台切到「视觉模型 /
          图片生成」，开通 Seedream，并查看是否有按张免费额度。
        </p>
      </div>

      <div v-if="!AI_MOCK_ENABLED && AI_PREPROCESS_ENABLED" class="model-section">
        <span class="craft-label">Seedream 模型</span>
        <div class="model-grid">
          <button
            v-for="item in AI_ARK_MODEL_OPTIONS"
            :key="item.id"
            type="button"
            class="model-card"
            :class="{ active: modelId === item.id }"
            @click="selectModel(item.id)"
          >
            <span class="model-card__top">
              <span class="model-card__label">{{ item.label }}</span>
              <span v-if="item.note" class="model-card__note">{{ item.note }}</span>
            </span>
            <span class="model-card__desc">{{ item.desc }}</span>
          </button>
        </div>
      </div>

      <div class="styles">
        <div
          v-for="item in AI_STYLE_OPTIONS"
          :key="item.value"
          class="style-card"
          :class="{ active: style === item.value }"
          @click="style = item.value"
        >
          <span class="style-label">{{ item.label }}</span>
          <span class="style-desc">{{ item.desc }}</span>
          <span v-if="item.value === 'matting'" class="style-note">
            适合人物/主体图；复杂背景效果因原图而异
          </span>
        </div>
      </div>

      <div v-if="loading && progress" class="progress-block">
        <PLineProgress :percentage="progressPercent" :height="10" />
        <p class="progress-msg">{{ progressMessage }}</p>
      </div>

      <div v-if="lastError && !loading" class="error-block">
        <p class="error-text">{{ lastError }}</p>
        <PButton
          v-if="isAiTimeoutError(lastError)"
          plain
          size="sm"
          text="缩小图片重试"
          @click="retryAggressive"
        />
      </div>

      <PButton
        type="primary"
        block
        :text="runButtonText"
        :loading="loading"
        :disabled="!canRun && !lastError"
        @click="run()"
      />
    </div>
  </PDrawer>
</template>

<style scoped lang="scss">
.key-section {
  margin-bottom: 16px;
}

.key-row {
  display: flex;
  gap: 8px;
  align-items: flex-start;
}

.key-input--masked {
  -webkit-text-security: disc;
}

.key-toggle {
  flex-shrink: 0;
  border: 1px solid $pindou-border;
  border-radius: $pindou-radius-sm;
  background: $pindou-bg-subtle;
  padding: 8px 10px;
  font-size: $pindou-font-xs;
  font-weight: 600;
  color: $pindou-text-secondary;
  cursor: pointer;

  &:hover {
    border-color: rgba($pindou-primary, 0.3);
    color: $pindou-primary;
  }
}

.key-actions {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}

.key-links {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 10px;
}

.key-link {
  font-size: $pindou-font-xs;
  color: $pindou-primary;
  text-decoration: none;

  &--secondary {
    color: $pindou-text-muted;
  }

  &:hover {
    text-decoration: underline;
  }
}

.privacy-note {
  margin: 10px 0 0;
  font-size: $pindou-font-xs;
  color: $pindou-text-hint;
  line-height: 1.45;
}

.model-section {
  margin-bottom: 16px;
}

.model-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 8px;
}

.model-card {
  text-align: left;
  padding: 10px 12px;
  border: 1px solid $pindou-border-light;
  border-radius: $pindou-radius-sm;
  background: $pindou-bg-subtle;
  cursor: pointer;
  transition: border-color $pindou-duration-fast, background $pindou-duration-fast,
    box-shadow $pindou-duration-fast;

  &:hover {
    border-color: rgba($pindou-primary, 0.25);
  }

  &.active {
    border-color: rgba($pindou-primary, 0.45);
    background: rgba($pindou-primary-light, 0.6);
    box-shadow: $pindou-shadow-sm;
  }
}

.model-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 4px;
}

.model-card__label {
  font-size: $pindou-font-sm;
  font-weight: 700;
  color: $pindou-text;
}

.model-card__note {
  flex-shrink: 0;
  font-size: 10px;
  font-weight: 700;
  color: $pindou-primary;
}

.model-card__desc {
  display: block;
  font-size: $pindou-font-xs;
  color: $pindou-text-muted;
  line-height: 1.4;
}

.styles {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 16px;
}

.style-card {
  padding: 12px 14px;
  border: 1px solid $pindou-border-light;
  border-radius: $pindou-radius-sm;
  background: $pindou-bg-subtle;
  cursor: pointer;
  transition: border-color $pindou-duration-fast, background $pindou-duration-fast,
    box-shadow $pindou-duration-fast;

  &:hover {
    border-color: rgba($pindou-primary, 0.25);
  }

  &.active {
    border-color: rgba($pindou-primary, 0.45);
    background: rgba($pindou-primary-light, 0.6);
    box-shadow: $pindou-shadow-sm;
  }
}

.style-label {
  display: block;
  font-weight: 700;
  font-size: $pindou-font-sm;
  color: $pindou-text;
}

.style-desc {
  display: block;
  margin-top: 2px;
  font-size: $pindou-font-xs;
  color: $pindou-text-muted;
}

.style-note {
  display: block;
  margin-top: 6px;
  font-size: $pindou-font-xs;
  color: $pindou-accent;
}

.progress-block {
  margin-bottom: 14px;
}

.progress-msg {
  margin: 8px 0 0;
  font-size: $pindou-font-xs;
  color: $pindou-text-muted;
}

.error-block {
  margin-bottom: 12px;
  padding: 10px 12px;
  border-radius: $pindou-radius-sm;
  background: rgba($pindou-warning, 0.08);
  border: 1px solid rgba($pindou-warning, 0.2);
}

.error-text {
  margin: 0 0 8px;
  font-size: $pindou-font-xs;
  color: $pindou-warning;
  line-height: 1.45;
}
</style>
