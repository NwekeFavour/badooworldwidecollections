import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3'

// Cloudflare R2 through its S3-compatible API.
// Returns null when R2 is not configured, so the rest of the API (reading products) still works.
export function createR2Storage(env = process.env) {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL } = env
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET || !R2_PUBLIC_URL) return null

  const publicUrl = R2_PUBLIC_URL.replace(/\/$/, '')
  const client = new S3Client({
    region: 'auto', // required by the SDK, ignored by R2
    // R2_ENDPOINT is only for local testing against a mock; leave it unset in real use.
    endpoint: env.R2_ENDPOINT || `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    forcePathStyle: true,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
    // Newer SDK versions add CRC checksum headers by default; only send them when an operation requires one.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  })

  return {
    publicUrl,
    async put(key, body, contentType) {
      await client.send(new PutObjectCommand({
        Bucket: R2_BUCKET, Key: key, Body: body, ContentType: contentType,
        CacheControl: 'public, max-age=31536000, immutable', // keys are random per upload, so this is safe
      }))
      return `${publicUrl}/${key}`
    },
    async remove(key) {
      await client.send(new DeleteObjectCommand({ Bucket: R2_BUCKET, Key: key }))
    },
    keyFromUrl(url) {
      return typeof url === 'string' && url.startsWith(`${publicUrl}/`) ? url.slice(publicUrl.length + 1) : null
    },
  }
}
