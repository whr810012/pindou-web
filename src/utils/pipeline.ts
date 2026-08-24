export {
  pickImage,
  loadImageToProject,
  hydrateProjectSourceFromPath,
  applySuggestedParamsForImage,
  applySuggestedParamsForPrepImage,
  applySuggestedParamsForFlatTile,
  replaceColorInGrid,
  applyColorRemaps,
} from '@pindou/app-shared'
import { applyColorRemaps, usePaletteStore, useProjectStore } from '@pindou/app-shared'
import { runPipelineJob } from '@/utils/runPipelineJob'

export async function processCurrentProject() {
  const project = useProjectStore()
  const paletteStore = usePaletteStore()
  await paletteStore.loadPalettes()

  if (!project.sourcePixels) {
    throw new Error('请先上传图片')
  }

  const result = await runPipelineJob({
    pixels: project.sourcePixels,
    width: project.sourceWidth,
    height: project.sourceHeight,
    flatTile: !!project.params.flatTile,
    imageAdjust: project.params.imageAdjust,
    photoOptimize: project.params.photoOptimize,
    options: {
      gridWidth: project.params.gridWidth,
      mode: project.params.mode,
      mergeThreshold: project.params.mergeThreshold,
      maxColors: project.params.maxColors,
      backgroundPaletteIds: paletteStore.backgroundIds,
      excludedPaletteIds: project.excludedPaletteIds,
      palette: paletteStore.activeEntries,
      flatTile: project.params.flatTile,
      despeckle: project.params.despeckle,
    },
  })

  const grid = applyColorRemaps(result.grid, project.colorRemaps, paletteStore.activeEntries)
  project.setGrid(grid)
  return grid
}
