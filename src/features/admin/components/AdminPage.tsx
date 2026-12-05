import { useState, useEffect } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { useAuthStore } from '@/stores/authStore'
import toast from 'react-hot-toast'
import GridPattern from '@/components/ui/grid-pattern'
import ThemeToggle from '@/components/ThemeToggle'
import { usePageTitle } from '@/hooks'
import {
  HiOutlineClipboardDocumentList,
  HiOutlineBookOpen,
  HiOutlineUsers,
  HiOutlinePresentationChartBar,
  HiOutlineArrowRightOnRectangle,
  HiOutlineQuestionMarkCircle,
} from 'react-icons/hi2'

import TryoutManager from './TryoutManager'
import QuestionBank from './QuestionBank'
import StudentManager from './StudentManager'
import SessionResults from './SessionResults'
import AdminGuideModal, { type GuideSectionId } from './AdminGuideModal'

type AdminTab = 'tryouts' | 'questions' | 'students' | 'sessions'

export default function AdminPage() {
  usePageTitle('Panel Guru')
  const navigate = useNavigate()
  const { user, profile, logout } = useAuthStore()
  const [activeTab, setActiveTab] = useState<AdminTab>('tryouts')
  const [isGuideOpen, setIsGuideOpen] = useState(false)
  const [guideSection, setGuideSection] = useState<GuideSectionId>('tryouts')

  const handleOpenGuide = (section?: GuideSectionId) => {
    setGuideSection(section || (activeTab as GuideSectionId) || 'tryouts')
    setIsGuideOpen(true)
  }

  // Route guard: only teachers can access admin panel
  useEffect(() => {
    if (profile && profile.role !== 'teacher') {
      toast.error('Anda tidak memiliki akses ke halaman Guru / Admin')
      navigate({ to: '/' })
    }
  }, [profile, navigate])

  const handleLogout = async () => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut()
    }
    logout()
    toast.success('Berhasil keluar')
    navigate({ to: '/login' })
  }

  const teacherName = profile?.full_name || user?.email?.split('@')[0] || 'Guru'

  const tabItems = [
    { id: 'tryouts' as AdminTab, label: 'Kelola Tryout', icon: HiOutlineClipboardDocumentList },
    { id: 'questions' as AdminTab, label: 'Bank Soal', icon: HiOutlineBookOpen },
    { id: 'students' as AdminTab, label: 'Kelola Siswa', icon: HiOutlineUsers },
    { id: 'sessions' as AdminTab, label: 'Hasil & Peringkat', icon: HiOutlinePresentationChartBar },
  ]

  return (
    <div className="relative min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col md:flex-row transition-all overflow-x-clip text-slate-800 dark:text-slate-100">
      <GridPattern width={40} height={40} className="opacity-15 dark:opacity-[0.04] stroke-slate-300/40 dark:stroke-slate-800" />

      {/* Mobile Top Header (<md) */}
      <header className="md:hidden bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 p-4 shrink-0 z-20">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shadow-sm overflow-hidden p-1 shrink-0">
              <img src="/logo.png" className="w-full h-full object-contain" alt="Logo" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xs font-black text-slate-800 dark:text-slate-100 tracking-tight uppercase leading-none truncate">
                Panel Guru
              </h1>
              <span className="text-[10px] text-slate-400 truncate block mt-0.5">{teacherName}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Mobile Help Button */}
            <button
              onClick={() => handleOpenGuide(activeTab as GuideSectionId)}
              className="py-1.5 px-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1 border border-slate-200 dark:border-slate-700"
              title="Buku Panduan & Petunjuk Guru"
            >
              <HiOutlineQuestionMarkCircle className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" />
              <span className="text-[11px] font-extrabold">Bantuan</span>
            </button>

            <ThemeToggle />

            <button
              onClick={handleLogout}
              className="p-2 bg-red-600 hover:bg-red-700 dark:bg-red-700 dark:hover:bg-red-600 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
              title="Keluar Sesi"
            >
              <HiOutlineArrowRightOnRectangle className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mobile Horizontal Scrollable Tab Bar */}
        <div className="flex overflow-x-auto gap-2 pb-1 pt-1 no-scrollbar -mx-1 px-1">
          {tabItems.map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`py-2 px-3.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-blue-600 dark:bg-blue-700 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">{tab.label}</span>
              </button>
            )
          })}
        </div>
      </header>

      {/* Desktop Sidebar Navigation (>=md) */}
      <aside className="hidden md:flex md:sticky md:top-0 md:h-screen w-64 bg-white dark:bg-slate-900 border-r border-slate-200/80 dark:border-slate-800 shrink-0 p-6 flex-col justify-between z-20 overflow-y-auto">
        <div>
          {/* School Logo & Title */}
          <div className="flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shadow-sm overflow-hidden p-1 shrink-0">
              <img src="/logo.png" className="w-full h-full object-contain" alt="Logo SD Negeri 2 Karangtengah" />
            </div>
            <div>
              <span className="text-[9px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded font-black uppercase tracking-wider">
                SDN 2 Karangtengah
              </span>
              <h1 className="text-sm font-black text-slate-800 dark:text-slate-100 tracking-tight uppercase leading-none mt-1">
                Panel Guru
              </h1>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-1.5">
            {tabItems.map((tab) => {
              const Icon = tab.icon
              const isActive = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full py-3 px-4 rounded-2xl font-bold text-xs flex items-center gap-3 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-blue-600 dark:bg-blue-700 text-white shadow-sm font-extrabold'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              )
            })}
          </nav>

          {/* Desktop Guide Button Card */}
          <button
            type="button"
            onClick={() => handleOpenGuide(activeTab as GuideSectionId)}
            className="w-full mt-6 p-3.5 rounded-2xl font-bold text-xs flex items-center gap-3 transition-all cursor-pointer bg-slate-100/90 hover:bg-slate-200/90 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700 shadow-xs group"
          >
            <div className="w-8 h-8 rounded-xl bg-blue-600 dark:bg-blue-700 text-white flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
              <HiOutlineQuestionMarkCircle className="w-5 h-5" />
            </div>
            <div className="text-left min-w-0 flex-1">
              <span className="block font-black text-xs leading-tight">Panduan Guru</span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium block truncate mt-0.5">
                Petunjuk & Tangkapan Layar
              </span>
            </div>
          </button>
        </div>

        {/* User Identity, ThemeToggle, & Logout */}
        <div className="pt-6 border-t border-slate-100 dark:border-slate-800 mt-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="min-w-0 pr-2">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Masuk Sebagai
              </span>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                {teacherName}
              </p>
            </div>
            <span className="text-[10px] bg-emerald-100 dark:bg-emerald-700 text-emerald-800 dark:text-white px-2.5 py-0.5 rounded-full font-bold uppercase shadow-xs">
              Guru
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">Tema:</span>
            <ThemeToggle showLabel />
          </div>

          <button
            onClick={handleLogout}
            className="w-full py-2.5 px-3 bg-red-600 hover:bg-red-700 dark:bg-red-700 dark:hover:bg-red-600 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-xs"
          >
            <HiOutlineArrowRightOnRectangle className="w-4 h-4" />
            <span>Keluar Sesi</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 md:p-8 lg:p-10 z-10">
        <div className="max-w-5xl w-full mx-auto">
          <div className={activeTab === 'tryouts' ? 'block' : 'hidden'}>
            <TryoutManager onOpenGuide={() => handleOpenGuide('tryouts')} />
          </div>
          <div className={activeTab === 'questions' ? 'block' : 'hidden'}>
            <QuestionBank onOpenGuide={() => handleOpenGuide('questions')} />
          </div>
          <div className={activeTab === 'students' ? 'block' : 'hidden'}>
            <StudentManager onOpenGuide={() => handleOpenGuide('students')} />
          </div>
          <div className={activeTab === 'sessions' ? 'block' : 'hidden'}>
            <SessionResults onOpenGuide={() => handleOpenGuide('sessions')} />
          </div>
        </div>
      </main>

      {/* Help Guide Modal */}
      <AdminGuideModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
        initialSection={guideSection}
      />
    </div>
  )
}
