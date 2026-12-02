<script setup lang="ts">
import { useRouter } from 'vue-router'
import PButton from '@/components/ui/PButton.vue'
import { showActionSheet, showToast, showModal, getSystemInfoSync, setClipboardData } from '@/utils/platform-ui'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { usePageSeo } from '@/utils/seo'
import AiPreprocessSheet from '@/components/AiPreprocessSheet.vue'
import ImportModeSheet from '@/components/ImportModeSheet.vue'
import BeadCanvas from '@/components/BeadCanvas.vue'
import ColorPanel from '@/components/ColorPanel.vue'
import ColorRemapSheet from '@/components/ColorRemapSheet.vue'
import CompareSheet from '@/components/CompareSheet.vue'
import ExportSheet from '@/components/ExportSheet.vue'
import ImageCropperModal from '@/components/ImageCropperModal.vue'
import ProjectSaveSheet from '@/components/ProjectSaveSheet.vue'
import SettingsDrawer from '@/components/SettingsDrawer.vue'
import XhsImportSheet from '@/components/XhsImportSheet.vue'
import WorkspaceParamStrip from '@/components/WorkspaceParamStrip.vue'
import WorkspaceUploadZone from '@/components/WorkspaceUploadZone.vue'
import TemplatePickerSheet from '@/components/TemplatePickerSheet.vue'
import { useFocusStore } from '@/stores/focus'
import { usePaletteStore } from '@/stores/palette'
import { useProjectStore } from '@/stores/project'
import { DEFAULT_EXPORT_SETTINGS, type ExportSettings } from '@/types/app'
import { findClosestPaletteEntry, hexToRgb, trimGrid, type ColorStat } from '@wangdandan810012/bead-core'
import { encodeProjectShare } from '@/utils/projectShare'
import { debounce } from '@/utils/debounce'
import {
  applySuggestedParamsForImage,
  applySuggestedParamsForPrepImage,
  applySuggestedParamsForFlatTile,
  hydrateProjectSourceFromPath,
  loadImageToProject,
  pickImage,
  processCurrentProject,
  replaceColorInGrid,
} from '@/utils/pipeline'
import type { PrepImageMeta } from '@pindou/app-shared/utils/suggestParams'
import { getPlatform, suggestImportMode, resolveImportMode, planMinorColorMerges, applyColorRemaps, type ImportMode, type ImportModeGroup, type ImportModeSuggestion } from '@pindou/app-shared'
import {
  buildColorStats,
  downloadBlobH5,
  downloadDataUrlH5,
  downloadTextH5,
  exportPatternPdf,
  exportStatsCsv,
  renderPatternCanvas,
  renderStatsCanvas,
} from '@/utils/export'
import { ProjectStorage, createProjectId } from '@/utils/projectStorage'
import { SourceImageStore } from '@/utils/sourceImageStore'
import { loadImageFromFile, pickImageFileFromClipboard } from '@/utils/pickImage'
import { createSourcePreview, gridMeta, renderGridThumbnail } from '@/utils/thumbnail'
import { createBeadPrepImage } from '@/utils/beadPrepImage'
import { createPixelArtImage } from '@/utils/pixelArtImage'
import {
  defaultPreviewContainerWidth,
  observeElementWidth,
} from '@/utils/fitCellSize'
import { assetUrl } from '@/utils/assetUrl'

usePageSeo('workspace')

const router = useRouter()
const project = useProjectStore()
const paletteStore = usePaletteStore()
const focus = useFocusStore()
const exportCanvasId = 'pindou-export-canvas'
const previewWrapId = 'workspace-preview-wrap'
const previewMeasureId = 'workspace-preview-measure'
const previewWidth = ref(defaultPreviewContainerWidth())
const beadCanvasRef = ref<InstanceType<typeof BeadCanvas> | null>(null)
let stopPreviewObserve: (() => void) | null = null


const h5PreviewPan = {
  active: false,
  moved: false,
  startX: 0,
  startY: 0,
  scrollLeft: 0,
  scrollTop: 0,
}

const PREVIEW_ZOOM_MIN = 0.5
const PREVIEW_ZOOM_MAX = 3
const previewZoom = ref(1)

const pinchZoom = {
  active: false,
  startDistance: 0,
  startZoom: 1,
  anchorX: 0,
  anchorY: 0,
}

function clampPreviewZoom(value: number) {
  return Math.min(PREVIEW_ZOOM_MAX, Math.max(PREVIEW_ZOOM_MIN, value))
}

function touchDistance(touches: TouchList) {
  if (touches.length < 2) return 0
  const dx = touches[1].clientX - touches[0].clientX
  const dy = touches[1].clientY - touches[0].clientY
  return Math.hypot(dx, dy)
}

function touchCenter(touches: TouchList) {
  if (touches.length < 2) return { x: 0, y: 0 }
  return {
    x: (touches[0].clientX + touches[1].clientX) / 2,
    y: (touches[0].clientY + touches[1].clientY) / 2,
  }
}

function setPreviewZoomAt(nextZoom: number, anchorX?: number, anchorY?: number) {
  const g = project.grid
  const el = getH5PreviewScrollEl()
  if (!g?.length) return

  const cols = g[0]?.length ?? 1
  const rows = g.length
  const base = basePreviewCellSize.value
  const prevZoom = previewZoom.value
  const zoom = clampPreviewZoom(nextZoom)
  if (Math.abs(zoom - prevZoom) < 0.001) return

  const prevW = cols * base * prevZoom
  const prevH = rows * base * prevZoom

  previewZoom.value = zoom

  if (!el || anchorX === undefined || anchorY === undefined || prevW <= 0 || prevH <= 0) return

  const rect = el.getBoundingClientRect()
  const ratioX = (el.scrollLeft + anchorX - rect.left) / prevW
  const ratioY = (el.scrollTop + anchorY - rect.top) / prevH

  nextTick(() => {
    const newW = cols * base * zoom
    const newH = rows * base * zoom
    el.scrollLeft = Math.max(0, ratioX * newW - (anchorX - rect.left))
    el.scrollTop = Math.max(0, ratioY * newH - (anchorY - rect.top))
  })
}

function zoomPreviewBy(factor: number, anchorX?: number, anchorY?: number) {
  setPreviewZoomAt(previewZoom.value * factor, anchorX, anchorY)
}

function zoomPreviewIn() {
  zoomPreviewBy(1.2)
}

function zoomPreviewOut() {
  zoomPreviewBy(1 / 1.2)
}

function resetPreviewZoom() {
  setPreviewZoomAt(1)
  nextTick(() => {
    const el = getH5PreviewScrollEl()
    if (el) {
      el.scrollLeft = 0
      el.scrollTop = 0
    }
  })
}

function getH5PreviewScrollEl(event?: Event): HTMLElement | null {
  const fromEvent = event?.currentTarget as HTMLElement | undefined
  if (fromEvent) return fromEvent
  return (
    document.getElementById(previewWrapId) ??
    (document.querySelector(`#${previewWrapId}`) as HTMLElement | null)
  )
}

function syncPreviewViewportWidth() {
  const el = getH5PreviewScrollEl()
  if (el?.clientWidth && el.clientWidth > 0) {
    previewWidth.value = el.clientWidth
  }
}

