import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const rawSupabaseUrl = import.meta.env.VITE_SUPABASE_URL ?? ''
const rawSupabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''

const stripQuotesAndWhitespace = (str: string) => {
  return str.replace(/^['"]|['"]$/g, '').trim()
}

const supabaseUrl = stripQuotesAndWhitespace(rawSupabaseUrl)
const supabaseAnonKey = stripQuotesAndWhitespace(rawSupabaseAnonKey)

const isValidUrl = (url: string) => {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export const isSupabaseConfigured = !!(
  supabaseUrl &&
  supabaseAnonKey &&
  supabaseUrl !== 'your_supabase_project_url' &&
  supabaseAnonKey !== 'your_supabase_anon_key' &&
  isValidUrl(supabaseUrl)
)

export const supabase: SupabaseClient = createClient(
  isSupabaseConfigured ? supabaseUrl : 'https://placeholder.supabase.co',
  isSupabaseConfigured ? supabaseAnonKey : 'placeholder-key',
  {
    auth: {
      persistSession: true,
      storageKey: 'tryout-supabase-auth',
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
)

export async function uploadFile(
  bucket: string,
  path: string,
  file: File
): Promise<string> {
  if (!isSupabaseConfigured) throw new Error('Supabase belum dikonfigurasi')

  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, file, {
      cacheControl: '3600',
      upsert: true,
    })

  if (error) throw error

  const { data: urlData } = supabase.storage
    .from(bucket)
    .getPublicUrl(path)

  return urlData.publicUrl
}

export async function deleteFile(bucket: string, path: string): Promise<void> {
  if (!isSupabaseConfigured) throw new Error('Supabase belum dikonfigurasi')

  const { error } = await supabase.storage
    .from(bucket)
    .remove([path])

  if (error) throw error
}

export function getFileUrl(bucket: string, path: string): string {
  const { data } = supabase.storage
    .from(bucket)
    .getPublicUrl(path)

  return data.publicUrl
}
