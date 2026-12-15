export function escapeEmailHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character])
}

export function emailLayout({ title, preheader = '', content }) {
  const safeTitle = escapeEmailHtml(title)
  const safePreheader = escapeEmailHtml(preheader)
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${safeTitle}</title>
  </head>
  <body style="margin:0;padding:0;background:#f5f5f4;font-family:Arial,Helvetica,sans-serif;color:#171717">
    ${preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${safePreheader}</div>` : ''}
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f5f5f4;padding:32px 16px">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#ffffff;border:1px solid #e7e5e4;border-radius:16px;overflow:hidden">
            <tr>
              <td style="padding:24px 32px;border-bottom:1px solid #e7e5e4">
                <span style="font-size:20px;font-weight:800;letter-spacing:-0.4px;color:#171717">Badoo Worldwide</span>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;color:#171717;font-size:16px;line-height:1.6">
                ${content}
              </td>
            </tr>
            <tr>
              <td style="padding:20px 32px;background:#fafaf9;border-top:1px solid #e7e5e4;font-size:12px;line-height:1.5;color:#78716c">
                This email was sent by Badoo Worldwide. Please keep this message for your records.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`
}