function onH5PreviewTouchStart(event: TouchEvent) {
  if (event.touches.length === 2) {
    h5PreviewPan.active = false
    h5PreviewPan.moved = true
    pinchZoom.active = true
    pinchZoom.startDistance = touchDistance(event.touches)
    pinchZoom.startZoom = previewZoom.value
    const center = touchCenter(event.touches)
    pinchZoom.anchorX = center.x
    pinchZoom.anchorY = center.y
    return
  }

  pinchZoom.active = false
  const el = getH5PreviewScrollEl(event)
  const touch = event.touches[0]
  if (!el || !touch) return
  h5PreviewPan.active = true
  h5PreviewPan.moved = false
  h5PreviewPan.startX = touch.clientX
  h5PreviewPan.startY = touch.clientY
  h5PreviewPan.scrollLeft = el.scrollLeft
  h5PreviewPan.scrollTop = el.scrollTop
}

function onH5PreviewTouchMove(event: TouchEvent) {
  if (pinchZoom.active && event.touches.length === 2) {
    const dist = touchDistance(event.touches)
    if (pinchZoom.startDistance > 0) {
      const center = touchCenter(event.touches)
      setPreviewZoomAt(
        pinchZoom.startZoom * (dist / pinchZoom.startDistance),
        center.x,
        center.y,
      )
    }
    return
  }

  if (!h5PreviewPan.active) return
  const el = getH5PreviewScrollEl(event)
  const touch = event.touches[0]
  if (!el || !touch) return
  const dx = touch.clientX - h5PreviewPan.startX
  const dy = touch.clientY - h5PreviewPan.startY
  if (!h5PreviewPan.moved && Math.hypot(dx, dy) < 4) return
  h5PreviewPan.moved = true
  el.scrollLeft = h5PreviewPan.scrollLeft - dx
  el.scrollTop = h5PreviewPan.scrollTop - dy
}

function onH5PreviewTouchEnd(event: TouchEvent) {
  if (event.touches.length < 2) {
    pinchZoom.active = false
  }
  if (pinchZoom.active) return

  if (!h5PreviewPan.moved) {
    const touch = event.changedTouches[0]
    if (touch) beadCanvasRef.value?.resolveTapAt(touch.clientX, touch.clientY)
  }
  h5PreviewPan.active = false
  h5PreviewPan.moved = false
}

function onH5PreviewMouseDown(event: MouseEvent) {
  if (event.button !== 0) return
  const el = getH5PreviewScrollEl(event)
  if (!el) return
  h5PreviewPan.active = true
  h5PreviewPan.moved = false
  h5PreviewPan.startX = event.clientX
  h5PreviewPan.startY = event.clientY
  h5PreviewPan.scrollLeft = el.scrollLeft
  h5PreviewPan.scrollTop = el.scrollTop
  document.addEventListener('mousemove', onH5PreviewMouseMove)
  document.addEventListener('mouseup', onH5PreviewMouseUp, { once: true })
}

function onH5PreviewMouseMove(event: MouseEvent) {
  if (!h5PreviewPan.active) return
  const el = getH5PreviewScrollEl()
  if (!el) return
  const dx = event.clientX - h5PreviewPan.startX
  const dy = event.clientY - h5PreviewPan.startY
  if (!h5PreviewPan.moved && Math.hypot(dx, dy) < 4) return
  h5PreviewPan.moved = true
  el.scrollLeft = h5PreviewPan.scrollLeft - dx
  el.scrollTop = h5PreviewPan.scrollTop - dy
}

function onH5PreviewMouseUp(event: MouseEvent) {
  document.removeEventListener('mousemove', onH5PreviewMouseMove)
  if (h5PreviewPan.active && !h5PreviewPan.moved) {
    beadCanvasRef.value?.resolveTapAt(event.clientX, event.clientY)
  }
  h5PreviewPan.active = false
  h5PreviewPan.moved = false
}

function onH5PreviewWheel(event: WheelEvent) {
  const el = getH5PreviewScrollEl()
  if (!el) return

  if (event.ctrlKey || event.metaKey) {
    event.preventDefault()
    const factor = event.deltaY > 0 ? 0.9 : 1.1
    zoomPreviewBy(factor, event.clientX, event.clientY)
    return
  }

  if (Math.abs(event.deltaX) > 0) {
    el.scrollLeft += event.deltaX
    event.preventDefault()
    return
  }
  if (event.shiftKey && Math.abs(event.deltaY) > 0) {
    el.scrollLeft += event.deltaY
    event.preventDefault()
  }
}

const processing = ref(false)
const processingHint = ref('正在生成图纸…')
const exportVisible = ref(false)
const settingsVisible = ref(false)
const cropperVisible = ref(false)
const importModeVisible = ref(false)
const recommendedImportGroup = ref<ImportModeGroup>('direct')
const recommendedImportReason = ref('')
const importSuggestion = ref<ImportModeSuggestion | null>(null)
const analyzingImport = ref(false)
const saveVisible = ref(false)
const saveLoading = ref(false)
const compareVisible = ref(false)
const aiVisible = ref(false)
const templateVisible = ref(false)
const xhsVisible = ref(false)
const remapVisible = ref(false)
const remapSource = ref<ColorStat | null>(null)
const pendingImagePath = ref('')
/** AI 直出图纸：仅展示原结果，不建格 */
const aiDirectPreview = ref('')
const dragOver = ref(false)
const dragDepth = ref(0)
const forcePickImportMode = ref(false)

const IMPORT_MODE_KEY = 'pindou.import.mode'
const SKIP_CROP_KEY = 'pindou.import.skipCrop'
const EXPORT_SETTINGS_KEY = 'pindou.export.settings'

const hasSource = computed(() => !!project.sourcePixels || !!project.sourcePreview)
const hasGrid = computed(() => project.hasGrid)
const hasAiDirectPreview = computed(() => Boolean(aiDirectPreview.value))

const stats = computed(() => {
  if (!project.grid) return []
  return buildColorStats(project.grid, paletteStore.brand, (id) => paletteStore.getDisplayCode(id))
})

const compareSource = computed(() => project.sourcePreview || project.sourcePath)
const gridInfo = computed(() => (project.grid ? gridMeta(project.grid) : null))
const isUpdateSave = computed(() => !!project.savedProjectId)

function copyProjectShareCode() {
  if (!project.grid) return
  try {
    const code = encodeProjectShare({
      name: project.projectName,
      params: { ...project.params },
      grid: project.grid,
      excludedPaletteIds: [...project.excludedPaletteIds],
      colorRemaps: [...project.colorRemaps],
      completedCells: focus.exportCompleted(),
    })
    setClipboardData({
      data: code,
      success: () => showToast({ title: '已复制分享码', icon: 'success' }),
      fail: () => showToast({ title: '复制失败，请手动复制分享码', icon: 'none' }),
    })
  } catch (error) {
    showToast({
      title: error instanceof Error ? error.message : '生成分享码失败',
      icon: 'none',
    })
  }
}

