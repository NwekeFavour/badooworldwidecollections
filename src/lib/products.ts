import { API_URL } from '@/context/AuthContext'

export async function uploadProductImage(file: File): Promise<string> {
  let response: Response
  try {
    response = await fetch(`${API_URL}/api/admin/uploads`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': file.type },
      body: file,
    })
  } catch {
    throw new Error('Cannot reach the server. Check that the backend is running and try again.')
  }
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.error || 'Image upload failed.')
  return result.url as string
}
