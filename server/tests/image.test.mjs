import { test } from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { normaliseImage, IMAGE_WIDTH, IMAGE_HEIGHT } from '../image.js'

const px = async (buffer, x, y) => {
  const data = await sharp(buffer).extract({ left: x, top: y, width: 1, height: 1 }).removeAlpha().raw().toBuffer()
  return [data[0], data[1], data[2]]
}
const alphaAt = async (buffer, x, y) => {
  const data = await sharp(buffer).extract({ left: x, top: y, width: 1, height: 1 }).ensureAlpha().raw().toBuffer()
  return data[3]
}
const isDark = ([r, g, b]) => r < 80 && g < 80 && b < 80
const isLight = ([r, g, b]) => r > 225 && g > 225 && b > 225

// A product shot on a plain white backdrop, product sitting off-centre.
const whiteBackdropPhoto = (fmt = 'jpeg') =>
  sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#ffffff' } })
    .composite([{ input: { create: { width: 300, height: 600, channels: 3, background: '#101010' } }, left: 200, top: 250 }])
    [fmt]().toBuffer()

test('white-backdrop photo comes out 4:5, trimmed and centred with even padding', async () => {
  const out = await normaliseImage(await whiteBackdropPhoto())
  const meta = await sharp(out).metadata()
  assert.equal(meta.format, 'webp')
  assert.equal(meta.width, IMAGE_WIDTH)
  assert.equal(meta.height, IMAGE_HEIGHT)
  assert.ok(isDark(await px(out, 500, 625)), 'product is at the centre')
  assert.ok(isDark(await px(out, 500, 150)), 'product fills the padded box vertically')
  assert.ok(isLight(await px(out, 500, 60)), 'padding above the product')
  assert.ok(isLight(await px(out, 150, 625)), 'padding beside the product')
  assert.ok(isLight(await px(out, 5, 5)), 'canvas matches the white backdrop')
})

test('same product at a different position and zoom normalises to the same framing', async () => {
  const tight = await sharp({ create: { width: 900, height: 1000, channels: 3, background: '#ffffff' } })
    .composite([{ input: { create: { width: 450, height: 900, channels: 3, background: '#101010' } }, left: 10, top: 50 }])
    .jpeg().toBuffer()
  const [a, b] = await Promise.all([normaliseImage(await whiteBackdropPhoto()), normaliseImage(tight)])
  for (const out of [a, b]) {
    assert.ok(isDark(await px(out, 500, 625)))
    assert.ok(isDark(await px(out, 500, 150)))
    assert.ok(isLight(await px(out, 500, 60)))
    assert.ok(isLight(await px(out, 200, 625)))
  }
})

test('transparent PNG cut-out preserves transparency', async () => {
  const cutout = await sharp({ create: { width: 1200, height: 1200, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: { create: { width: 500, height: 700, channels: 3, background: '#d00000' } }, left: 300, top: 200 }])
    .png().toBuffer()
  const out = await normaliseImage(cutout)
  assert.equal((await sharp(out).metadata()).hasAlpha, true)
  assert.equal(await alphaAt(out, 5, 5), 0)
  const [cr, cg] = await px(out, 500, 625)
  assert.ok(cr > 180 && cg < 60, 'product is red at the centre')
})

test('grayscale JPEG works', async () => {
  const gray = await sharp({ create: { width: 1000, height: 1000, channels: 3, background: '#ffffff' } }).toColourspace('b-w').jpeg().toBuffer()
  const out = await normaliseImage(gray)
  assert.equal((await sharp(out).metadata()).height, IMAGE_HEIGHT)
})

test('photo with no plain backdrop is still framed (nothing to trim)', async () => {
  const noisy = await sharp({ create: { width: 1200, height: 900, channels: 3, noise: { type: 'gaussian', mean: 128, sigma: 60 } } }).jpeg().toBuffer()
  const out = await normaliseImage(noisy)
  assert.equal((await sharp(out).metadata()).width, IMAGE_WIDTH)
})

test('small images are rejected with a 400', async () => {
  const small = await sharp({ create: { width: 500, height: 500, channels: 3, background: '#fff' } }).jpeg().toBuffer()
  await assert.rejects(normaliseImage(small), (e) => e.status === 400 && /too small/i.test(e.message))
})

test('non-images are rejected', async () => {
  await assert.rejects(normaliseImage(Buffer.from('definitely not an image')))
})
