import { useNavigate } from '@tanstack/react-router'
import {
  HiOutlineWrenchScrewdriver,
  HiOutlineExclamationTriangle,
  HiOutlineQuestionMarkCircle,
  HiOutlineArrowPath,
  HiOutlineArrowLeft,
} from 'react-icons/hi2'
import GridPattern from '@/components/ui/grid-pattern'
import { usePageTitle } from '@/hooks'

interface MaintenancePageProps {
  type?: 'maintenance' | 'error' | 'not-found'
  title?: string
  message?: string
  errorMsg?: string
  resetErrorBoundary?: () => void
}

export default function MaintenancePage({
  type = 'error',
  title,
  message,
  errorMsg,
  resetErrorBoundary,
}: MaintenancePageProps) {
  const pageTitle = type === 'maintenance' ? 'Pemeliharaan Sistem' : type === 'not-found' ? 'Halaman Tidak Ditemukan' : 'Kesalahan Sistem'
  usePageTitle(pageTitle)
  const navigate = useNavigate()

  // Determine icon & colors based on type
  const config = {
    maintenance: {
      icon: <HiOutlineWrenchScrewdriver className="w-10 h-10 text-blue-700 dark:text-white" />,
      iconBg: 'bg-blue-100 dark:bg-blue-700 border border-blue-200 dark:border-transparent',
      title: title || 'Pemeliharaan Sistem',
      message: message || 'Layanan Tryout TKA sedang dalam pemeliharaan terjadwal untuk meningkatkan kualitas sistem. Mohon coba beberapa saat lagi.',
      showHome: false,
    },
    'not-found': {
      icon: <HiOutlineQuestionMarkCircle className="w-10 h-10 text-slate-500 dark:text-slate-400" />,
      iconBg: 'bg-slate-100 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700',
      title: title || 'Halaman Tidak Ditemukan',
      message: message || 'Maaf, halaman yang Anda cari tidak dapat ditemukan atau telah dipindahkan.',
      showHome: true,
    },
    error: {
      icon: <HiOutlineExclamationTriangle className="w-10 h-10 text-red-700 dark:text-white" />,
      iconBg: 'bg-red-100 dark:bg-red-700 border border-red-200 dark:border-transparent',
      title: title || 'Terjadi Kesalahan Sistem',
      message: message || 'Terjadi masalah saat memproses data. Tim teknis kami telah diberitahu.',
      showHome: true,
    },
  }[type]

  const handleReload = () => {
    if (resetErrorBoundary) {
      resetErrorBoundary()
    } else {
      window.location.reload()
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4 relative overflow-hidden transition-colors">
      {/* Grid Background */}
      <GridPattern className="opacity-15 dark:opacity-[0.04] stroke-slate-300/40 dark:stroke-slate-800" width={40} height={40} />

      <div className="relative w-full max-w-md z-10 text-center">
        {/* Branding School */}
        <div className="inline-flex items-center gap-2 mb-8 bg-white dark:bg-slate-900 py-2 px-4 rounded-full border border-slate-200/60 dark:border-slate-800 shadow-sm">
          <img src="/logo.png" className="w-5 h-5 object-contain" alt="Logo" />
          <span className="text-[10px] font-black text-slate-700 dark:text-slate-200 tracking-wider uppercase">
            SD Negeri 2 Karangtengah
          </span>
        </div>

        {/* Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-3xl p-8 shadow-sm">
          {/* Status Icon */}
          <div className="inline-flex items-center justify-center mb-6">
            <div className={`p-4 rounded-2xl ${config.iconBg}`}>
              {config.icon}
            </div>
          </div>

          <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100 mb-3 tracking-tight">
            {config.title}
          </h1>
          
          <p className="text-slate-500 dark:text-slate-400 text-sm leading-relaxed mb-6 font-medium">
            {config.message}
          </p>

          {/* Error Message Stack (Only for dev/error debugging if provided) */}
          {errorMsg && (
            <div className="mb-6 p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl text-left max-h-32 overflow-y-auto">
              <span className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-1">Detail Error:</span>
              <code className="text-xs text-red-600 dark:text-red-400 font-mono break-all leading-normal">{errorMsg}</code>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              onClick={handleReload}
              className="py-3 px-5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-2xl flex items-center justify-center gap-2 cursor-pointer shadow-sm active:scale-95 transition-all"
            >
              <HiOutlineArrowPath className="w-4 h-4" />
              <span>Muat Ulang Halaman</span>
            </button>

            {config.showHome && (
              <button
                onClick={() => navigate({ to: '/' })}
                className="py-3 px-5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs rounded-2xl flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-95"
              >
                <HiOutlineArrowLeft className="w-4 h-4" />
                <span>Kembali ke Beranda</span>
              </button>
            )}
          </div>
        </div>

        {/* Footer */}
        <p className="text-center text-slate-400 dark:text-slate-500 text-xs mt-8 font-medium">
          &copy; {new Date().getFullYear()} SD Negeri 2 Karangtengah
        </p>
      </div>
    </div>
  )
}
