import { API_URL } from '@/context/AuthContext'
import { userFriendlyError } from '@/lib/errors'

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
    throw new Error(userFriendlyError(null, 'We couldn’t connect. Check your internet connection and try again.'))
  }
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(userFriendlyError(result.error, 'Your photo couldn’t be uploaded. Please try again.'))
  return result.url as string
}