/** 预览格点：120×120 等大图固定 6px，保证可横纵拖动查看 */
const PREVIEW_MIN_CELL = 6
const LARGE_GRID_THRESHOLD = 60
/** 预览基础格点（未缩放） */
const basePreviewCellSize = computed(() => {
  const g = project.grid
  if (!g?.length || previewWidth.value <= 0) return PREVIEW_MIN_CELL
  const cols = g[0]?.length ?? 1
  const rows = g.length
  if (cols >= LARGE_GRID_THRESHOLD || rows >= LARGE_GRID_THRESHOLD) {
    return PREVIEW_MIN_CELL
  }
  const fitCell = previewWidth.value / cols
  if (cols * PREVIEW_MIN_CELL > previewWidth.value + 0.5) return PREVIEW_MIN_CELL
  return Math.max(PREVIEW_MIN_CELL, Math.floor(fitCell))
})

const previewCellSize = computed(() =>
  Math.max(2, Math.floor(basePreviewCellSize.value * previewZoom.value)),
)

const previewCanvasSize = computed(() => {
  const g = project.grid
  if (!g?.length) return { width: 0, height: 0 }
  const cols = g[0]?.length ?? 1
  const rows = g.length
  const cell = previewCellSize.value
  return {
    width: cols * cell,
    height: rows * cell,
  }
})

const previewViewportStyle = computed(() => {
  const rows = project.grid?.length ?? 0
  const canvasHeight = rows * previewCellSize.value
  const maxHeight = Math.round(getSystemInfoSync().windowHeight * 0.68)
  const height = canvasHeight > 0 ? Math.min(canvasHeight, maxHeight) : 220
  return { height: `${Math.max(180, height)}px` }
})

const previewContentStyle = computed(() => {
  const size = previewCanvasSize.value
  if (size.width <= 0 || size.height <= 0) return {}
  return {
    width: `${size.width}px`,
    height: `${size.height}px`,
  }
})

function startPreviewWidthObserve() {
  stopPreviewObserve?.()
  const el = document.getElementById(previewMeasureId)
  stopPreviewObserve = observeElementWidth(el, (w) => {
    previewWidth.value = w
    nextTick(() => syncPreviewViewportWidth())
  })
  nextTick(() => syncPreviewViewportWidth())
}

const statusText = computed(() => {
  if (!hasGrid.value) return ''
  if (project.dirty) return '未保存'
  if (project.savedProjectId) return '已保存'
  return '未保存'
})

const debouncedReprocess = debounce(() => {
  reprocess()
}, 300)

const debouncedQuickReprocess = debounce(() => {
  reprocess()
}, 180)

onMounted(async () => {
  await paletteStore.loadPalettes()
  paletteStore.setPreset(project.params.palettePresetId)
  if (project.grid && !project.sourcePixels) {
    await hydrateSourceFromStorage(false)
  }
  await nextTick()
  startPreviewWidthObserve()
  window.addEventListener('paste', onWindowPaste)
})

onUnmounted(() => {
  stopPreviewObserve?.()
  window.removeEventListener('paste', onWindowPaste)
})

watch(hasGrid, async (ready) => {
  if (!ready) {
    previewZoom.value = 1
    return
  }
  await nextTick()
  startPreviewWidthObserve()
})

watch(processing, async (busy) => {
  if (!busy && hasGrid.value) {
    await nextTick()
    startPreviewWidthObserve()
  }
})

async function startPickImage() {
  try {
    const path = await pickImage()
    beginCropFlow(path)
  } catch (error) {
    const message = error instanceof Error ? error.message : '选图失败'
    if (/未选择|cancel|AbortError/i.test(message)) return
    showToast({ title: message, icon: 'none' })
  }
}

function beginCropFlow(path: string) {
  clearAiDirectPreview()
  pendingImagePath.value = path
  if (loadSkipCrop()) {
    void proceedAfterImageReady(path)
    return
  }
  cropperVisible.value = true
}

function openImagePath(path: string) {
  beginCropFlow(path)
}

function openImageFile(file: File) {
  try {
    const path = loadImageFromFile(file)
    openImagePath(path)
  } catch (error) {
    showToast({ title: error instanceof Error ? error.message : '无法读取图片', icon: 'none' })
  }
}

function onWindowPaste(event: ClipboardEvent) {
  if (
    cropperVisible.value ||
    importModeVisible.value ||
    aiVisible.value ||
    exportVisible.value ||
    settingsVisible.value ||
    xhsVisible.value
  ) {
    return
  }
  const items = event.clipboardData?.items
  if (!items?.length) return
  const file = pickImageFileFromClipboard(items)
  if (!file) return
  event.preventDefault()
  openImageFile(file)
}

function onDragEnter(event: DragEvent) {
  event.preventDefault()
  dragDepth.value += 1
  dragOver.value = true
}

function onDragOver(event: DragEvent) {
  event.preventDefault()
  dragOver.value = true
}

function onDragLeave(event: DragEvent) {
  event.preventDefault()
  dragDepth.value = Math.max(0, dragDepth.value - 1)
  if (dragDepth.value === 0) dragOver.value = false
}

function onDrop(event: DragEvent) {
  event.preventDefault()
  dragDepth.value = 0
  dragOver.value = false
  const file = event.dataTransfer?.files?.[0]
  if (file && file.type.startsWith('image/')) {
    openImageFile(file)
  } else if (file) {
    showToast({ title: '请选择图片文件（JPG / PNG / WebP）', icon: 'none' })
  }
}

function onTemplatePick(path: string) {
  openImagePath(path)
}

function onPickImage() {
  startPickImage()
}

function onReplaceImage() {
  if (hasGrid.value && project.dirty) {
    showModal({
      title: '更换图片',
      content: '当前项目有未保存修改，换图后将重新生成图纸。',
      success: (res) => {
        if (res.confirm) startPickImage()
      },
    })
    return
  }
  startPickImage()
}

async function onAiPick() {
  try {
    const path = await pickImage()
    pendingImagePath.value = path
    aiVisible.value = true
  } catch (error) {
    const message = error instanceof Error ? error.message : '选图失败'
    if (/未选择|cancel|AbortError/i.test(message)) return
    showToast({ title: message, icon: 'none' })
  }
}

function clearAiDirectPreview() {
  aiDirectPreview.value = ''
}

async function onAiDone(
  payload:
    | string
    | {
        path: string
        displayOnly?: boolean
        flatTile?: boolean
        prepMeta?: PrepImageMeta
        prepPixels?: {
          width: number
          height: number
          pixels: Uint8ClampedArray
          previewDataUrl: string
        }
      },
) {
  const data = typeof payload === 'string' ? { path: payload } : payload
  if (data.displayOnly) {
    processing.value = true
    processingHint.value = '正在展示 AI 图纸…'
    try {
      const loaded = await loadImageToProject(data.path)
      const preview = await createSourcePreview(data.path)
      project.setSource(data.path, loaded.width, loaded.height, loaded.pixels)
      project.setSourcePreview(preview || data.path)
      // 直出：不建格、不改色，工作台直接展示 AI 结果图
      project.$patch({ grid: null })
      aiDirectPreview.value = data.path
      showToast({ title: '已展示 AI 直出图纸', icon: 'success' })
    } catch (error) {
      clearAiDirectPreview()
      // 即便像素加载失败，仍用 dataURL 做纯展示，避免「点了就没了」
      aiDirectPreview.value = data.path
      project.setSourcePreview(data.path)
      showToast({ title: '已展示 AI 图纸（预览）', icon: 'success' })
      console.error(error)
    } finally {
      processing.value = false
      processingHint.value = '正在生成图纸…'
    }
    return
  }
  clearAiDirectPreview()
  if (data.flatTile && data.prepPixels) {
    await finalizeImportedImage(data.path, '已用系统对齐生成图纸', {
      fromFlatTile: true,
      prepMeta: data.prepMeta,
      prepPixels: data.prepPixels,
    })
    return
  }
  beginCropFlow(data.path)
}

