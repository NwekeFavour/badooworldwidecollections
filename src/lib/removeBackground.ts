import { removeBackground } from '@imgly/background-removal'

export async function removeImageBackground(file: File): Promise<File> {
  const blob = await removeBackground(file, {
    device: 'cpu',
    model: 'isnet_fp16',
    output: { format: 'image/webp', quality: 0.9 },
  })
  const name = file.name.replace(/\.[^.]+$/, '') + '.webp'
  return new File([blob], name, { type: 'image/webp' })
}
