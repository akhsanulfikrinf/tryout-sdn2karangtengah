/**
 * Utility to reliably trigger browser file downloads with accurate filename and extension.
 * Prevents Chromium/Edge from discarding the filename attribute and falling back to a raw UUID.
 */
export function triggerFileDownload(blob: Blob, rawFileName: string) {
  // Sanitize filename to avoid illegal characters on Windows (\, /, :, *, ?, ", <, >, |)
  const safeName = rawFileName.replace(/[\\/:*?"<>|]/g, '_').trim()

  const url = window.URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.style.position = 'fixed'
  anchor.style.left = '-9999px'
  anchor.style.top = '-9999px'
  anchor.style.opacity = '0'
  anchor.href = url
  anchor.download = safeName
  anchor.setAttribute('download', safeName)

  // Must remain in DOM during click execution so Chromium download manager receives filename
  document.body.appendChild(anchor)

  setTimeout(() => {
    anchor.click()

    // Delay cleanup so the browser download manager can initialize with the full filename
    setTimeout(() => {
      if (document.body.contains(anchor)) {
        document.body.removeChild(anchor)
      }
      window.URL.revokeObjectURL(url)
    }, 2000)
  }, 50)
}
