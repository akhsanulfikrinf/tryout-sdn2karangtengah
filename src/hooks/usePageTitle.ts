import { useEffect } from 'react'

/**
 * Hook untuk mengubah judul halaman browser (document.title)
 * Format standar: "Tryout TKA | <nama halaman>"
 */
export function usePageTitle(pageName?: string) {
  useEffect(() => {
    const originalTitle = document.title
    if (pageName && pageName.trim()) {
      document.title = `Tryout TKA | ${pageName}`
    } else {
      document.title = 'Tryout TKA — SD Negeri 2 Karangtengah'
    }

    return () => {
      document.title = originalTitle
    }
  }, [pageName])
}

export default usePageTitle
