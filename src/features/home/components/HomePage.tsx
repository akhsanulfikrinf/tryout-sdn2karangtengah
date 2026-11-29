import { useState, useEffect } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { useAuthStore } from '@/stores/authStore'
import { usePageTitle } from '@/hooks'
import toast from 'react-hot-toast'
import GridPattern from '@/components/ui/grid-pattern'
import ThemeToggle from '@/components/ThemeToggle'
import {
  HiOutlineArrowRightOnRectangle,
  HiOutlineClipboardDocumentList,
  HiOutlineTrophy,
  HiOutlineUser,
  HiOutlinePlay,
  HiOutlineCheckCircle,
  HiOutlineArrowRight,
} from 'react-icons/hi2'

export default function HomePage() {
  usePageTitle('Beranda')
  const navigate = useNavigate()
  const { user, profile, logout } = useAuthStore()
  
  const [tryouts, setTryouts] = useState<any[]>([])
  const [rankings, setRankings] = useState<any[]>([])
  const [isLoadingData, setIsLoadingData] = useState(true)

  const isTeacher = profile?.role === 'teacher'
  const displayName = profile?.full_name || user?.email?.split('@')[0] || 'Siswa'

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setIsLoadingData(false)
      return
    }

    const fetchData = async (isBackground = false) => {
      if (!isBackground) {
        setIsLoadingData(true)
      }
      try {
        // Fetch global rankings (Dense Rank: skor sama dapat nomor peringkat sama, misal 1, 1, 2)
        const { data: rankData } = await supabase
          .from('global_rankings')
          .select('*, profiles(full_name)')
          .order('total_score', { ascending: false })
          .limit(10)
        if (rankData) {
          let currentRank = 1
          const denseRanked = rankData.map((r: any, idx: number) => {
            if (
              idx > 0 &&
              Number(Number(r.total_score || 0).toFixed(2)) <
                Number(Number(rankData[idx - 1].total_score || 0).toFixed(2))
            ) {
              currentRank += 1
            }
            return { ...r, rank_position: currentRank }
          })
          setRankings(denseRanked)
        }

        // Fetch all tryouts (baik aktif maupun nonaktif tetap tampil di UI siswa)
        const { data: allTryouts } = await supabase
          .from('tryouts')
          .select(`
            id,
            title,
            is_active,
            tryout_subtests (
              id,
              duration_minutes,
              total_questions,
              subjects (
                name,
                code
              )
            )
          `)
          .order('is_active', { ascending: false })
          .order('created_at', { ascending: false })

        if (allTryouts) {
          // Ambil sesi untuk masing-masing tryout
          const tryoutIds = allTryouts.map((t: any) => t.id)
          
          let sessionsMap: Record<string, any> = {}
          if (tryoutIds.length > 0) {
            const { data: sessions } = await supabase
              .from('tryout_sessions')
              .select('*')
              .in('tryout_id', tryoutIds)
              .eq('status', 'active')
            
            if (sessions) {
              sessions.forEach((s: any) => {
                sessionsMap[s.tryout_id] = s
              })
            }
          }

          // Fetch student attempts
          const { data: attempts } = await supabase
            .from('tryout_attempts')
            .select('*')
            .eq('student_id', user?.id || '')

          const formattedTryouts = allTryouts.map((tryout: any) => {
            const session = sessionsMap[tryout.id]
            const matchAttempt = attempts?.find((att: any) => att.session_id === session?.id)
            return {
              id: tryout.id,
              title: tryout.title,
              is_active: Boolean(tryout.is_active),
              subtests: (tryout.tryout_subtests || []).map((sub: any) => ({
                id: sub.id,
                subject: sub.subjects,
                duration_minutes: sub.duration_minutes,
                total_questions: sub.total_questions,
              })),
              session: session ? {
                id: session.id,
                status: session.status,
              } : null,
              attempt: matchAttempt || null,
            }
          }).filter((t: any) => !t.is_active || t.session !== null)
          
          setTryouts(formattedTryouts)
        }
      } catch (err) {
        console.error('Error fetching homepage data:', err)
      } finally {
        setIsLoadingData(false)
      }
    }

    fetchData()

    let lastFetch = Date.now()
    const handleRecheck = () => {
      const now = Date.now()
      if (now - lastFetch > 10000 && document.visibilityState === 'visible') {
        lastFetch = now
        fetchData(true)
      }
    }
    window.addEventListener('focus', handleRecheck)
    document.addEventListener('visibilitychange', handleRecheck)
    return () => {
      window.removeEventListener('focus', handleRecheck)
      document.removeEventListener('visibilitychange', handleRecheck)
    }
  }, [user?.id])

  const handleLogout = async () => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut()
    }
    logout()
    toast.success('Berhasil keluar')
    navigate({ to: '/login' })
  }

  return (
    <div className="relative min-h-screen bg-slate-50 dark:bg-slate-950 pb-12 transition-all overflow-hidden text-slate-800 dark:text-slate-100">
      <GridPattern width={40} height={40} className="opacity-15 dark:opacity-[0.04] stroke-slate-300/40 dark:stroke-slate-800" />
      {/* Header */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200/60 dark:border-slate-800/80 shadow-sm relative overflow-hidden">
        <div className="max-w-6xl mx-auto px-4 py-4 sm:py-6 relative z-10">
          <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
            {/* School Logo & Branding */}
            <div className="flex items-center gap-3.5 text-left w-full sm:w-auto">
              <div className="w-12 h-12 sm:w-14 sm:h-14 bg-slate-50 dark:bg-slate-800 rounded-2xl flex items-center justify-center border border-slate-200/60 dark:border-slate-700 shadow-sm overflow-hidden p-1 shrink-0">
                <img src="/logo.png" className="w-full h-full object-contain" alt="Logo SD Negeri 2 Karangtengah" />
              </div>
              <div className="min-w-0">
                <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider">
                  SD Negeri 2 Karangtengah
                </span>
                <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-slate-800 dark:text-slate-100 mt-1 truncate">
                  Tryout TKA Online
                </h1>
                <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5 truncate">
                  Tes Kemampuan Akademik &bull; Evaluasi Akhir Sekolah Dasar
                </p>
              </div>
            </div>

            {/* Controls: Theme Toggle & Profile Info */}
            <div className="flex items-center justify-between sm:justify-end gap-2.5 w-full sm:w-auto">
              <ThemeToggle showLabel />

              <div className="flex items-center gap-2.5 bg-white dark:bg-slate-800/90 p-2 sm:p-2.5 rounded-2xl border border-slate-200/60 dark:border-slate-700/80 shadow-sm">
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0">
                  <HiOutlineUser className="w-4 h-4" />
                </div>
                <div className="text-right max-w-[120px] sm:max-w-[160px]">
                  <h3 className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 truncate">{displayName}</h3>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium block">
                    {profile?.role === 'teacher' ? 'Guru' : 'Siswa'}
                  </span>
                </div>
                <div className="h-6 w-px bg-slate-200 dark:bg-slate-700 mx-0.5" />
                <button
                  onClick={handleLogout}
                  className="p-1.5 sm:p-2 bg-red-600 hover:bg-red-700 dark:bg-red-700 dark:hover:bg-red-600 text-white rounded-xl transition-all duration-200 cursor-pointer shadow-sm shrink-0"
                  title="Keluar"
                >
                  <HiOutlineArrowRightOnRectangle className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 mt-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Left Column: Info & Admin */}
        <div className="lg:col-span-1 space-y-6">

          {/* Teacher Admin Dashboard Link */}
          {isTeacher && (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-sm border border-slate-200/60 dark:border-slate-800 relative overflow-hidden group">
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-2">
                Menu Pengajar
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 leading-relaxed">
                Akses panel admin untuk mengelola bank soal, melihat hasil tryout siswa, membuat akun peserta, dan mengekspor dokumen.
              </p>
              <button
                onClick={() => navigate({ to: '/admin' })}
                className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white font-bold rounded-2xl transition-all duration-200 flex items-center justify-center gap-2 shadow-sm cursor-pointer active:scale-95"
              >
                <span>Masuk Panel Admin</span>
                <HiOutlineArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Quick Info Box */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200/60 dark:border-slate-800 shadow-sm">
            <h4 className="text-xs font-extrabold text-slate-800 dark:text-slate-100 uppercase tracking-wider mb-3">
              Petunjuk Pengerjaan Ujian
            </h4>
            <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-2.5 list-decimal list-inside leading-relaxed">
              <li>
                <strong>Berdoa terlebih dahulu</strong> sebelum mulai dan pastikan internetmu lancar.
              </li>
              <li>
                <strong>Pilih ujian yang aktif</strong>, lalu kerjakan pelajaran satu per satu sampai selesai.
              </li>
              <li>
                <strong>Jawab semua soal yang ada.</strong> Jawaban salah tidak mengurangi nilai, jadi jangan biarkan ada soal yang kosong.
              </li>
              <li>
                <strong>Gunakan tombol Ragu-ragu</strong> (warna kuning) jika ada soal yang ingin kamu cek lagi nanti.
              </li>
              <li>
                <strong>Kerjakan dengan jujur.</strong> Dilarang membuka Google, AI, atau pindah ke aplikasi lain saat sedang ujian.
              </li>
              <li>
                <strong>Jangan keluar dari layar ujian.</strong> Kalau kamu keluar layar selama <strong>8 detik</strong> lebih dari <strong>3 kali</strong>, ujianmu akan langsung dikumpulkan otomatis.
              </li>
            </ol>
          </div>
        </div>

        {/* Right Columns: Active Tryouts & Global Rankings */}
        <div className="lg:col-span-2 space-y-8">
          
          {/* Active Tryouts Section */}
          <section className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200/60 dark:border-slate-800">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <HiOutlineClipboardDocumentList className="w-6 h-6 text-blue-700 dark:text-blue-300" />
                Daftar Tryout Aktif
              </h2>
              {isLoadingData && (
                <div className="w-5 h-5 border-2 border-blue-600 dark:border-blue-500 border-t-transparent rounded-full animate-spin" />
              )}
            </div>

            {tryouts.length === 0 ? (
              <div className="text-center py-12 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                <p className="text-sm font-semibold text-slate-500 dark:text-slate-400 mt-2">Tidak ada tryout aktif saat ini</p>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">Tunggu instruksi lebih lanjut dari guru pengawas.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {tryouts.map((to) => {
                  const isCompleted = to.attempt?.status === 'completed'
                  const isActive = Boolean(to.is_active)

                  return (
                    <div
                      key={to.id}
                      className={`group border border-slate-200/60 dark:border-slate-800 rounded-2xl p-5 transition-all duration-300 flex flex-col justify-between bg-white dark:bg-slate-900 ${
                        isActive
                          ? 'hover:border-blue-400 dark:hover:border-blue-600 hover:shadow-md'
                          : 'opacity-85'
                      }`}
                    >
                      <div>
                        <div className="flex justify-between items-start gap-2 mb-3">
                          <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm group-hover:text-blue-700 dark:group-hover:text-blue-300 transition-colors leading-tight">
                            {to.title}
                          </h3>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {isCompleted && (
                              <span className="bg-emerald-100 dark:bg-emerald-700 text-emerald-800 dark:text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full shrink-0 uppercase tracking-wider shadow-xs">
                                Selesai
                              </span>
                            )}
                            {isActive ? (
                              !isCompleted && (
                                <span className="bg-blue-100 dark:bg-blue-700 text-blue-800 dark:text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full shrink-0 uppercase tracking-wider shadow-xs">
                                  Aktif
                                </span>
                              )
                            ) : (
                              <span className="bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold px-2.5 py-0.5 rounded-full shrink-0 uppercase tracking-wider shadow-xs">
                                Nonaktif
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Subject Details */}
                        <div className="space-y-2 mb-4 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-100 dark:border-slate-700">
                          {to.subtests.map((sub: any, idx: number) => (
                            <div key={idx} className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300">
                              <span className="font-medium">{sub.subject.name}</span>
                              <span className="text-slate-500 dark:text-slate-400 font-mono">
                                {sub.total_questions} soal &bull; {sub.duration_minutes}m
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Card Action */}
                      <div className="mt-2 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end min-h-[42px]">
                        {isCompleted ? (
                          <button
                            onClick={() => navigate({ to: `/results/${to.attempt.id}` })}
                            className="py-2 px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-all duration-200 flex items-center gap-1.5 cursor-pointer shadow-xs"
                          >
                            <HiOutlineCheckCircle className="w-4 h-4" />
                            <span>Lihat Hasil</span>
                          </button>
                        ) : isActive && to.session ? (
                          <button
                            onClick={() => navigate({ to: `/tryout/${to.session.id}` })}
                            className="py-2 px-4 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs font-bold rounded-xl transition-all duration-200 flex items-center gap-1 cursor-pointer hover:shadow-md active:scale-95"
                          >
                            <HiOutlinePlay className="w-3.5 h-3.5" />
                            <span>Kerjakan</span>
                            <HiOutlineArrowRight className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 italic">
                            Ujian Ditutup
                          </span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          {/* Global Leaderboard Section */}
          <section className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200/60 dark:border-slate-800">
            <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-5">
              <HiOutlineTrophy className="w-6 h-6 text-amber-500" />
              Peringkat Keseluruhan
            </h2>

            {rankings.length === 0 ? (
              <div className="text-center py-8 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">Belum ada data peringkat</p>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">Peringkat akan muncul setelah peserta menyelesaikan tryout.</p>
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-2xl">
                <table className="w-full text-left text-sm border-collapse min-w-[500px]">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-800">
                      <th className="py-3 px-4 font-bold text-slate-600 dark:text-slate-300 text-xs uppercase tracking-wider text-center w-16">Rank</th>
                      <th className="py-3 px-4 font-bold text-slate-600 dark:text-slate-300 text-xs uppercase tracking-wider">Nama Peserta</th>
                      <th className="py-3 px-4 font-bold text-slate-600 dark:text-slate-300 text-xs uppercase tracking-wider text-center w-24">Tryout</th>
                      <th className="py-3 px-4 font-bold text-slate-600 dark:text-slate-300 text-xs uppercase tracking-wider text-right w-24">Total Skor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {rankings.map((rank, index) => {
                      return (
                        <tr key={index} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="py-3.5 px-4 text-center font-bold font-mono">
                            <span className="text-slate-500 dark:text-slate-400 text-sm">{rank.rank_position}</span>
                          </td>
                          <td className="py-3.5 px-4 font-bold text-slate-800 dark:text-slate-100">
                            {rank.profiles?.full_name || 'Tanpa Nama'}
                            {user?.id === rank.student_id && (
                              <span className="ml-2 bg-blue-600 dark:bg-blue-700 text-white text-[9px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider shadow-xs">
                                Anda
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-center text-slate-600 dark:text-slate-300 font-mono text-xs">
                            {rank.total_tryouts_joined}
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-blue-700 dark:text-blue-300 font-mono">
                            {Number(rank.total_score || 0).toFixed(1)}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-[10px] text-slate-400 dark:text-slate-500 text-center mt-4">
              Peringkat keseluruhan dihitung secara akumulatif berdasarkan total skor seluruh sesi tryout yang aktif.
            </p>
          </section>
        </div>
      </main>
    </div>
  )
}