/** 把当前 AI 直出图再走系统对齐成可拼图纸 */
async function generateGridFromAiDirect() {
  const path = aiDirectPreview.value
  if (!path) return
  processing.value = true
  processingHint.value = '正在对齐网格…'
  try {
    const { snapAiBlueprint } = await import('@/utils/snapAiBlueprint')
    const snapped = await snapAiBlueprint(path, { gridSize: 32, maxColors: 8 })
    clearAiDirectPreview()
    await finalizeImportedImage(snapped.dataUrl, '已用系统对齐生成图纸', {
      fromFlatTile: true,
      prepMeta: {
        gridWidth: snapped.gridWidth,
        gridHeight: snapped.gridHeight,
        colorCount: snapped.colorCount,
      },
      prepPixels: {
        width: snapped.width,
        height: snapped.height,
        pixels: snapped.pixels,
        previewDataUrl: snapped.dataUrl,
      },
    })
  } catch (error) {
    showToast({ title: '系统成图失败', icon: 'none' })
    console.error(error)
  } finally {
    processing.value = false
    processingHint.value = '正在生成图纸…'
  }
}

async function onXhsSelect(dataUrl: string) {
  beginCropFlow(dataUrl)
}

function onTrimGrid() {
  if (!project.grid) return
  const trimmed = trimGrid(project.grid)
  project.setGrid(trimmed)
  showToast({ title: '已自动裁边', icon: 'success' })
}

function rememberImportMode(group: ImportModeGroup) {
  try {
    localStorage.setItem(IMPORT_MODE_KEY, group)
  } catch {
    /* ignore quota */
  }
}

function loadImportMode(): ImportModeGroup | null {
  try {
    const raw = localStorage.getItem(IMPORT_MODE_KEY)
    if (raw === 'direct' || raw === 'simplify') return raw
  } catch {
    /* ignore */
  }
  return null
}

function rememberSkipCrop(skip: boolean) {
  try {
    localStorage.setItem(SKIP_CROP_KEY, skip ? '1' : '0')
  } catch {
    /* ignore quota */
  }
}

function loadSkipCrop(): boolean {
  try {
    return localStorage.getItem(SKIP_CROP_KEY) === '1'
  } catch {
    return false
  }
}

function loadExportSettings(): ExportSettings | null {
  try {
    const raw = localStorage.getItem(EXPORT_SETTINGS_KEY)
    if (!raw) return null
    return { ...DEFAULT_EXPORT_SETTINGS, ...JSON.parse(raw) }
  } catch {
    return null
  }
}

