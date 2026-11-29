import { useState, useEffect } from 'react'
import { useNavigate, useParams } from '@tanstack/react-router'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { useAuthStore } from '@/stores/authStore'
import { useQuizStore } from '@/stores/quizStore'
import toast from 'react-hot-toast'
import GridPattern from '@/components/ui/grid-pattern'
import ThemeToggle from '@/components/ThemeToggle'
import { usePageTitle } from '@/hooks'
import {
  HiOutlineClock,
  HiOutlineQuestionMarkCircle,
  HiOutlineArrowLeft,
  HiOutlineChevronRight,
  HiOutlineCheckCircle,
  HiOutlinePlay,
  HiOutlineBookOpen,
  HiOutlineShieldExclamation,
} from 'react-icons/hi2'

export default function TryoutInfoPage() {
  usePageTitle('Informasi Ujian')
  const navigate = useNavigate()
  const { sessionId } = useParams({ from: '/tryout/$sessionId' })
  const { user } = useAuthStore()
  const { initQuiz } = useQuizStore()

  const [isLoading, setIsLoading] = useState(true)
  const [tryout, setTryout] = useState<any>(null)
  const [subtestAttempts, setSubtestAttempts] = useState<Record<string, any>>({})
  const [attemptId, setAttemptId] = useState<string | null>(null)

  useEffect(() => {
    const loadInfo = async () => {
      if (!isSupabaseConfigured) {
        toast.error('Koneksi Supabase belum terkonfigurasi')
        navigate({ to: '/' })
        return
      }

      setIsLoading(true)

      try {
        const { data: sess, error: sessErr } = await supabase
          .from('tryout_sessions')
          .select('*, tryouts(*, tryout_subtests(*, subjects(*)))')
          .eq('id', sessionId)
          .single()

        if (sessErr || !sess) {
          toast.error('Sesi tryout tidak ditemukan')
          navigate({ to: '/' })
          return
        }

        let { data: attempt, error: attemptFetchErr } = await supabase
          .from('tryout_attempts')
          .select('*')
          .eq('session_id', sess.id)
          .eq('student_id', user?.id || '')
          .maybeSingle()

        if (attemptFetchErr) {
          console.warn('Error checking existing attempt:', attemptFetchErr)
        }

        // Jika siswa sudah menyelesaikan ujian ini, arahkan ke halaman hasil meskipun tryout sudah dinonaktifkan
        if (attempt?.status === 'completed') {
          navigate({ to: `/results/${attempt.id}` })
          return
        }

        // Cegah siswa mengerjakan tryout yang sudah dinonaktifkan guru (meskipun halaman belum direfresh)
        if (!sess.tryouts?.is_active) {
          toast.error('Tryout ini sedang dinonaktifkan oleh guru')
          navigate({ to: '/' })
          return
        }

        if (sess.tryouts) {
          const formattedTryout = {
            id: sess.tryouts.id,
            title: sess.tryouts.title,
            subtests: (sess.tryouts.tryout_subtests || []).map((sub: any) => ({
              id: sub.id,
              subject: sub.subjects || { name: 'Mata Uji', code: '' },
              duration_minutes: sub.duration_minutes,
              total_questions: sub.total_questions,
            })),
          }
          setTryout(formattedTryout)
        }

        if (!attempt) {
          const { data: newAttempt, error: createErr } = await supabase
            .from('tryout_attempts')
            .insert({
              session_id: sess.id,
              student_id: user?.id || '',
              status: 'in_progress',
              started_at: new Date().toISOString(),
            })
            .select()
            .single()

          if (createErr) {
            console.error('Error creating tryout attempt:', createErr)
            toast.error('Gagal membuat sesi ujian baru: ' + (createErr.message || ''))
            navigate({ to: '/' })
            return
          }
          attempt = newAttempt
        }

        setAttemptId(attempt.id)

        const { data: subAttempts } = await supabase
          .from('subtest_attempts')
          .select('*')
          .eq('attempt_id', attempt.id)

        if (subAttempts) {
          const map: Record<string, any> = {}
          subAttempts.forEach((sa) => {
            map[sa.subtest_id] = sa
          })
          setSubtestAttempts(map)

          const subs = sess.tryouts?.tryout_subtests || []
          if (subs.length > 0) {
            const allDone = subs.every(
              (sub: any) => map[sub.id]?.status === 'completed' || map[sub.id]?.status === 'timed_out'
            )
            if (allDone && attempt.id) {
              navigate({ to: `/results/${attempt.id}` })
              return
            }
          }
        }
      } catch (err: any) {
        console.error('Error loading tryout info:', err)
        toast.error('Gagal memuat informasi tryout: ' + (err.message || ''))
      } finally {
        setIsLoading(false)
      }
    }

    loadInfo()
  }, [sessionId, user, navigate])

  const handleStartSubtest = async (subtestId: string, index: number) => {
    if (!attemptId || !tryout) return

    const subtest = tryout.subtests[index]
    const subAttempt = subtestAttempts[subtestId]

    if (subAttempt?.status === 'completed' || subAttempt?.status === 'timed_out') {
      toast.error('Subtes ini sudah diselesaikan')
      return
    }

    setIsLoading(true)

    try {
      // Pastikan tryout masih aktif sebelum mengizinkan siswa memulai subtes
      const { data: latestTryout } = await supabase
        .from('tryouts')
        .select('is_active')
        .eq('id', tryout.id)
        .maybeSingle()

      if (!latestTryout?.is_active) {
        toast.error('Tryout ini baru saja dinonaktifkan oleh guru')
        navigate({ to: '/' })
        return
      }

      let currentSubAttempt = subAttempt

      if (!currentSubAttempt) {
        const { data: newSubAttempt, error: createErr } = await supabase
          .from('subtest_attempts')
          .insert({
            attempt_id: attemptId,
            subtest_id: subtestId,
            status: 'in_progress',
            started_at: new Date().toISOString(),
          })
          .select()
          .single()

        if (createErr) {
          console.error('Error creating subtest attempt:', createErr)
          toast.error('Gagal membuat sesi subtes baru: ' + (createErr.message || ''))
          return
        }
        currentSubAttempt = newSubAttempt
      } else if (currentSubAttempt.status === 'not_started') {
        const { data: updatedSubAttempt, error: updateErr } = await supabase
          .from('subtest_attempts')
          .update({
            status: 'in_progress',
            started_at: new Date().toISOString(),
          })
          .eq('id', currentSubAttempt.id)
          .select()
          .single()

        if (updateErr) {
          console.error('Error updating subtest attempt:', updateErr)
        }
        if (updatedSubAttempt) currentSubAttempt = updatedSubAttempt
      }

      const { data: savedAnswers } = await supabase
        .from('student_answers')
        .select('*')
        .eq('subtest_attempt_id', currentSubAttempt.id)

      const existingAnswers: Record<string, string | null> = {}
      const existingDoubts: string[] = []

      if (savedAnswers) {
        savedAnswers.forEach((ans) => {
          if (ans.selected_answer) {
            existingAnswers[ans.question_id] = ans.selected_answer
          }
          if (ans.is_doubted) {
            existingDoubts.push(ans.question_id)
          }
        })
      }

      const localViolations = Number(
        localStorage.getItem(`tryout_violations_${currentSubAttempt.id}`) || 0
      )
      const existingViolationCount = Math.max(
        currentSubAttempt.violation_count || 0,
        localViolations
      )

      initQuiz({
        attemptId: attemptId,
        subtestAttemptId: currentSubAttempt.id,
        subtestIndex: index,
        totalQuestions: subtest.total_questions,
        durationMinutes: subtest.duration_minutes,
        startedAt: currentSubAttempt.started_at,
        existingAnswers,
        existingDoubts,
        existingViolationCount,
      })

      toast.success(`Memulai subtes ${subtest.subject.name}`)
      navigate({ to: `/tryout/${sessionId}/exam` })
    } catch (err) {
      console.error('Error starting subtest:', err)
      toast.error('Gagal memulai subtes')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    if (!tryout || Object.keys(subtestAttempts).length === 0) return

    const allCompleted = tryout.subtests.length > 0 && tryout.subtests.every(
      (sub: any) =>
        subtestAttempts[sub.id]?.status === 'completed' ||
        subtestAttempts[sub.id]?.status === 'timed_out'
    )

    if (allCompleted && attemptId) {
      navigate({ to: `/results/${attemptId}` })
    }
  }, [subtestAttempts, tryout, attemptId, navigate])

  if (isLoading) {
    return (
      <div className="relative min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 overflow-hidden text-slate-800 dark:text-slate-100">
        <GridPattern width={40} height={40} className="opacity-15 dark:opacity-[0.04] stroke-slate-300/40 dark:stroke-slate-800" />
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-slate-200 dark:border-slate-800 border-t-blue-600 dark:border-t-blue-400 rounded-full animate-spin" />
          <p className="text-slate-500 dark:text-slate-400 text-sm font-semibold">Memuat Info Tryout...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="relative min-h-screen bg-slate-50 dark:bg-slate-950 pb-12 overflow-hidden text-slate-800 dark:text-slate-100">
      <GridPattern width={40} height={40} className="opacity-15 dark:opacity-[0.04] stroke-slate-300/40 dark:stroke-slate-800" />
      {/* Small Header */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200/60 dark:border-slate-800 shadow-sm py-4">
        <div className="max-w-4xl mx-auto px-4 flex items-center justify-between">
          <button
            onClick={() => navigate({ to: '/' })}
            className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 font-bold text-xs sm:text-sm cursor-pointer"
          >
            <HiOutlineArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Kembali ke Beranda</span>
            <span className="sm:hidden">Beranda</span>
          </button>
          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <div className="flex items-center gap-2 pl-1 border-l border-slate-200 dark:border-slate-800">
              <img src="/logo.png" className="w-6 h-6 object-contain" alt="Logo" />
              <span className="text-xs font-black text-slate-800 dark:text-slate-100 tracking-tight uppercase hidden sm:inline">
                SD Negeri 2 Karangtengah
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-2xl mx-auto px-4 mt-6 sm:mt-8">
        {/* Banner Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-3xl p-6 sm:p-8 text-slate-800 dark:text-slate-100 shadow-sm relative overflow-hidden mb-6 sm:mb-8">
          <div className="absolute right-0 bottom-0 translate-x-8 translate-y-8 text-slate-100/50 dark:text-slate-800/40 opacity-20 pointer-events-none">
            <HiOutlineBookOpen className="w-48 h-48" />
          </div>
          <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] px-3 py-1 rounded-full font-bold uppercase tracking-wider">
            Detail Sesi Ujian
          </span>
          <h1 className="text-xl sm:text-2xl font-bold mt-3 leading-tight text-slate-800 dark:text-slate-100">
            {tryout?.title}
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-xs mt-2 leading-relaxed">
            Pilih pelajaran yang ingin kamu kerjakan lebih dulu. Setiap pelajaran punya waktu hitung mundur sendiri.
          </p>
        </div>

        {/* Anti-Cheat Rules Notice */}
        <div className="bg-amber-50/90 dark:bg-amber-900/30 border border-amber-200/80 dark:border-transparent rounded-3xl p-5 sm:p-6 mb-6 sm:mb-8">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-800 text-amber-800 dark:text-amber-100 flex items-center justify-center shrink-0">
              <HiOutlineShieldExclamation className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xs sm:text-sm font-extrabold text-amber-900 dark:text-amber-200 uppercase tracking-wide">
                Aturan Ujian Jujur (Wajib Dibaca)
              </h2>
              <ol className="mt-2 space-y-1.5 text-xs text-amber-800/90 dark:text-amber-200/90 leading-relaxed list-decimal list-inside">
                <li>
                  <strong>Tetap di layar ujian.</strong> Jangan pindah ke aplikasi lain, jangan buka Google, jangan tanya AI, dan jangan menutup tab browser.
                </li>
                <li>
                  Kalau kamu keluar dari layar ujian selama <strong>8 detik atau lebih</strong>, atau <strong>menutup tab browser</strong>, kamu akan mendapat <strong>1 kali peringatan</strong>.
                </li>
                <li>
                  Batas peringatan maksimal <strong>3 kali</strong>. Kalau kamu melanggar lagi untuk ke-4 kalinya, ujianmu akan <strong>langsung selesai dan dikumpulkan otomatis</strong>.
                </li>
                <li>
                  Baca soal dengan teliti, pilih jawaban <strong>A, B, C, atau D</strong> yang paling benar, dan pastikan semua soal terjawab.
                </li>
              </ol>
            </div>
          </div>
        </div>

        {/* Subtests Selection */}
        <div className="space-y-4">
          <h2 className="text-sm font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-widest px-1">
            Daftar Mata Uji
          </h2>

          {tryout?.subtests.map((sub: any, index: number) => {
            const attempt = subtestAttempts[sub.id]
            const isCompleted = attempt?.status === 'completed' || attempt?.status === 'timed_out'
            const isInProgress = attempt?.status === 'in_progress'

            return (
              <div
                key={sub.id}
                className={`bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border shadow-sm transition-all duration-300 flex flex-col sm:flex-row justify-between sm:items-center gap-4 ${
                  isCompleted
                    ? 'border-slate-200 dark:border-slate-800'
                    : isInProgress
                    ? 'border-blue-600/60 dark:border-slate-700 bg-blue-50/20 dark:bg-slate-800'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                {/* Subject Info */}
                <div className="flex gap-3.5 sm:gap-4 items-center sm:items-start">
                  <div className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${
                    isCompleted
                      ? 'bg-emerald-100 dark:bg-emerald-700 text-emerald-800 dark:text-white'
                      : isInProgress
                      ? 'bg-blue-100 dark:bg-blue-700 text-blue-800 dark:text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}>
                    <HiOutlineBookOpen className="w-5 h-5 sm:w-6 sm:h-6" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-slate-800 dark:text-slate-100 text-sm leading-tight">
                      {sub.subject.name}
                    </h3>
                    <div className="flex items-center gap-2.5 sm:gap-3 mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="flex items-center gap-1">
                        <HiOutlineQuestionMarkCircle className="w-3.5 h-3.5" />
                        {sub.total_questions} Soal
                      </span>
                      <span className="w-1 h-1 bg-slate-300 dark:bg-slate-700 rounded-full" />
                      <span className="flex items-center gap-1">
                        <HiOutlineClock className="w-3.5 h-3.5" />
                        {sub.duration_minutes} Menit
                      </span>
                    </div>
                  </div>
                </div>

                {/* Subject Status & Action */}
                <div className="flex items-center justify-between sm:justify-end gap-3 pt-3 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
                  <div>
                    {isCompleted ? (
                      <span className="bg-emerald-100 dark:bg-emerald-700 text-emerald-800 dark:text-white text-[10px] font-extrabold px-2.5 py-1 rounded-full flex items-center gap-1 uppercase tracking-wider shadow-xs">
                        <HiOutlineCheckCircle className="w-3.5 h-3.5 shrink-0" />
                        Selesai
                      </span>
                    ) : isInProgress ? (
                      <span className="bg-blue-100 dark:bg-blue-700 text-blue-800 dark:text-white text-[10px] font-extrabold px-2.5 py-1 rounded-full uppercase tracking-wider shadow-xs">
                        Sedang Dikerjakan
                      </span>
                    ) : (
                      <span className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-extrabold px-2.5 py-1 rounded-full uppercase tracking-wider">
                        Belum Mulai
                      </span>
                    )}
                  </div>

                  {isCompleted ? (
                    <div className="w-24 text-right">
                      <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold uppercase tracking-wide">
                        Tersimpan
                      </span>
                    </div>
                  ) : (
                    <button
                      onClick={() => handleStartSubtest(sub.id, index)}
                      className="py-2 px-5 font-bold rounded-2xl text-xs flex items-center gap-1.5 transition-all cursor-pointer bg-blue-600 hover:bg-blue-700 text-white shadow-sm active:scale-95"
                    >
                      {isInProgress ? (
                        <>
                          <span>Lanjutkan</span>
                          <HiOutlineChevronRight className="w-3.5 h-3.5" />
                        </>
                      ) : (
                        <>
                          <HiOutlinePlay className="w-3.5 h-3.5" />
                          <span>Mulai Ujian</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        {/* Bottom Disclaimer */}
        <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center mt-8 leading-relaxed">
          PENTING: Begitu kamu menekan tombol <strong>"Mulai Ujian"</strong>, waktu hitung mundur akan langsung berjalan dan tidak bisa diberhentikan. Pastikan kamu sudah siap sebelum mulai.
        </p>
      </main>
    </div>
  )
}
