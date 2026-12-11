import { apiRequest } from '@/context/AuthContext'

export async function uploadProductImage(file: File): Promise<string> {
  const result = await apiRequest<{ url: string }>('/api/admin/uploads', {
    method: 'POST',
    headers: { 'Content-Type': file.type },
    body: file,
  })
  return result.url
}