function rememberExportSettings(settings: ExportSettings) {
  try {
    localStorage.setItem(EXPORT_SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    /* ignore quota */
  }
}

function onMoreAi() {
  void onAiPick()
}

function onMoreTemplate() {
  templateVisible.value = true
}

function onMoreXhs() {
  xhsVisible.value = true
}

function onMoreTrim() {
  onTrimGrid()
}

function onMoreCompare() {
  compareVisible.value = true
}

function onMorePreview3d() {
  goPreview3d()
}

function onMoreImportMode() {
  forcePickImportMode.value = true
  importModeVisible.value = true
}

function onImportModeClose() {
  importModeVisible.value = false
  forcePickImportMode.value = false
}

function onMoreExportOptions() {
  exportVisible.value = true
}

function onMoreRestoreCrop() {
  rememberSkipCrop(false)
  showToast({ title: '下次导入将打开裁剪', icon: 'success' })
}

function openMoreActions() {
  const restoreCrop = loadSkipCrop()
  const itemList = [
    'AI 预处理',
    '素材库',
    '小红书',
    '裁边',
    '对比原图',
    '3D 预览',
    '导入方式',
    '导出选项',
    ...(restoreCrop ? (['恢复导入裁剪'] as const) : []),
  ]
  showActionSheet({
    itemList: [...itemList],
    success: ({ tapIndex }) => {
      switch (tapIndex) {
        case 0:
          void onMoreAi()
          break
        case 1:
          onMoreTemplate()
          break
        case 2:
          onMoreXhs()
          break
        case 3:
          onMoreTrim()
          break
        case 4:
          onMoreCompare()
          break
        case 5:
          onMorePreview3d()
          break
        case 6:
          onMoreImportMode()
          break
        case 7:
          onMoreExportOptions()
          break
        case 8:
          if (restoreCrop) onMoreRestoreCrop()
          break
        default:
          break
      }
    },
  })
}

function onDockExport() {
  if (!hasGrid.value) return
  const last = loadExportSettings()
  if (last) {
    void handleExport(last)
    return
  }
  exportVisible.value = true
}

function onCropSkip() {
  const path = pendingImagePath.value
  if (!path) {
    cropperVisible.value = false
    return
  }
  rememberSkipCrop(true)
  cropperVisible.value = false
  void proceedAfterImageReady(path)
}

async function onCropConfirm(path: string) {
  rememberSkipCrop(false)
  cropperVisible.value = false
  await proceedAfterImageReady(path)
}

async function proceedAfterImageReady(path: string) {
  const originalPath = pendingImagePath.value
  pendingImagePath.value = path
  analyzingImport.value = true
  recommendedImportReason.value = ''
  try {
    const analyzePath = originalPath || path
    const loaded = await getPlatform().imageLoader.loadFromPath(analyzePath)
    const suggestion = suggestImportMode(loaded.width, loaded.height, loaded.pixels)
    importSuggestion.value = suggestion
    recommendedImportGroup.value = suggestion.group
    recommendedImportReason.value = suggestion.reason
  } catch {
    importSuggestion.value = null
    recommendedImportGroup.value = 'direct'
    recommendedImportReason.value = '无法识别图片类型。拼豆原图或追求还原度请直接生成，其他图请先简化。'
  } finally {
    analyzingImport.value = false
  }

  const remembered = loadImportMode()
  if (!forcePickImportMode.value && remembered) {
    forcePickImportMode.value = false
    await applyImportModeGroup(remembered, path)
    return
  }

  forcePickImportMode.value = false
  importModeVisible.value = true
}

async function finalizeImportedImage(
  path: string,
  successTitle = '生成成功',
  options?: {
    fromPrepImage?: boolean
    fromFlatTile?: boolean
    prepMeta?: PrepImageMeta
    prepPixels?: { width: number; height: number; pixels: Uint8ClampedArray; previewDataUrl: string }
  },
) {
  processing.value = true
  try {
    let width: number
    let height: number
    let pixels: Uint8ClampedArray

    if (options?.prepPixels) {
      width = options.prepPixels.width
      height = options.prepPixels.height
      pixels = options.prepPixels.pixels
      project.setSource(path, width, height, pixels)
      project.setSourcePreview(options.prepPixels.previewDataUrl)
    } else {
      const loaded = await loadImageToProject(path)
      width = loaded.width
      height = loaded.height
      pixels = loaded.pixels
      const preview = await createSourcePreview(path)
      project.setSourcePreview(preview)
    }

    if (options?.fromFlatTile) {
      applySuggestedParamsForFlatTile(width, height)
    } else if (options?.fromPrepImage) {
      applySuggestedParamsForPrepImage(width, height, pixels, options.prepMeta)
    } else {
      applySuggestedParamsForImage(width, height, pixels)
    }
    paletteStore.setPreset(project.params.palettePresetId)
    processingHint.value = '正在生成图纸…'
    await processCurrentProject()
    showToast({ title: successTitle, icon: 'success' })
  } catch (error) {
    showToast({ title: '处理失败', icon: 'none' })
    console.error(error)
  } finally {
    processing.value = false
    processingHint.value = '正在生成图纸…'
  }
}

async function applyImportModeGroup(group: ImportModeGroup, path: string) {
  rememberImportMode(group)
  const fallback: ImportModeSuggestion = {
    mode: group === 'direct' ? 'direct' : 'bead-prep',
    group,
    directMode: 'direct',
    simplifyMode: 'bead-prep',
    kind: group === 'direct' ? 'cartoon' : 'photo',
    reason: '',
  }
  const mode = resolveImportMode(group, importSuggestion.value ?? fallback)
  await runConcreteImportMode(mode, path)
}

async function onImportModeChoose(group: ImportModeGroup) {
  importModeVisible.value = false
  forcePickImportMode.value = false
  const path = pendingImagePath.value
  if (!path) {
    rememberImportMode(group)
    showToast({ title: '已记住，下次导入将使用该方式', icon: 'success' })
    return
  }
  await applyImportModeGroup(group, path)
}

async function runConcreteImportMode(mode: ImportMode, path: string) {
  if (mode === 'direct') {
    await finalizeImportedImage(path)
    return
  }

  if (mode === 'flat-tile') {
    await finalizeImportedImage(path, '已用原图平铺生成图纸', { fromFlatTile: true })
    return
  }

  processing.value = true
  try {
    if (mode === 'bead-prep') {
      const prep = await createBeadPrepImage(path, (progress) => {
        processingHint.value = progress.message
      })
      await finalizeImportedImage(prep.dataUrl, '已用拼豆专用图生成图纸', {
        fromPrepImage: true,
        prepMeta: {
          gridWidth: prep.gridWidth,
          gridHeight: prep.gridHeight,
          colorCount: prep.colorCount,
        },
        prepPixels: {
          width: prep.width,
          height: prep.height,
          pixels: prep.pixels,
          previewDataUrl: prep.dataUrl,
        },
      })
      return
    }

    const pixel = await createPixelArtImage(path, (progress) => {
      processingHint.value = progress.message
    })
    await finalizeImportedImage(pixel.dataUrl, '已用像素风图生成图纸', {
      fromPrepImage: true,
      prepMeta: {
        gridWidth: pixel.gridWidth,
        gridHeight: pixel.gridHeight,
        colorCount: pixel.colorCount,
      },
      prepPixels: {
        width: pixel.width,
        height: pixel.height,
        pixels: pixel.pixels,
        previewDataUrl: pixel.dataUrl,
      },
    })
  } catch (error) {
    const title = mode === 'bead-prep' ? '拼豆专用图生成失败' : '像素风图生成失败'
    showToast({ title, icon: 'none' })
    console.error(error)
    processing.value = false
    processingHint.value = '正在生成图纸…'
  }
}

async function hydrateSourceFromStorage(warnIfPreview = false): Promise<boolean> {
  if (project.sourcePixels) return true
  if (project.savedProjectId) {
    const original = await SourceImageStore.get(project.savedProjectId)
    if (original) {
      project.hydrateSourcePixels(original.width, original.height, original.pixels)
      return true
    }
  }
  const path = project.sourcePreview || project.sourcePath
  if (!path) return false
  const ok = await hydrateProjectSourceFromPath(path)
  if (ok && warnIfPreview) {
    showToast({ title: '未找到原图，已用预览图重新生成，清晰度可能下降', icon: 'none' })
  }
  return ok
}

async function ensureSourceForReprocess(): Promise<boolean> {
  return hydrateSourceFromStorage(true)
}

async function reprocess() {
  if (!project.sourcePixels) {
    const ok = await ensureSourceForReprocess()
    if (!ok) {
      showToast({
        title: '缺少原图数据，请点「换图」重新上传后再调格数',
        icon: 'none',
      })
      return
    }
  }
  processing.value = true
  try {
    await nextTick()
    paletteStore.setPreset(project.params.palettePresetId)
    await processCurrentProject()
  } catch (error) {
    showToast({
      title: error instanceof Error ? error.message : '生成失败，请稍后重试',
      icon: 'none',
    })
    console.error(error)
  } finally {
    processing.value = false
  }
}

function onQuickParamUpdate(params: Partial<typeof project.params>) {
  project.setParams(params)
  if (params.palettePresetId) paletteStore.setPreset(params.palettePresetId)
  if (Object.keys(params).length === 1 && 'beadStyle' in params) return
  debouncedQuickReprocess()
}

function onSettingsConfirm(payload: { params: typeof project.params; brand: typeof paletteStore.brand }) {
  settingsVisible.value = false
  project.setParams(payload.params)
  paletteStore.setBrand(payload.brand)
  paletteStore.setPreset(payload.params.palettePresetId)
  reprocess()
}

function onApplyPreset(preset: import('@/types/app').ParamPreset) {
  project.setParams({ ...preset.params })
  paletteStore.setPreset(preset.params.palettePresetId)
  paletteStore.setBrand(preset.brand)
  reprocess()
}

function openColorRemap(paletteId: string) {
  const source = stats.value.find((item) => item.paletteId === paletteId)
  if (!source) return
  remapSource.value = source
  remapVisible.value = true
}

function closeColorRemap() {
  remapVisible.value = false
  remapSource.value = null
}

function applyColorRemap(fromId: string, toId: string, toHex: string, toastTitle: string) {
  if (!project.grid) return
  project.setColorRemap(fromId, toId)
  project.setGrid(replaceColorInGrid(project.grid, fromId, toId, toHex))
  showToast({ title: toastTitle, icon: 'success' })
  closeColorRemap()
}

function onRemapReplace(toId: string, toHex: string) {
  const source = remapSource.value
  if (!source) return
  applyColorRemap(
    source.paletteId,
    toId,
    toHex,
    `已换成 ${paletteStore.getDisplayCode(toId)}`,
  )
}

function onListReplace(fromId: string, toId: string, toHex: string) {
  applyColorRemap(fromId, toId, toHex, `已换成 ${paletteStore.getDisplayCode(toId)}`)
}

function onMergeMinors(maxCount: number) {
  if (!project.grid) return
  const plans = planMinorColorMerges(stats.value, maxCount)
  if (!plans.length) {
    showToast({ title: '没有可合并的零散色', icon: 'none' })
    return
  }
  project.setColorRemaps(plans)
  const targets = [...new Map(plans.map((item) => [item.toId, { id: item.toId, hex: item.toHex }])).values()]
  project.setGrid(applyColorRemaps(project.grid, plans, targets))
  showToast({ title: `已将 ${plans.length} 色并入相近主色`, icon: 'success' })
}

function onRemapRemove(paletteId?: string) {
  const fromId = paletteId || remapSource.value?.paletteId
  const source = stats.value.find((item) => item.paletteId === fromId) ?? remapSource.value
  if (!source) return
  const remaining = stats.value.filter((item) => item.paletteId !== source.paletteId)
  if (!remaining.length) {
    showToast({ title: '至少保留一种颜色', icon: 'none' })
    return
  }
  const remainingIds = new Set(remaining.map((item) => item.paletteId))
  const targets = paletteStore.activeEntries.filter((entry) => remainingIds.has(entry.id))
  const rgb = hexToRgb(source.hex)
  if (!rgb || !targets.length) {
    showToast({ title: '找不到可替换的颜色', icon: 'none' })
    return
  }
  const closest = findClosestPaletteEntry(rgb, targets)
  applyColorRemap(
    source.paletteId,
    closest.id,
    closest.hex,
    `已并到 ${paletteStore.getDisplayCode(closest.id)}`,
  )
}

async function restoreAll() {
  project.restoreAllExcluded()
  await reprocess()
}

function goEditor() {
  if (!project.hasGrid) return
  router.push('/editor')
}

function goFocus() {
  if (!project.hasGrid) return
  router.push('/focus')
}

function goPreview3d() {
  if (!project.hasGrid) return
  router.push('/preview3d')
}

function openSave() {
  if (!project.grid) return
  saveVisible.value = true
}

async function confirmSave(name: string) {
  if (!project.grid || saveLoading.value) return
  saveLoading.value = true
  try {
    const wasUpdate = !!project.savedProjectId
    const id = project.savedProjectId ?? createProjectId()
    const thumbnail = await renderGridThumbnail(project.grid, 96, project.params.beadStyle)
    let hasOriginal = false
    let originalWarning = ''
    if (project.sourcePixels) {
      try {
        await SourceImageStore.put(
          id,
          project.sourceWidth,
          project.sourceHeight,
          project.sourcePixels,
        )
        hasOriginal = true
      } catch (error) {
        console.error(error)
        originalWarning = '图纸已保存，但原图未写入本机，之后调格数可能变糊'
      }
    }
    const saved = {
      id,
      name,
      updatedAt: Date.now(),
      thumbnail: thumbnail || undefined,
      sourcePreview: project.sourcePreview || undefined,
      hasOriginal,
      params: { ...project.params },
      grid: project.grid,
      excludedPaletteIds: [...project.excludedPaletteIds],
      colorRemaps: [...project.colorRemaps],
      completedCells: focus.exportCompleted(),
    }
    ProjectStorage.save(saved)
    project.projectName = name
    project.savedProjectId = id
    project.dirty = false
    saveVisible.value = false
    showToast({
      title: originalWarning || (wasUpdate ? '已更新' : '已保存，可在「项目」里查看'),
      icon: originalWarning ? 'none' : 'success',
    })
  } catch (error) {
    showToast({
      title: error instanceof Error ? error.message : '保存失败',
      icon: 'none',
    })
  } finally {
    saveLoading.value = false
  }
}

async function handleExport(settings: ExportSettings) {
  if (!project.grid) return
  exportVisible.value = false
  rememberExportSettings(settings)
  const codeLookup = (id: string) => paletteStore.getDisplayCode(id)
  try {
    const csv = exportStatsCsv(stats.value)

    if (settings.format === 'pdf') {
      const pdf = await exportPatternPdf(
        project.grid,
        settings,
        codeLookup,
        project.projectName,
        stats.value,
        project.params.beadStyle,
      )
      if (!pdf) throw new Error('PDF 生成失败')
      downloadBlobH5('pindou-pattern.pdf', pdf)
      showToast({ title: 'PDF 已导出', icon: 'success' })
      return
    }

    const pattern = await renderPatternCanvas(project.grid, settings, codeLookup, project.params.beadStyle)
    if (settings.format === 'png' || settings.format === 'all') {
      downloadDataUrlH5('pindou-pattern.png', pattern)
    }
    if (settings.format === 'all') {
      const statImage = await renderStatsCanvas(stats.value)
      if (statImage) downloadDataUrlH5('pindou-stats.png', statImage)
      downloadTextH5('pindou-stats.csv', csv, 'text/csv')
    }
    showToast({ title: '导出完成', icon: 'success' })
  } catch (error) {
    console.error(error)
    showToast({
      title: error instanceof Error ? error.message : '导出失败，请稍后重试',
      icon: 'none',
    })
  }
}
</script>

<template>
  <div class="page page--workspace" :class="{ 'page--dock': hasGrid }">
    <!-- 项目信息 -->
    <section
      v-if="hasGrid || project.projectName !== '未命名项目'"
      class="workspace-hero card"
    >
      <div class="workspace-hero__media">
        <img v-if="compareSource" class="workspace-hero__thumb" :src="compareSource" alt="原图预览" />
        <div v-else class="workspace-hero__thumb workspace-hero__thumb--empty" aria-hidden="true">◇</div>
      </div>
      <div class="workspace-hero__body">
        <div class="workspace-hero__title-row">
          <h1 class="workspace-hero__name">{{ project.projectName }}</h1>
          <span
            v-if="statusText"
            class="badge"
            :class="project.dirty ? 'badge--warn' : 'badge--ok'"
          >{{ statusText }}</span>
        </div>
        <div v-if="gridInfo" class="workspace-hero__chips">
          <span class="craft-meta-chip">{{ gridInfo.cols }}×{{ gridInfo.rows }}</span>
          <span class="craft-meta-chip">{{ gridInfo.colorCount }} 色</span>
          <span class="craft-meta-chip">{{ gridInfo.beads }} 豆</span>
        </div>
        <span v-else class="workspace-hero__meta">等待生成图纸</span>
      </div>
    </section>

    <!-- 工具栏 -->
    <section v-if="hasGrid" class="workspace-toolbar card">
      <div class="workspace-toolbar__scroll">
        <div class="toolbar-group">
          <button type="button" class="action-chip" @click="onReplaceImage()">
            <span class="action-chip__icon" aria-hidden="true">↻</span>
            <span>换图</span>
          </button>
        </div>
        <span class="toolbar-divider" aria-hidden="true" />
        <div class="toolbar-more">
          <button type="button" class="action-chip" @click="openMoreActions()">
            <span>更多</span>
            <span class="action-chip__caret" aria-hidden="true">▾</span>
          </button>
        </div>
      </div>
    </section>

    <!-- 快调参数 -->
    <WorkspaceParamStrip
      v-if="hasSource || hasGrid"
      :params="project.params"
      :busy="processing"
      :missing-source="!project.sourcePixels && !project.sourcePreview && !project.sourcePath"
      @update="onQuickParamUpdate"
      @open-settings="settingsVisible = true"
    />

    <!-- 图纸预览 -->
    <section
      class="card preview-card"
      :class="{
        'preview-card--ready': hasGrid || hasAiDirectPreview,
        'preview-card--drag': dragOver && !hasGrid && !hasAiDirectPreview,
        'preview-card--upload': !hasGrid && !hasAiDirectPreview,
      }"
      @dragenter="onDragEnter"
      @dragover="onDragOver"
      @dragleave="onDragLeave"
      @drop="onDrop"
    >
      <div v-if="hasGrid || hasAiDirectPreview" class="preview-head">
        <div>
          <span class="preview-title">{{ hasAiDirectPreview && !hasGrid ? 'AI 直出图纸' : '图纸预览' }}</span>
          <p class="preview-hint">
            {{
              hasAiDirectPreview && !hasGrid
                ? '系统未改图，仅展示 AI 结果'
                : '拖动平移 · 滚轮或双指缩放'
            }}
          </p>
        </div>
        <div v-if="hasGrid" class="preview-head__actions">
          <div class="preview-zoom" role="group" aria-label="预览缩放">
            <button type="button" class="preview-zoom__btn" title="缩小" @click="zoomPreviewOut">−</button>
            <span class="preview-zoom__label">{{ Math.round(previewZoom * 100) }}%</span>
            <button type="button" class="preview-zoom__btn" title="放大" @click="zoomPreviewIn">+</button>
            <button type="button" class="preview-zoom__reset" title="恢复 100%" @click="resetPreviewZoom">
              复位
            </button>
          </div>
        </div>
      </div>

      <div v-if="processing && !hasGrid" class="loading-overlay">
        <div class="loading-spinner" />
        <span class="loading-text">{{ processingHint }}</span>
        <span class="loading-sub">本地处理中，大图可能需要几秒</span>
      </div>

      <WorkspaceUploadZone
        v-else-if="!hasGrid && !hasAiDirectPreview"
        :drag-over="dragOver"
        @pick="onPickImage"
        @template="templateVisible = true"
        @ai="onAiPick"
        @xhs="xhsVisible = true"
        @pixel-text="router.push('/text')"
      />

      <div v-else-if="hasAiDirectPreview && !hasGrid" class="preview-body ai-direct-body">
        <div class="preview-frame ai-direct-frame">
          <img class="ai-direct-img" :src="aiDirectPreview" alt="AI 直出图纸" />
        </div>
        <div class="ai-direct-actions">
          <PButton type="primary" block text="用系统对齐生成可拼图纸" :loading="processing" @click="generateGridFromAiDirect" />
          <PButton plain block text="换一张 / 重新 AI" @click="onAiPick" />
        </div>
      </div>

      <div v-else class="preview-body">
        <div :id="previewMeasureId" class="preview-measure" />
        <div class="preview-frame">
          <div
            :id="previewWrapId"
            class="preview-canvas-wrap preview-canvas-wrap--h5"
            :style="previewViewportStyle"
            @touchstart="onH5PreviewTouchStart"
            @touchmove.prevent="onH5PreviewTouchMove"
            @touchend="onH5PreviewTouchEnd"
            @touchcancel="onH5PreviewTouchEnd"
            @mousedown="onH5PreviewMouseDown"
            @wheel="onH5PreviewWheel"
          >
            <div class="preview-canvas-inner" :style="previewContentStyle">
              <BeadCanvas
                ref="beadCanvasRef"
                :grid="project.grid!"
                external-scroll
                :cell-size="previewCellSize"
                :show-grid="true"
                :bead-style="project.params.beadStyle"
                :interactive="!processing"
                :code-lookup="(id) => paletteStore.getDisplayCode(id)"
              />
            </div>
          </div>
        </div>
        <div v-if="processing" class="loading-overlay loading-overlay--float">
          <div class="loading-spinner" />
          <span class="loading-text">{{ processingHint }}</span>
          <span class="loading-sub">本地处理中，稍候即可</span>
        </div>
      </div>
    </section>

    <ColorPanel
      v-if="stats.length"
      :stats="stats"
      :excluded-ids="project.excludedPaletteIds"
      :remap-count="project.colorRemaps.length"
      @replace="onListReplace"
      @remove="onRemapRemove"
      @pick-other="openColorRemap"
      @restore-all="restoreAll"
      @merge-minors="onMergeMinors"
    />

    <div v-if="hasGrid" class="bottom-dock workspace-dock">
      <PButton
        type="primary"
        size="small"
        text="保存"
        :disabled="!hasGrid"
        @click="openSave"
      />
      <PButton size="small" text="精修图纸" :disabled="!hasGrid" @click="goEditor" />
      <PButton size="small" text="导出" :disabled="!hasGrid" @click="onDockExport" />
      <PButton size="small" text="专心拼豆" :disabled="!hasGrid" @click="goFocus" />
    </div>

    <SettingsDrawer
      :show="settingsVisible"
      :params="project.params"
      :brand="paletteStore.brand"
      @close="settingsVisible = false"
      @confirm="onSettingsConfirm"
      @apply-preset="onApplyPreset"
    />

    <ImageCropperModal
      :show="cropperVisible"
      :image-path="pendingImagePath"
      @close="cropperVisible = false"
      @confirm="onCropConfirm"
      @skip="onCropSkip"
    />

    <ImportModeSheet
      :show="importModeVisible"
      :recommended-group="recommendedImportGroup"
      :recommended-reason="recommendedImportReason"
      :analyzing="analyzingImport"
      @close="onImportModeClose"
      @choose="onImportModeChoose"
    />

    <ProjectSaveSheet
      :show="saveVisible"
      :name="project.projectName"
      :is-update="isUpdateSave"
      :loading="saveLoading"
      @close="saveVisible = false"
      @confirm="confirmSave"
      @share="copyProjectShareCode"
    />

    <CompareSheet
      :show="compareVisible"
      :source-src="compareSource"
      :grid="project.grid"
      :bead-style="project.params.beadStyle"
      :code-lookup="(id) => paletteStore.getDisplayCode(id)"
      @close="compareVisible = false"
    />

    <AiPreprocessSheet
      :show="aiVisible"
      :image-path="pendingImagePath"
      @close="aiVisible = false"
      @done="onAiDone"
    />

    <XhsImportSheet
      :show="xhsVisible"
      @close="xhsVisible = false"
      @select="onXhsSelect"
    />

    <TemplatePickerSheet
      :show="templateVisible"
      @close="templateVisible = false"
      @pick="onTemplatePick"
    />

    <ExportSheet :show="exportVisible" @close="exportVisible = false" @confirm="handleExport" />

    <ColorRemapSheet
      :show="remapVisible"
      :source="remapSource"
      :palette="paletteStore.activeEntries"
      :code-lookup="(id) => paletteStore.getDisplayCode(id)"
      @close="closeColorRemap"
      @replace="onRemapReplace"
    />

    <canvas :id="exportCanvasId" type="2d" class="hidden-canvas" />
    
  </div>
