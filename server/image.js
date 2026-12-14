import sharp from 'sharp'

export const IMAGE_WIDTH = 1000
export const IMAGE_HEIGHT = 1250 // 4:5, matches the product tiles
export const MIN_LONG_SIDE = 800
const FALLBACK_BG = { r: 239, g: 239, b: 239 } // used for transparent PNG cut-outs
const INPUT_OPTIONS = { limitInputPixels: 60_000_000 }

// Backdrop colour = median of the four corner patches, so one stray dark corner can't set the canvas colour.
async function cornerColour(buffer) {
  const { width, height } = await sharp(buffer).metadata()
  const size = Math.max(1, Math.min(10, width, height))
  const spots = [[0, 0], [width - size, 0], [0, height - size], [width - size, height - size]]
  const patches = []
  for (const [left, top] of spots) {
    const px = await sharp(buffer)
      .extract({ left, top, width: size, height: size })
      .resize(1, 1)
      .removeAlpha()
      .toColourspace('srgb')
      .raw()
      .toBuffer()
    patches.push([px[0], px[1], px[2]])
  }
  const median = (i) => {
    const v = patches.map((p) => p[i]).sort((a, b) => a - b)
    return Math.round((v[1] + v[2]) / 2)
  }
  return { r: median(0), g: median(1), b: median(2) }
}

// Turns any admin upload into the same shape: trimmed, centred with even padding on a 4:5 canvas, WebP.
// The canvas colour is taken from the photo's own backdrop, so a plain backdrop (white, grey, light studio) blends in seamlessly.
// A busy or gradient backdrop will still show as a rectangle — that needs background removal, not padding.
export async function normaliseImage(input, { width = IMAGE_WIDTH, height = IMAGE_HEIGHT, padding = 0.08 } = {}) {
  const meta = await sharp(input, INPUT_OPTIONS).metadata()
  if (!meta.width || !meta.height) throw new Error('Unreadable image.')
  if (Math.max(meta.width, meta.height) < MIN_LONG_SIDE) {
    throw Object.assign(new Error(`Image is too small. Upload a photo at least ${MIN_LONG_SIDE}px on its longest side.`), { status: 400 })
  }

  let working = await sharp(input, INPUT_OPTIONS).rotate().toBuffer() // apply the phone's EXIF orientation
  const transparent = meta.hasAlpha && !(await sharp(working).stats()).isOpaque

  let background = FALLBACK_BG
  if (!transparent) {
    working = await sharp(working).removeAlpha().toBuffer()
    background = await cornerColour(working)
  }
  try {
    working = await sharp(working).trim(transparent ? {} : { background, threshold: 20 }).toBuffer()
  } catch {
    // nothing to trim (e.g. a photo with no plain backdrop) — keep it as is
  }

  const inner = await sharp(working)
    .resize({ width: Math.round(width * (1 - 2 * padding)), height: Math.round(height * (1 - 2 * padding)), fit: 'inside' })
    .toColourspace('srgb')
    .png({ compressionLevel: 1 })
    .toBuffer()

  const canvas = transparent
    ? { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
    : { width, height, channels: 3, background }

  return sharp({ create: canvas })
    .composite([{ input: inner, gravity: 'centre' }])
    .webp({ quality: 86 })
    .toBuffer()
}
