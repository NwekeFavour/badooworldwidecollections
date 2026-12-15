import { applySegmentationMask, removeBackground, segmentForeground } from '@imgly/background-removal'

async function protectLightPixels(file: File, mask: Blob): Promise<Blob> {
  const [imageBitmap, maskBitmap] = await Promise.all([
    createImageBitmap(file),
    createImageBitmap(mask),
  ])

  const canvas = document.createElement('canvas')
  canvas.width = imageBitmap.width
  canvas.height = imageBitmap.height
  const context = canvas.getContext('2d')
  if (!context) {
    imageBitmap.close()
    maskBitmap.close()
    return mask
  }

  const originalCanvas = document.createElement('canvas')
  originalCanvas.width = imageBitmap.width
  originalCanvas.height = imageBitmap.height
  const originalContext = originalCanvas.getContext('2d', { willReadFrequently: true })
  if (!originalContext) {
    imageBitmap.close()
    maskBitmap.close()
    return mask
  }

  originalContext.drawImage(imageBitmap, 0, 0)
  const original = originalContext.getImageData(0, 0, canvas.width, canvas.height)

  context.drawImage(maskBitmap, 0, 0, canvas.width, canvas.height)
  const protectedMask = context.getImageData(0, 0, canvas.width, canvas.height)

  const marginX = Math.round(canvas.width * 0.04)
  const marginY = Math.round(canvas.height * 0.04)
  for (let y = marginY; y < canvas.height - marginY; y += 1) {
    for (let x = marginX; x < canvas.width - marginX; x += 1) {
      const index = (y * canvas.width + x) * 4
      const red = original.data[index]
      const green = original.data[index + 1]
      const blue = original.data[index + 2]
      const minimum = Math.min(red, green, blue)
      const maximum = Math.max(red, green, blue)
      const isLightNeutral = minimum >= 205 && maximum - minimum <= 38

      if (isLightNeutral) protectedMask.data[index + 3] = 255
    }
  }

  context.putImageData(protectedMask, 0, 0)
  const result = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Could not protect light pixels.')), 'image/png')
  })

  imageBitmap.close()
  maskBitmap.close()
  return result
}

export async function removeImageBackground(
  file: File,
  onProgress?: (key: string, current: number, total: number) => void,
  preserveLightClothing = false,
): Promise<File> {
  const config = {
    device: 'cpu',
    proxyToWorker: true,
    model: 'isnet_fp16',
    output: { format: 'image/webp', quality: 0.9 },
    progress: onProgress,
  } as const

  let blob: Blob
  if (preserveLightClothing) {
    const mask = await segmentForeground(file, { ...config, output: { format: 'image/png', quality: 1 } })
    const protectedMask = await protectLightPixels(file, mask)
    blob = await applySegmentationMask(file, protectedMask, config)
  } else {
    blob = await removeBackground(file, config)
  }
  const name = file.name.replace(/\.[^.]+$/, '') + '.webp'
  return new File([blob], name, { type: 'image/webp' })
}