</template>

<style scoped lang="scss">
.page--workspace {
  padding-top: $pindou-space-md;
}

.workspace-hero {
  display: flex;
  gap: $pindou-space-md;
  align-items: center;
  background: $pindou-bg-card;
  border-color: $pindou-border;
  box-shadow: $pindou-shadow-sm;
}

.workspace-hero__media {
  flex-shrink: 0;
}

.workspace-hero__thumb {
  width: 56px;
  height: 56px;
  border-radius: $pindou-radius-sm;
  object-fit: cover;
  border: 1px solid $pindou-border-light;
  box-shadow: $pindou-shadow-sm;

  &--empty {
    display: flex;
    align-items: center;
    justify-content: center;
    background: $pindou-primary-light;
    color: $pindou-primary;
    font-size: 20px;
  }
}

.workspace-hero__body {
  flex: 1;
  min-width: 0;
}

.workspace-hero__title-row {
  display: flex;
  align-items: center;
  gap: $pindou-space-sm;
  flex-wrap: wrap;
}

.workspace-hero__name {
  margin: 0;
  font-family: $pindou-font-display;
  font-weight: 800;
  font-size: $pindou-font-lg;
  color: $pindou-text;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.workspace-hero__meta {
  display: block;
  margin-top: 6px;
  font-size: $pindou-font-sm;
  color: $pindou-text-muted;
}

.workspace-hero__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

.workspace-toolbar {
  position: relative;
  padding: 10px $pindou-space-md;
}

.toolbar-group {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.toolbar-more {
  position: relative;
  flex-shrink: 0;
}

.toolbar-divider {
  flex-shrink: 0;
  width: 1px;
  height: 24px;
  background: $pindou-border-light;
  margin: 0 2px;
}

.workspace-toolbar__scroll {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-bottom: 2px;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
}

.action-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
  border: 1px solid $pindou-border-light;
  border-radius: $pindou-radius-pill;
  background: $pindou-bg-subtle;
  color: $pindou-text-secondary;
  font-size: $pindou-font-sm;
  font-weight: 500;
  padding: 8px 14px;
  min-height: 36px;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s, transform 0.1s, color 0.15s;

  &:hover:not(:disabled) {
    border-color: rgba($pindou-primary, 0.35);
    background: #fff;
    color: $pindou-text;
  }

  &:active:not(:disabled) {
    transform: scale(0.98);
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  &--primary {
    background: $pindou-primary;
    border-color: $pindou-primary;
    color: #fff;

    &:hover:not(:disabled) {
      background: $pindou-primary-dark;
      border-color: $pindou-primary-dark;
    }
  }

  &--open {
    border-color: rgba($pindou-primary, 0.35);
    background: #fff;
  }
}

.action-chip__caret {
  font-size: 10px;
  opacity: 0.7;
}

.action-chip__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.06);
  font-size: 11px;
  line-height: 1;

  .action-chip--primary & {
    background: rgba(255, 255, 255, 0.2);
  }
}

