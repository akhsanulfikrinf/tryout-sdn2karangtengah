import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import toast from 'react-hot-toast'
import {
  HiOutlineEnvelope,
  HiOutlineLockClosed,
  HiOutlineEye,
  HiOutlineEyeSlash,
  HiOutlineUser,
} from 'react-icons/hi2'
import GridPattern from '@/components/ui/grid-pattern'
import ThemeToggle from '@/components/ThemeToggle'
import { usePageTitle } from '@/hooks'

type LoginTab = 'student' | 'teacher'

export default function LoginPage() {
  usePageTitle('Masuk')
  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState<LoginTab>('student')
  const [studentName, setStudentName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (activeTab === 'student') {
      const cleanedName = studentName.trim()
      if (!cleanedName || !password.trim()) {
        setError('Mohon isi nama lengkap dan kata sandi.')
        return
      }
      if (!/[a-zA-Z]{2,}/.test(cleanedName) || /[<>{};=\\/]/.test(cleanedName)) {
        setError('Format nama lengkap siswa tidak valid. Gunakan nama sesuai yang didaftarkan guru.')
        return
      }
    } else {
      const cleanedEmail = email.trim()
      if (!cleanedEmail || !password.trim()) {
        setError('Mohon isi email dan password.')
        return
      }
      if (!EMAIL_REGEX.test(cleanedEmail)) {
        setError('Format email guru tidak valid. Contoh: guru@sekolah.sch.id')
        return
      }
    }

    if (!isSupabaseConfigured) {
      setError('Supabase belum dikonfigurasi. Silakan atur file .env terlebih dahulu.')
      return
    }

    setIsLoading(true)

    try {
      let loginEmail = email.trim()

      if (activeTab === 'student') {
        const rawName = studentName.trim()
        
        // Coba lookup email siswa via RPC (case-insensitive & toleran variasi spasi)
        const { data: resolvedEmail, error: rpcErr } = await supabase.rpc(
          'get_student_login_identifier',
          { p_full_name: rawName }
        )

        if (!rpcErr && resolvedEmail) {
          loginEmail = resolvedEmail
        } else {
          // Fallback format jika RPC belum dibuat
          const slug = rawName
            .toLowerCase()
            .replace(/\s+/g, '.')
            .replace(/[^a-z0-9.]/g, '')
          loginEmail = `${slug}@siswa.sdn2karangtengah.sch.id`
        }
      }

      const { error: authError } = await supabase.auth.signInWithPassword({
        email: loginEmail,
        password: password.trim(),
      })

      if (authError) {
        if (activeTab === 'student') {
          setError('Nama lengkap atau kata sandi tidak cocok. Silakan tanyakan ke guru.')
        } else {
          setError('Email atau password salah. Silakan coba lagi.')
        }
        return
      }

      // Verifikasi peran akun dan status aktif agar tidak terjadi login lintas-tab / akun nonaktif
      const { data: { session } } = await supabase.auth.getSession()
      if (session?.user) {
        const { data: profileData } = await supabase
          .from('profiles')
          .select('role, is_active')
          .eq('id', session.user.id)
          .single()

        if (profileData?.is_active === false) {
          await supabase.auth.signOut()
          setError('Akun Anda sedang dinonaktifkan. Silakan hubungi guru.')
          return
        }

        if (activeTab === 'teacher' && profileData?.role !== 'teacher') {
          await supabase.auth.signOut()
          setError('Akun ini bukan akun guru. Silakan masuk melalui tab Siswa.')
          return
        }

        if (activeTab === 'student' && profileData?.role !== 'student') {
          await supabase.auth.signOut()
          setError('Akun ini bukan akun siswa. Silakan masuk melalui tab Guru.')
          return
        }

        toast.success('Berhasil masuk!')

        if (profileData?.role === 'teacher') {
          navigate({ to: '/admin' })
          return
        }
      } else {
        toast.success('Berhasil masuk!')
      }
      navigate({ to: '/' })
    } catch {
      setError('Terjadi kesalahan. Silakan coba lagi.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4 relative overflow-hidden transition-colors duration-200">
      {/* Theme Toggle Top Right */}
      <div className="absolute top-4 right-4 z-20">
        <ThemeToggle showLabel />
      </div>

      {/* Grid Background */}
      <GridPattern className="opacity-15 dark:opacity-[0.04] stroke-slate-300/40 dark:stroke-slate-800" width={40} height={40} />

      {/* Login Card */}
      <div className="relative w-full max-w-md z-10 py-6">
        {/* Logo & Title */}
        <div className="text-center mb-6 sm:mb-8">
          <div className="inline-flex items-center justify-center w-18 h-18 sm:w-20 sm:h-20 rounded-2xl mb-3 sm:mb-4 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 shadow-sm overflow-hidden p-1.5">
            <img src="/logo.png" className="w-full h-full object-contain" alt="Logo SD Negeri 2 Karangtengah" />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-800 dark:text-slate-100 mb-1 tracking-tight">
            Tryout TKA
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm font-medium">
            SD Negeri 2 Karangtengah
          </p>
        </div>

        {/* Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-3xl p-5 sm:p-8 shadow-sm">
          {/* Tabs */}
          <div className="flex rounded-2xl p-1.5 mb-6 bg-slate-100 dark:bg-slate-800/60">
            <button
              type="button"
              onClick={() => { setActiveTab('student'); setError(''); }}
              className={`flex-1 py-2.5 px-4 rounded-xl text-sm font-bold transition-all duration-200 cursor-pointer ${
                activeTab === 'student'
                  ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
            >
              Siswa
            </button>
            <button
              type="button"
              onClick={() => { setActiveTab('teacher'); setError(''); }}
              className={`flex-1 py-2.5 px-4 rounded-xl text-sm font-bold transition-all duration-200 cursor-pointer ${
                activeTab === 'teacher'
                  ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
            >
              Guru
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleLogin} noValidate className="space-y-4 sm:space-y-5">
            {activeTab === 'student' ? (
              /* Nama Lengkap Siswa */
              <div>
                <label htmlFor="studentName" className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">
                  Nama Lengkap Siswa
                </label>
                <div className="relative">
                  <HiOutlineUser className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 dark:text-slate-500" />
                  <input
                    id="studentName"
                    type="text"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="Contoh: Budi Santoso"
                    className="w-full pl-11 pr-4 py-3 sm:py-3.5 bg-slate-50/50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-800 dark:text-slate-100 text-sm transition-all duration-200 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 focus:ring-4 focus:ring-blue-600/10 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                    autoComplete="name"
                    disabled={isLoading}
                  />
                </div>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1.5 leading-normal">
                  Huruf besar/kecil tidak berpengaruh. Masukkan nama sesuai yang didaftarkan guru.
                </p>
              </div>
            ) : (
              /* Email Guru */
              <div>
                <label htmlFor="email" className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">
                  Email Guru
                </label>
                <div className="relative">
                  <HiOutlineEnvelope className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 dark:text-slate-500" />
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email guru"
                    className="w-full pl-11 pr-4 py-3 sm:py-3.5 bg-slate-50/50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-800 dark:text-slate-100 text-sm transition-all duration-200 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 focus:ring-4 focus:ring-blue-600/10 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                    autoComplete="email"
                    disabled={isLoading}
                  />
                </div>
              </div>
            )}

            {/* Password */}
            <div>
              <label htmlFor="password" className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">
                {activeTab === 'student' ? 'Kata Sandi' : 'Password'}
              </label>
              <div className="relative">
                <HiOutlineLockClosed className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 dark:text-slate-500" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
                  className="w-full pl-11 pr-12 py-3 sm:py-3.5 bg-slate-50/50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-800 dark:text-slate-100 text-sm transition-all duration-200 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 focus:ring-4 focus:ring-blue-600/10 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                  autoComplete="current-password"
                  disabled={isLoading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors cursor-pointer"
                  tabIndex={-1}
                >
                  {showPassword ? (
                    <HiOutlineEyeSlash className="w-5 h-5" />
                  ) : (
                    <HiOutlineEye className="w-5 h-5" />
                  )}
                </button>
              </div>
            </div>

            {/* Error */}
            {error && (
              <div
                role="alert"
                className="bg-red-100 dark:bg-red-700 text-red-800 dark:text-white px-4 py-3 rounded-2xl text-xs sm:text-sm font-semibold border border-red-200 dark:border-transparent"
              >
                {error}
              </div>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3.5 px-4 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 disabled:bg-blue-300 dark:disabled:bg-blue-900/50 text-white font-bold rounded-2xl transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer shadow-sm active:scale-[0.98] text-sm"
            >
              {isLoading ? (
                <>
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Memproses...</span>
                </>
              ) : (
                <span>Masuk Ke Tryout</span>
              )}
            </button>
          </form>
        </div>

        {/* Footer */}
        <p className="text-center text-slate-400 dark:text-slate-500 text-xs mt-6 font-medium">
          &copy; {new Date().getFullYear()} SD Negeri 2 Karangtengah
        </p>
      </div>
    </div>
  )
}
