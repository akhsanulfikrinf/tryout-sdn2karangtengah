import imageCompression from 'browser-image-compression'

const MAX_INPUT_FILE_SIZE_MB = 10 // Mendukung upload file foto asli dari kamera HP hingga 10MB
const TARGET_MAX_SIZE_MB = 0.5    // Target kompresi cerdas: maks 500KB (rata-rata 80-150KB)
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']

export function validateImageFile(file: File): { valid: boolean; error?: string } {
  if (!ALLOWED_TYPES.includes(file.type)) {
    return {
      valid: false,
      error: 'Format file tidak didukung. Gunakan format JPEG, PNG, atau WebP.',
    }
  }

  if (file.size > MAX_INPUT_FILE_SIZE_MB * 1024 * 1024) {
    return {
      valid: false,
      error: `Ukuran file melebihi batas maksimal ${MAX_INPUT_FILE_SIZE_MB}MB. Silakan pilih foto dengan ukuran lebih kecil.`,
    }
  }

  return { valid: true }
}

/**
 * Mengompresi file gambar secara otomatis di browser sebelum diunggah ke Supabase Storage.
 * Menghasilkan resolusi tajam (maks 1280px) dengan ukuran file ringan (hemat kuota & storage).
 */
export async function compressImage(file: File): Promise<File> {
  const options = {
    maxSizeMB: TARGET_MAX_SIZE_MB,
    maxWidthOrHeight: 1280,
    useWebWorker: true,
    fileType: file.type as string,
  }

  try {
    const compressedBlob = await imageCompression(file, options)
    // Buat objek File baru dengan nama file aslinya
    return new File([compressedBlob], file.name, { type: file.type })
  } catch (error) {
    console.warn('Kompresi gambar gagal, menggunakan file asli:', error)
    return file
  }
}

/**
 * Validasi dan kompresi otomatis jika ukuran file > 300KB.
 */
export async function processImage(file: File): Promise<File> {
  const validation = validateImageFile(file)
  if (!validation.valid) {
    throw new Error(validation.error)
  }

  // Kompresi otomatis jika file lebih besar dari 300KB agar loading ujian sangat cepat
  if (file.size > 300 * 1024) {
    return await compressImage(file)
  }

  return file
}

export function generateImageFileName(originalName: string): string {
  const ext = originalName.split('.').pop()?.toLowerCase() || 'jpg'
  const timestamp = Date.now()
  const random = Math.random().toString(36).substring(2, 8)
  return `${timestamp}-${random}.${ext}`
}