.preview-card {
  min-height: 200px;
  position: relative;
  overflow: hidden;
}

.preview-card--upload {
  padding: 0;
  background: transparent;
  border: none;
  box-shadow: none;

  &:hover {
    border-color: transparent;
    transform: none;
  }
}

.preview-card--ready {
  padding-bottom: $pindou-space-md;
}

.preview-body {
  position: relative;
  margin-top: 4px;
}

.ai-direct-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.ai-direct-frame {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 220px;
}

.ai-direct-img {
  display: block;
  max-width: 100%;
  max-height: min(62vh, 520px);
  width: auto;
  height: auto;
  object-fit: contain;
  background: #fff;
  image-rendering: pixelated;
  border-radius: 4px;
}

.ai-direct-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 0 4px 4px;
}

.preview-measure {
  width: 100%;
  height: 1px;
  visibility: hidden;
  pointer-events: none;
}

.preview-frame {
  border-radius: $pindou-radius-sm;
  padding: 10px;
  background-color: #ece8e1;
  background-image:
    linear-gradient(45deg, #e0dbd3 25%, transparent 25%),
    linear-gradient(-45deg, #e0dbd3 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #e0dbd3 75%),
    linear-gradient(-45deg, transparent 75%, #e0dbd3 75%);
  background-size: 16px 16px;
  background-position: 0 0, 0 8px, 8px -8px, -8px 0;
  border: 1px solid $pindou-border-light;
}

.preview-canvas-wrap {
  width: 100%;
  box-sizing: border-box;
}

.preview-canvas-wrap--h5 {
  overflow: auto;
  -webkit-overflow-scrolling: touch;
  touch-action: none;
  overscroll-behavior: contain;
  cursor: grab;
  border-radius: 6px;
  background: #fff;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.04);
}

.preview-canvas-wrap--h5:active {
  cursor: grabbing;
}

.preview-canvas-inner {
  display: block;
  flex-shrink: 0;
}

.preview-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 10px;
}

.preview-head__actions {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  flex-shrink: 0;
}

.preview-zoom {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px;
  border-radius: 8px;
  background: $pindou-bg-muted;
  border: 1px solid $pindou-border-light;
}

.preview-zoom__btn {
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 6px;
  background: $pindou-bg-card;
  font-size: 16px;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  color: $pindou-text;

  &:hover {
    background: $pindou-bg-muted;
  }
}

.preview-zoom__label {
  min-width: 44px;
  text-align: center;
  font-size: $pindou-font-sm;
  color: $pindou-text-secondary;
}

.preview-zoom__reset {
  height: 28px;
  padding: 0 8px;
  border: none;
  border-radius: 6px;
  background: transparent;
  font-size: $pindou-font-sm;
  color: $pindou-primary;
  cursor: pointer;

  &:hover {
    background: rgba($pindou-primary, 0.08);
  }
}

.preview-hint {
  margin: 4px 0 0;
  font-size: $pindou-font-xs;
  color: $pindou-text-hint;
  line-height: 1.4;
}

.preview-title {
  font-size: $pindou-font-md;
  font-weight: 600;
}

.loading-overlay {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 64px $pindou-space-lg;
  gap: 10px;
  text-align: center;

  &--float {
    position: absolute;
    inset: 0;
    padding: $pindou-space-lg;
    background: rgba(255, 255, 255, 0.82);
    backdrop-filter: blur(4px);
    border-radius: $pindou-radius-sm;
    z-index: 2;
  }
}

.loading-text {
  color: $pindou-text;
  font-size: $pindou-font-md;
  font-weight: 600;
}

.loading-sub {
  color: $pindou-text-muted;
  font-size: $pindou-font-sm;
}

.workspace-dock {
  left: 50%;
  right: auto;
  transform: translateX(-50%);
  width: min(#{$pindou-content-wide}, calc(100% - 24px));
  padding: 8px 10px;
  gap: 6px;
  border: 1px solid rgba($pindou-primary, 0.12);
  background: rgba(255, 255, 255, 0.96);

  :deep(.p-btn) {
    flex: 1;
    min-height: 44px;
    font-size: $pindou-font-sm;
    font-weight: 600;
    border-radius: $pindou-radius-sm;
  }

  :deep(.p-btn--primary) {
    box-shadow: 0 4px 14px rgba($pindou-primary, 0.3);
  }

  :deep(.p-btn:not(.p-btn--primary)) {
    background: $pindou-bg-muted;
    border-color: $pindou-border-light;
  }
}
</style>
