import { useState, useEffect, useRef } from 'react'
import { useNavigate, useParams } from '@tanstack/react-router'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { useAuthStore } from '@/stores/authStore'
import { useQuizStore } from '@/stores/quizStore'
import { useCountdown, useDebounce, usePageTitle } from '@/hooks'
import { formatTime } from '@/utils/formatters'
import {
  buildAttemptSeed,
  selectExamQuestions,
  DEFAULT_EXAM_QUESTION_COUNT,
} from '@/utils/examRandomizer'
import toast from 'react-hot-toast'
import GridPattern from '@/components/ui/grid-pattern'
import ThemeToggle from '@/components/ThemeToggle'
import {
  HiOutlineChevronLeft,
  HiOutlineChevronRight,
  HiOutlineExclamationTriangle,
  HiOutlineCheck,
  HiOutlineXMark,
  HiOutlineShieldExclamation,
} from 'react-icons/hi2'

const ANTI_CHEAT_TOLERANCE_SECONDS = 8
const MAX_ANTI_CHEAT_WARNINGS = 3

export default function TryoutPage() {
  usePageTitle('Ruang Ujian')
  const navigate = useNavigate()
  const { sessionId } = useParams({ from: '/tryout/$sessionId/exam' })

  const { profile } = useAuthStore()
  const {
    attemptId,
    currentSubtestAttemptId,
    currentSubtestIndex,
    currentQuestionIndex,
    totalQuestions,
    answers,
    doubts,
    fontSize,
    examStartedAt,
    durationMinutes,
    violationCount,
    isDirty,
    setAnswer,
    toggleDoubt,
    nextQuestion,
    prevQuestion,
    goToQuestion,
    setFontSize,
    setTotalQuestions,
    setViolationCount,
    setTabLeftAt,
    markSaved,
    resetQuiz,
  } = useQuizStore()

  const [isLoading, setIsLoading] = useState(true)
  const [questions, setQuestions] = useState<any[]>([])
  const [isConfirmed, setIsConfirmed] = useState(() => {
    if (typeof window === 'undefined') return false
    return localStorage.getItem(`tryout_started_${currentSubtestAttemptId}`) === 'true'
  })
  const [showQuestionGrid, setShowQuestionGrid] = useState(false)
  const [showConfirmSubmit, setShowConfirmSubmit] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const isSubmittingRef = useRef(false)
  isSubmittingRef.current = isSubmitting
  const [currentTime, setCurrentTime] = useState('')
  const [subtestSubjectName, setSubtestSubjectName] = useState('')
  const [warningModalData, setWarningModalData] = useState<{
    count: number
    awaySeconds?: number
    reason?: 'away' | 'closed_tab'
  } | null>(null)

  const currentQuestion = questions[currentQuestionIndex]

  // Time formatter on mount
  useEffect(() => {
    const updateTime = () => {
      const now = new Date()
      const day = String(now.getDate()).padStart(2, '0')
      const month = String(now.getMonth() + 1).padStart(2, '0')
      const year = now.getFullYear()
      const hours = String(now.getHours()).padStart(2, '0')
      const minutes = String(now.getMinutes()).padStart(2, '0')
      setCurrentTime(`${month}/${day}/${year} ${hours}:${minutes}`)
    }
    updateTime()
    const timer = setInterval(updateTime, 60000)
    return () => clearInterval(timer)
  }, [])

  // Guard: if subtest attempt ID is missing in store, return to info page
  useEffect(() => {
    if (!currentSubtestAttemptId && !isLoading) {
      navigate({ to: `/tryout/${sessionId}` })
    }
  }, [currentSubtestAttemptId, isLoading, navigate, sessionId])

  // Load questions using secure questions_safe view
  useEffect(() => {
    const loadQuestions = async () => {
      if (!currentSubtestAttemptId) return

      if (!isSupabaseConfigured) {
        toast.error('Koneksi Supabase belum terkonfigurasi')
        navigate({ to: `/tryout/${sessionId}` })
        return
      }

      try {
        const { data: subtestAttempt, error: subErr } = await supabase
          .from('subtest_attempts')
          .select('subtest_id, started_at, tryout_subtests(total_questions, subjects(name))')
          .eq('id', currentSubtestAttemptId)
          .maybeSingle()

        if (subErr || !subtestAttempt) {
          console.error('Error fetching subtest attempt:', subErr)
          throw new Error('Subtest attempt tidak ditemukan: ' + (subErr?.message || ''))
        }

        const attemptSeed = buildAttemptSeed(
          currentSubtestAttemptId,
          (subtestAttempt as any)?.started_at
        )
        const configuredExamCount =
          Number((subtestAttempt as any)?.tryout_subtests?.total_questions) ||
          totalQuestions ||
          DEFAULT_EXAM_QUESTION_COUNT

        const subjName = (subtestAttempt as any)?.tryout_subtests?.subjects?.name
        if (subjName) {
          setSubtestSubjectName(subjName)
        }

        // Fetch from questions_safe view first (strips correct_answer from students during exam)
        let qData: any[] | null = null
        const safeRes = await supabase
          .from('questions_safe')
          .select(`
            *,
            answer_options (
              id,
              option_label,
              option_text,
              option_image_url
            )
          `)
          .eq('subtest_id', subtestAttempt.subtest_id)
          .order('question_number', { ascending: true })

        if (!safeRes.error && safeRes.data && safeRes.data.length > 0) {
          qData = safeRes.data
        } else {
          // Fallback to questions table if view is not yet created in db
          const rawRes = await supabase
            .from('questions')
            .select(`
              *,
              answer_options (
                id,
                option_label,
                option_text,
                option_image_url
              )
            `)
            .eq('subtest_id', subtestAttempt.subtest_id)
            .order('question_number', { ascending: true })

          if (rawRes.error) {
            console.error('Error loading questions from questions table:', rawRes.error)
          }
          qData = rawRes.data
        }

        if (!qData || qData.length === 0) {
          toast.error('Daftar soal belum tersedia')
          navigate({ to: `/tryout/${sessionId}` })
          return
        }

        // Secondary safeguard: If answer_options weren't joined via view, fetch directly
        const missingOptions = qData.some((q: any) => !q.answer_options || q.answer_options.length === 0)
        if (missingOptions) {
          const qIds = qData.map((q: any) => q.id)
          const { data: allOpts } = await supabase
            .from('answer_options')
            .select('id, question_id, option_label, option_text, option_image_url')
            .in('question_id', qIds)

          if (allOpts && allOpts.length > 0) {
            const optMap = new Map<string, any[]>()
            allOpts.forEach((opt: any) => {
              if (!optMap.has(opt.question_id)) optMap.set(opt.question_id, [])
              optMap.get(opt.question_id)!.push(opt)
            })
            qData = qData.map((q: any) => ({
              ...q,
              answer_options: (q.answer_options && q.answer_options.length > 0)
                ? q.answer_options
                : (optMap.get(q.id) || []),
            }))
          }
        }

        // Ambil soal ujian secara acak (default 30 dari bank soal hingga 100) secara deterministik per sesi attempt
        const selectedQuestions = selectExamQuestions(
          qData,
          attemptSeed,
          configuredExamCount,
          true
        )

        setQuestions(selectedQuestions)
        setTotalQuestions(selectedQuestions.length)
      } catch (err) {
        console.error('Error fetching questions:', err)
        toast.error('Terjadi kesalahan memuat soal')
      } finally {
        setIsLoading(false)
      }
    }

    loadQuestions()
  }, [currentSubtestAttemptId, sessionId, navigate])

  const debouncedAnswers = useDebounce(answers, 2000)

  // Auto-save student answers
  useEffect(() => {
    if (!isDirty || !currentSubtestAttemptId || isSubmitting || !isSupabaseConfigured) return

    const saveProgress = async () => {
      try {
        const payload = Object.entries(answers).map(([qId, ans]) => ({
          subtest_attempt_id: currentSubtestAttemptId,
          question_id: qId,
          selected_answer: ans,
          is_doubted: doubts.has(qId),
          updated_at: new Date().toISOString(),
        }))

        if (payload.length > 0) {
          const { error } = await supabase.from('student_answers').upsert(payload, {
            onConflict: 'subtest_attempt_id,question_id',
          })
          if (error) throw error
        }

        markSaved()
      } catch (err) {
        console.error('Auto-save error:', err)
      }
    }

    saveProgress()
  }, [debouncedAnswers, doubts, isDirty, currentSubtestAttemptId, markSaved, isSubmitting])

  const effectiveTotalQuestions = questions.length > 0 ? questions.length : totalQuestions
  const answeredCount = questions.length > 0
    ? questions.filter((q) => {
        const ans = answers[q.id]
        return ans !== undefined && ans !== null && ans !== ''
      }).length
    : Object.values(answers).filter((a) => a !== null && a !== '').length
  const remainingCount = Math.max(0, effectiveTotalQuestions - answeredCount)

  const handleSubmitSubtest = async (options?: {
    isPenalty?: boolean
    finalViolationCount?: number
  }) => {
    if (isSubmitting || !currentSubtestAttemptId) return
    setIsSubmitting(true)

    const isPenalty = options?.isPenalty ?? false
    const finalViolations = options?.finalViolationCount ?? useQuizStore.getState().violationCount

    try {
      // 1. Simpan seluruh jawaban yang ada
      const currentAnswers = useQuizStore.getState().answers
      const currentDoubts = useQuizStore.getState().doubts
      const payload = questions.map((q) => {
        const ans = currentAnswers[q.id] || null
        return {
          subtest_attempt_id: currentSubtestAttemptId,
          question_id: q.id,
          selected_answer: ans,
          is_doubted: currentDoubts.has(q.id),
          updated_at: new Date().toISOString(),
        }
      })

      if (payload.length > 0) {
        const { error: upsertErr } = await supabase.from('student_answers').upsert(payload, {
          onConflict: 'subtest_attempt_id,question_id',
        })
        if (upsertErr) throw upsertErr
      }

      // 2. Finalisasi dan penilaian di sisi server
      const { error: rpcErr } = await supabase.rpc('finalize_subtest_attempt', {
        p_subtest_attempt_id: currentSubtestAttemptId,
      })

      if (rpcErr) {
        // Fallback jika RPC belum terdeploy
        console.warn('RPC finalize fallback:', rpcErr)
        await supabase
          .from('subtest_attempts')
          .update({
            status: 'completed',
            finished_at: new Date().toISOString(),
          })
          .eq('id', currentSubtestAttemptId)
      }

      // Simpan riwayat pelanggaran ke database (graceful fallback jika kolom belum dimigrasi)
      try {
        await supabase
          .from('subtest_attempts')
          .update({
            violation_count: finalViolations,
            is_penalized: isPenalty,
          })
          .eq('id', currentSubtestAttemptId)
      } catch {
        // Abaikan jika kolom belum tersedia
      }

      if (!isPenalty) {
        toast.success('Jawaban subtes berhasil disimpan')
      }

      // 3. Cek apakah seluruh subtes pada tryout ini sudah selesai
      let allSubtestsDone = false
      const targetAttemptId = currentSubtestAttemptId ? attemptId : null

      if (targetAttemptId && sessionId) {
        try {
          const { data: sessData } = await supabase
            .from('tryout_sessions')
            .select('tryout_id, tryouts(tryout_subtests(id))')
            .eq('id', sessionId)
            .maybeSingle()

          const subtestsList = (sessData?.tryouts as any)?.tryout_subtests || []
          const totalSubtestsCount = subtestsList.length > 0 ? subtestsList.length : 1

          const { data: doneSubs } = await supabase
            .from('subtest_attempts')
            .select('id')
            .eq('attempt_id', targetAttemptId)
            .in('status', ['completed', 'timed_out'])

          if ((doneSubs?.length || 0) >= totalSubtestsCount) {
            allSubtestsDone = true
          }
        } catch (checkErr) {
          console.warn('Error checking subtest completion status:', checkErr)
        }
      }

      if (allSubtestsDone && targetAttemptId) {
        await supabase
          .from('tryout_attempts')
          .update({
            status: 'completed',
            finished_at: new Date().toISOString(),
          })
          .eq('id', targetAttemptId)
      }

      localStorage.removeItem(`tryout_started_${currentSubtestAttemptId}`)
      localStorage.removeItem(`tryout_closed_tab_${currentSubtestAttemptId}`)
      localStorage.removeItem(`tryout_violations_${currentSubtestAttemptId}`)
      localStorage.removeItem(`tryout_penalized_${currentSubtestAttemptId}`)
      localStorage.removeItem(`tryout_started_${targetAttemptId}`)
      localStorage.removeItem(`tryout_closed_tab_${targetAttemptId}`)
      localStorage.removeItem(`tryout_violations_${targetAttemptId}`)
      localStorage.removeItem(`tryout_penalized_${targetAttemptId}`)
      resetQuiz()

      if (allSubtestsDone && targetAttemptId) {
        navigate({ to: `/results/${targetAttemptId}` })
      } else {
        navigate({ to: `/tryout/${sessionId}` })
      }
    } catch (err: any) {
      console.error('Error submitting subtest:', err)
      toast.error('Gagal mengirim lembar jawaban: ' + (err.message || 'Terjadi kesalahan'))
    } finally {
      setIsSubmitting(false)
      setShowConfirmSubmit(false)
    }
  }

  const handleAutoSubmit = () => {
    toast.error('Waktu pengerjaan telah habis! Lembar jawaban dikirim otomatis.')
    handleSubmitSubtest()
  }

  // Deteksi jika siswa sebelumnya menutup tab atau meninggalkan halaman ujian saat sedang aktif
  useEffect(() => {
    if (!currentSubtestAttemptId || isLoading) return

    const wasClosedTab = localStorage.getItem(`tryout_closed_tab_${currentSubtestAttemptId}`) === 'true'
    if (wasClosedTab) {
      localStorage.removeItem(`tryout_closed_tab_${currentSubtestAttemptId}`)
      const currentCount = Number(
        localStorage.getItem(`tryout_violations_${currentSubtestAttemptId}`) || violationCount || 0
      )
      setViolationCount(currentCount)

      if (currentCount > MAX_ANTI_CHEAT_WARNINGS) {
        toast.error('Batas maksimal peringatan terlampaui karena menutup tab! Ujian dikumpulkan otomatis.')
        handleSubmitSubtest({ isPenalty: true, finalViolationCount: currentCount })
      } else {
        setWarningModalData({
          count: currentCount,
          awaySeconds: 0,
          reason: 'closed_tab',
        })
      }
    }
  }, [currentSubtestAttemptId, isLoading])

  // Sistem Anti-Curang (Anti-Cheat): Toleransi keluar 8 detik, deteksi tutup tab/keluar halaman, maksimal 3x peringatan, pelanggaran ke-4 auto-submit
  useEffect(() => {
    if (isLoading || !isConfirmed || isSubmitting || !currentSubtestAttemptId || questions.length === 0) {
      return
    }

    // 1. Kunci tombol Back browser agar siswa tidak bisa kembali ke beranda tanpa sengaja
    window.history.pushState(null, '', window.location.href)
    const handlePopState = () => {
      window.history.pushState(null, '', window.location.href)
      toast.error('Dilarang kembali ke halaman sebelumnya selama ujian berlangsung!')
    }
    window.addEventListener('popstate', handlePopState)

    // 2. Cegah reload / tutup tab yang tidak disengaja lewat dialog browser
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isSubmittingRef.current) return
      e.preventDefault()
      e.returnValue = ''
      return ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)

    // 3. Deteksi jika tab benar-benar ditutup / ditinggalkan paksa (Close tab / Reload / Navigate away)
    const handlePageHide = () => {
      if (isSubmittingRef.current) return

      const currentCount = Number(
        localStorage.getItem(`tryout_violations_${currentSubtestAttemptId}`) ||
        useQuizStore.getState().violationCount || 0
      )
      const newCount = currentCount + 1
      localStorage.setItem(`tryout_violations_${currentSubtestAttemptId}`, String(newCount))
      localStorage.setItem(`tryout_closed_tab_${currentSubtestAttemptId}`, 'true')

      const isPenalized = newCount > MAX_ANTI_CHEAT_WARNINGS
      if (isPenalized) {
        localStorage.setItem(`tryout_penalized_${currentSubtestAttemptId}`, 'true')
      }

      if (isSupabaseConfigured) {
        try {
          supabase
            .from('subtest_attempts')
            .update({
              violation_count: newCount,
              is_penalized: isPenalized,
            })
            .eq('id', currentSubtestAttemptId)
            .then(() => {})
        } catch {
          // Abaikan jika offline / async terputus
        }
      }
    }
    window.addEventListener('pagehide', handlePageHide)

    const recordViolation = async (awaySeconds: number) => {
      const currentCount = useQuizStore.getState().violationCount
      const newCount = currentCount + 1

      setViolationCount(newCount)
      localStorage.setItem(`tryout_violations_${currentSubtestAttemptId}`, String(newCount))

      const isPenalized = newCount > MAX_ANTI_CHEAT_WARNINGS
      if (isPenalized) {
        localStorage.setItem(`tryout_penalized_${currentSubtestAttemptId}`, 'true')
      }

      if (isSupabaseConfigured) {
        try {
          await supabase
            .from('subtest_attempts')
            .update({
              violation_count: newCount,
              is_penalized: isPenalized,
            })
            .eq('id', currentSubtestAttemptId)
        } catch {
          // Abaikan jika kolom belum dimigrasi
        }
      }

      if (isPenalized) {
        setWarningModalData(null)
        setShowQuestionGrid(false)
        setShowConfirmSubmit(false)
        toast.error(
          'Batas maksimal 3x peringatan terlampaui! Ujian dikumpulkan otomatis karena meninggalkan halaman ujian.'
        )
        handleSubmitSubtest({ isPenalty: true, finalViolationCount: newCount })
      } else {
        setWarningModalData({
          count: newCount,
          awaySeconds,
          reason: 'away',
        })
      }
    }

    const handleLeave = () => {
      if (useQuizStore.getState().tabLeftAt === null) {
        setTabLeftAt(Date.now())
      }
    }

    const handleReturn = () => {
      const leftAt = useQuizStore.getState().tabLeftAt
      if (leftAt === null) return

      setTabLeftAt(null)
      const awaySeconds = Math.floor((Date.now() - leftAt) / 1000)

      if (awaySeconds >= ANTI_CHEAT_TOLERANCE_SECONDS) {
        recordViolation(awaySeconds)
      }
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleLeave()
      } else if (document.visibilityState === 'visible') {
        handleReturn()
      }
    }

    // Jika siswa sudah mencapai 3x peringatan dan keluar >= 8 detik, langsung auto-submit tanpa menunggu kembali
    const backgroundCheckTimer = setInterval(() => {
      const leftAt = useQuizStore.getState().tabLeftAt
      if (leftAt === null) return

      const awaySeconds = Math.floor((Date.now() - leftAt) / 1000)
      const currentCount = useQuizStore.getState().violationCount

      if (
        awaySeconds >= ANTI_CHEAT_TOLERANCE_SECONDS &&
        currentCount >= MAX_ANTI_CHEAT_WARNINGS
      ) {
        setTabLeftAt(null)
        recordViolation(awaySeconds)
      }
    }, 1000)

    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('blur', handleLeave)
    window.addEventListener('focus', handleReturn)

    return () => {
      clearInterval(backgroundCheckTimer)
      window.removeEventListener('popstate', handlePopState)
      window.removeEventListener('beforeunload', handleBeforeUnload)
      window.removeEventListener('pagehide', handlePageHide)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('blur', handleLeave)
      window.removeEventListener('focus', handleReturn)
    }
  }, [isLoading, isConfirmed, isSubmitting, currentSubtestAttemptId, questions.length])

  // Countdown timer hook
  const { remainingSeconds, isWarning, isCritical } = useCountdown(
    examStartedAt || new Date().toISOString(),
    durationMinutes || 30,
    handleAutoSubmit
  )

  if (isLoading) {
    return (
      <div className="relative min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 overflow-hidden">
        <GridPattern width={40} height={40} className="opacity-20 dark:opacity-10 stroke-slate-300/40 dark:stroke-slate-800" />
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-slate-200 dark:border-slate-800 border-t-blue-600 dark:border-t-blue-500 rounded-full animate-spin" />
          <p className="text-slate-500 dark:text-slate-400 text-sm font-semibold">Memuat Lembar Soal...</p>
        </div>
      </div>
    )
  }

  const getFontSizeClass = () => {
    if (fontSize === 'small') return 'text-sm text-slate-700'
    if (fontSize === 'large') return 'text-xl text-slate-800 font-medium'
    return 'text-base text-slate-700'
  }

  const subtestName = subtestSubjectName || (currentSubtestIndex === 0 ? 'Bahasa Indonesia & Literasi' : 'Matematika & Numerasi')
  const testTitle = `${subtestName} - SD Sederajat`
  
  const hasExistingAnswers = Object.values(answers).some((a) => a !== undefined && a !== null && a !== '')
  const testStatus = hasExistingAnswers ? 'Lanjutkan Ujian' : 'Tes Baru'

  const studentName = profile?.full_name || 'Siswa'
  const studentDisplay = studentName

  // === REUSABLE BLUE HEADER ===
  const HeaderComponent = () => (
    <header className="relative bg-blue-700 dark:bg-slate-900 text-white py-3.5 px-4 sm:px-6 md:px-12 flex items-center justify-between shadow-md border-b border-blue-800 dark:border-slate-800 overflow-hidden z-20 shrink-0">
      <div className="absolute inset-0 opacity-10 bg-[linear-gradient(135deg,rgba(255,255,255,0.15)_25%,transparent_25%),linear-gradient(225deg,rgba(255,255,255,0.15)_25%,transparent_25%)] bg-[size:24px_24px]" />
      
      {/* Left: Logo & School Branding */}
      <div className="flex items-center gap-3 relative z-10">
        <div className="w-9 h-9 sm:w-11 sm:h-11 bg-white/10 rounded-2xl flex items-center justify-center p-1 border border-white/15 overflow-hidden shrink-0">
          <img src="/logo.png" className="w-full h-full object-contain filter brightness-100" alt="Logo Sekolah" />
        </div>
        <div className="flex flex-col">
          <span className="text-xs sm:text-base font-black tracking-tight leading-none uppercase truncate max-w-[150px] sm:max-w-none">
            SD Negeri 2 Karangtengah
          </span>
          <span className="text-[9px] sm:text-xs text-blue-200 dark:text-blue-300 font-bold uppercase tracking-wider mt-0.5">
            Tryout TKA
          </span>
        </div>
      </div>

      {/* Right: Controls & Identity Display */}
      <div className="flex items-center gap-2 sm:gap-3 relative z-10">
        <ThemeToggle />
        <span
          className="text-xs md:text-sm font-semibold tracking-wide bg-black/20 dark:bg-black/40 py-1.5 px-3 rounded-full border border-white/10 truncate max-w-[140px] sm:max-w-[240px]"
          title={studentName}
        >
          {studentDisplay}
        </span>
      </div>
    </header>
  )

  // === SCREEN 1: KONFIRMASI TES ===
  if (!isConfirmed) {
    return (
      <div className="relative min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-between overflow-hidden text-slate-800 dark:text-slate-100">
        <GridPattern width={40} height={40} className="opacity-25 dark:opacity-10 stroke-slate-300/40 dark:stroke-slate-800" />
        <HeaderComponent />

        <main className="flex-1 flex items-center justify-center px-4 py-8 relative z-10">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-10 max-w-lg w-full shadow-lg border border-slate-200/80 dark:border-slate-800 relative overflow-hidden">
            <div className="absolute inset-0 flex items-center justify-center opacity-[0.03] dark:opacity-[0.02] pointer-events-none select-none">
              <img src="/logo.png" className="w-72 h-72 object-contain" alt="Watermark" />
            </div>

            <div className="relative z-10">
              <h2 className="text-xl sm:text-2xl font-bold text-slate-800 dark:text-slate-100 mb-6 sm:mb-8 border-b border-slate-100 dark:border-slate-800 pb-3">
                Konfirmasi Tes
              </h2>

              <div className="space-y-4 mb-8">
                <div>
                  <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                    Nama Tes
                  </span>
                  <span className="text-base font-bold text-slate-800 dark:text-slate-100 block mt-0.5">
                    {testTitle}
                  </span>
                </div>

                <div>
                  <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                    Status Tes
                  </span>
                  <span className="text-sm font-bold text-slate-700 dark:text-slate-300 block mt-0.5">
                    {testStatus}
                  </span>
                </div>

                <div>
                  <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                    Waktu Pengerjaan
                  </span>
                  <span className="text-sm font-mono font-bold text-slate-700 dark:text-slate-300 block mt-0.5">
                    {currentTime}
                  </span>
                </div>

                <div>
                  <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                    Alokasi Waktu
                  </span>
                  <span className="text-sm font-bold text-slate-700 dark:text-slate-300 block mt-0.5">
                    {durationMinutes} Menit ({totalQuestions} Soal)
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-900/60 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-100 leading-relaxed">
                  <span className="font-extrabold uppercase tracking-wider block mb-1 flex items-center gap-1.5">
                    <HiOutlineShieldExclamation className="w-4 h-4 shrink-0" />
                    Ingat Aturan Ujian Jujur
                  </span>
                  Jangan keluar dari layar ujian, membuka aplikasi lain selama <strong>8 detik atau lebih</strong>, atau <strong>menutup tab browser</strong>. Batas peringatan maksimal <strong>3 kali</strong>, jika lebih maka ujianmu langsung dikumpulkan otomatis.
                </div>
              </div>

              <div className="flex gap-3 sm:gap-4">
                <button
                  onClick={() => navigate({ to: `/tryout/${sessionId}` })}
                  className="w-1/3 py-3 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors text-center text-sm cursor-pointer"
                >
                  Kembali
                </button>
                <button
                  onClick={() => {
                    localStorage.setItem(`tryout_started_${currentSubtestAttemptId}`, 'true')
                    setIsConfirmed(true)
                  }}
                  className="w-2/3 py-3.5 px-6 rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white font-extrabold shadow-sm hover:shadow transition-all text-center text-sm cursor-pointer active:scale-98"
                >
                  Mulai Sekarang
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>
    )
  }

  // === SCREEN 2: MAIN QUIZ SCREEN ===
  return (
    <div className="relative min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-between overflow-hidden text-slate-800 dark:text-slate-100">
      <GridPattern width={40} height={40} className="opacity-15 dark:opacity-[0.05] stroke-slate-300/40 dark:stroke-slate-800" />
      <HeaderComponent />

      <main className="max-w-7xl mx-auto px-3 sm:px-4 w-full flex-1 flex flex-col mt-4 sm:mt-6 pb-6 relative z-10">
        <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl p-4 sm:p-8 shadow-md border border-slate-200/80 dark:border-slate-800 flex-1 flex flex-col justify-between min-h-[580px]">
          
          {/* Card Inner Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pb-4 border-b border-slate-200 dark:border-slate-800 mb-5 shrink-0">
            <div>
              <h2 className="text-base sm:text-lg font-black text-slate-800 dark:text-slate-100">
                Soal nomor {currentQuestionIndex + 1} dari {totalQuestions}
              </h2>
              <div className="flex items-center gap-2 mt-1.5 sm:mt-2">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Ukuran font:</span>
                <div className="flex items-center border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 rounded-lg p-0.5">
                  <button
                    onClick={() => setFontSize('small')}
                    className={`py-0.5 px-2 text-[10px] font-bold rounded transition-colors cursor-pointer ${
                      fontSize === 'small' ? 'bg-white dark:bg-slate-700 text-blue-700 dark:text-blue-300 shadow-sm' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    A
                  </button>
                  <button
                    onClick={() => setFontSize('medium')}
                    className={`py-0.5 px-2.5 text-xs font-bold rounded transition-colors cursor-pointer ${
                      fontSize === 'medium' ? 'bg-white dark:bg-slate-700 text-blue-700 dark:text-blue-300 shadow-sm' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    A
                  </button>
                  <button
                    onClick={() => setFontSize('large')}
                    className={`py-0.5 px-3 text-sm font-bold rounded transition-colors cursor-pointer ${
                      fontSize === 'large' ? 'bg-white dark:bg-slate-700 text-blue-700 dark:text-blue-300 shadow-sm' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    A
                  </button>
                </div>
              </div>
            </div>

            {/* Anti-Cheat Status, Timer & Question Grid Button */}
            <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-2.5 flex-wrap">
              <div
                className={`flex items-center gap-1.5 py-1.5 sm:py-2 px-3 rounded-full border text-xs font-bold transition-all ${
                  violationCount >= MAX_ANTI_CHEAT_WARNINGS
                    ? 'bg-red-100 dark:bg-red-700 text-red-800 dark:text-white border-red-200 dark:border-transparent'
                    : violationCount > 0
                    ? 'bg-amber-100 dark:bg-amber-700 text-amber-900 dark:text-white border-amber-200 dark:border-transparent'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
                title="Jumlah peringatan meninggalkan halaman ujian (Maksimal 3x)"
              >
                <HiOutlineShieldExclamation className="w-4 h-4 shrink-0" />
                <span>
                  Peringatan: {Math.min(violationCount, MAX_ANTI_CHEAT_WARNINGS)}/{MAX_ANTI_CHEAT_WARNINGS}
                </span>
              </div>

              <div
                className={`flex items-center gap-1.5 py-1.5 sm:py-2 px-3 sm:px-4 rounded-full border transition-all duration-300 font-mono shadow-inner ${
                  isCritical
                    ? 'bg-red-100 dark:bg-red-700 border-red-200 dark:border-transparent text-red-800 dark:text-white animate-pulse font-extrabold'
                    : isWarning
                    ? 'bg-amber-100 dark:bg-amber-700 border-amber-200 dark:border-transparent text-amber-900 dark:text-white animate-pulse font-bold'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold'
                }`}
              >
                <span className="text-[11px] sm:text-xs uppercase tracking-wide text-slate-400 dark:text-slate-400">Sisa :</span>
                <span className="text-xs sm:text-sm font-black leading-none">
                  {formatTime(remainingSeconds)}
                </span>
              </div>

              <button
                onClick={() => setShowQuestionGrid(true)}
                className="py-1.5 sm:py-2 px-3.5 sm:px-4 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white text-xs font-bold rounded-full shadow-sm flex items-center gap-1.5 cursor-pointer uppercase tracking-wider"
              >
                <div className="grid grid-cols-2 gap-0.5 w-3.5 h-3.5 shrink-0">
                  <span className="w-1.5 h-1.5 bg-white rounded-sm" />
                  <span className="w-1.5 h-1.5 bg-white rounded-sm" />
                  <span className="w-1.5 h-1.5 bg-white rounded-sm" />
                  <span className="w-1.5 h-1.5 bg-white rounded-sm" />
                </div>
                <span>Daftar Soal</span>
              </button>
            </div>
          </div>

          <div className="text-right -mt-3 mb-3 shrink-0">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest bg-slate-50 dark:bg-slate-800/80 px-3 py-1 rounded-full border border-slate-100 dark:border-slate-700 inline-block max-w-full truncate align-middle">
              {testTitle}
            </span>
          </div>

          {/* Card Body: Split Pane View (Anti Copy-Paste Protected) */}
          <div
            onCopy={(e) => e.preventDefault()}
            onCut={(e) => e.preventDefault()}
            onContextMenu={(e) => e.preventDefault()}
            className="flex-1 flex flex-col md:flex-row gap-5 sm:gap-6 min-h-0 mb-6 select-none"
          >
            {/* Left Pane: Stimulus / Text */}
            <div className="flex-1 border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/60 rounded-2xl p-4 sm:p-5 overflow-visible md:overflow-y-auto max-h-none md:max-h-[500px] md:w-1/2">
              {currentQuestion?.question_image_url ? (
                <div className="flex flex-col gap-4">
                  <div className="max-w-full bg-white dark:bg-slate-800 p-2 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
                    <img
                      src={currentQuestion.question_image_url}
                      alt={`Stimulus Soal ${currentQuestionIndex + 1}`}
                      className="w-full h-auto max-h-[380px] object-contain rounded-lg mx-auto"
                    />
                  </div>
                  {currentQuestion?.question_text && (
                    <p className={`leading-relaxed whitespace-pre-wrap select-none border-t border-slate-200 dark:border-slate-700 pt-3 text-slate-800 dark:text-slate-200 ${getFontSizeClass()}`}>
                      {currentQuestion.question_text}
                    </p>
                  )}
                </div>
              ) : (
                <p className={`leading-relaxed whitespace-pre-wrap select-none text-slate-800 dark:text-slate-200 ${getFontSizeClass()}`}>
                  {currentQuestion?.question_text}
                </p>
              )}
            </div>

            {/* Right Pane: Question Prompt & Options */}
            <div className="flex-1 md:w-1/2 flex flex-col justify-between overflow-visible md:overflow-y-auto max-h-none md:max-h-[500px] px-1 sm:px-2">
              <div>
                <h3 className={`font-extrabold text-slate-800 dark:text-slate-100 mb-5 leading-relaxed select-none ${getFontSizeClass()}`}>
                  {currentQuestion?.question_image_url 
                    ? 'Berdasarkan wacana/gambar di samping, pilihlah salah satu jawaban yang paling tepat.'
                    : 'Silakan pilih salah satu jawaban di bawah ini.'}
                </h3>

                <div className="space-y-3 sm:space-y-3.5">
                  {currentQuestion?.answer_options?.map((opt: any, index: number) => {
                    const isSelected = answers[currentQuestion.id] === opt.option_label
                    const visualLabel = ['A', 'B', 'C', 'D'][index]

                    return (
                      <button
                        key={opt.id}
                        onClick={() => setAnswer(currentQuestion.id, opt.option_label)}
                        className={`w-full group flex items-start text-left gap-3.5 p-3 sm:p-3.5 rounded-2xl border-2 transition-all cursor-pointer ${
                          isSelected
                            ? 'border-blue-600 dark:border-blue-700 bg-blue-50/80 dark:bg-blue-900/70 shadow-sm'
                            : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600 shadow-xs'
                        }`}
                      >
                        <span className={`w-8 h-8 sm:w-8.5 sm:h-8.5 rounded-full font-bold text-sm flex items-center justify-center shrink-0 border-2 transition-all ${
                          isSelected
                            ? 'bg-blue-600 dark:bg-blue-600 border-blue-600 dark:border-blue-600 text-white shadow-sm'
                            : 'bg-white dark:bg-slate-700 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 group-hover:bg-slate-50 dark:group-hover:bg-slate-600'
                        }`}>
                          {visualLabel}
                        </span>

                        <div className="flex-1 flex flex-col gap-2 mt-0.5">
                          <span className={`text-sm md:text-base leading-relaxed select-none ${
                            isSelected ? 'font-bold text-blue-950 dark:text-white' : 'text-slate-700 dark:text-slate-200'
                          }`}>
                            {opt.option_text}
                          </span>
                          {opt.option_image_url && (
                            <img
                              src={opt.option_image_url}
                              alt={`Pilihan ${visualLabel}`}
                              className="max-h-24 w-auto rounded-lg border border-slate-200 dark:border-slate-700 mt-1 object-contain bg-white dark:bg-slate-800"
                            />
                          )}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Footer Navigation: 2 Rows on Mobile, 1 Row on Desktop */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-slate-800 shrink-0">
            {/* Row 1 on mobile: Ragu-ragu & Selesaikan Ujian */}
            <div className="flex items-center justify-between sm:justify-center gap-2.5 sm:gap-3 order-1 sm:order-2 w-full sm:w-auto">
              <label
                className={`flex-1 sm:flex-initial py-3 px-4 sm:px-6 rounded-2xl font-bold border-2 transition-all flex items-center justify-center gap-2 cursor-pointer select-none active:scale-95 text-xs sm:text-sm ${
                  doubts.has(currentQuestion?.id)
                    ? 'bg-amber-600 dark:bg-amber-700 hover:bg-amber-700 text-white border-amber-600 dark:border-amber-700 shadow-sm'
                    : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                }`}
              >
                <input
                  type="checkbox"
                  checked={doubts.has(currentQuestion?.id)}
                  onChange={() => toggleDoubt(currentQuestion?.id)}
                  className="w-4 h-4 accent-amber-600 border-slate-300 rounded cursor-pointer"
                />
                <span>Ragu-ragu</span>
              </label>

              <button
                id="btn-open-finish-modal"
                type="button"
                onClick={() => setShowConfirmSubmit(true)}
                className="flex-1 sm:flex-initial py-3 px-4 sm:px-6 bg-red-600 hover:bg-red-700 dark:bg-red-700 dark:hover:bg-red-600 text-white font-bold rounded-2xl shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 text-xs sm:text-sm"
              >
                <span>Selesaikan Ujian</span>
              </button>
            </div>

            {/* Row 2 on mobile: Nav buttons (Sebelumnya & Berikutnya) */}
            <div className="flex items-center justify-between gap-2.5 sm:contents order-2 sm:order-none">
              <button
                onClick={prevQuestion}
                disabled={currentQuestionIndex === 0}
                className="flex-1 sm:flex-initial sm:w-auto py-3 px-4 sm:px-6 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:opacity-40 text-white font-bold rounded-2xl shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed active:scale-95 text-xs sm:text-sm order-1"
              >
                <HiOutlineChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                <span>Soal sebelumnya</span>
              </button>

              <button
                onClick={nextQuestion}
                disabled={currentQuestionIndex === totalQuestions - 1}
                className="flex-1 sm:flex-initial sm:w-auto py-3 px-4 sm:px-8 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold rounded-2xl shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 text-xs sm:text-sm order-3"
              >
                <span>Soal berikutnya</span>
                <HiOutlineChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </div>
          </div>

        </div>
      </main>

      {/* Question Grid Modal */}
      {showQuestionGrid && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-8 max-w-2xl w-full shadow-2xl border border-slate-200 dark:border-slate-800 relative overflow-hidden">
            <div className="flex justify-between items-center pb-3 sm:pb-4 border-b border-slate-200 dark:border-slate-800 mb-4 sm:mb-6">
              <h2 className="text-base sm:text-lg font-black text-slate-800 dark:text-slate-100">Daftar Soal</h2>
              <button
                onClick={() => setShowQuestionGrid(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
              >
                <HiOutlineXMark className="w-6 h-6" />
              </button>
            </div>

            <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 sm:gap-3 max-h-[55vh] sm:max-h-96 overflow-y-auto p-1 sm:p-1.5 mb-5 sm:mb-6 justify-items-center">
              {questions.map((q, idx) => {
                const isSelected = idx === currentQuestionIndex
                const isAnswered = answers[q.id] !== undefined && answers[q.id] !== null && answers[q.id] !== ''
                const isDoubted = doubts.has(q.id)

                let gridColorClass = 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600 shadow-sm'
                
                if (isDoubted) {
                  gridColorClass = 'bg-amber-600 dark:bg-amber-700 border-amber-600 dark:border-amber-700 text-white shadow-sm'
                } else if (isAnswered) {
                  gridColorClass = 'bg-slate-800 dark:bg-blue-800 border-slate-800 dark:border-blue-800 text-white shadow-sm'
                }

                return (
                  <button
                    key={q.id}
                    onClick={() => {
                      goToQuestion(idx)
                      setShowQuestionGrid(false)
                    }}
                    className={`w-11 h-11 sm:w-12 sm:h-12 font-bold text-sm rounded-xl border flex items-center justify-center transition-all cursor-pointer relative ${gridColorClass} ${
                      isSelected ? 'bg-blue-600 dark:bg-blue-700 text-white ring-2 ring-blue-600/30 dark:ring-blue-500/40 scale-105 z-10' : ''
                    }`}
                  >
                    <span>{idx + 1}</span>

                    {isAnswered && !isDoubted && (
                      <span className="absolute -top-1.5 -right-1.5 w-4.5 h-4.5 bg-emerald-600 dark:bg-emerald-500 rounded-full border-2 border-white dark:border-slate-900 flex items-center justify-center text-white shadow-sm shrink-0">
                        <HiOutlineCheck className="w-2.5 h-2.5 stroke-[4]" />
                      </span>
                    )}
                  </button>
                )
              })}
            </div>

            <div className="flex justify-between items-center py-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-1.5">
                <span>Terjawab:</span>
                <span className="font-extrabold text-slate-800 dark:text-slate-100">{answeredCount}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span>Ragu-Ragu:</span>
                <span className="font-extrabold text-amber-700 dark:text-amber-400">{doubts.size}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span>Belum:</span>
                <span className="font-extrabold text-slate-600 dark:text-slate-300">{remainingCount}</span>
              </div>
            </div>

            <button
              onClick={() => {
                setShowQuestionGrid(false)
                setShowConfirmSubmit(true)
              }}
              className="w-full py-3.5 bg-red-600 hover:bg-red-700 dark:bg-red-700 dark:hover:bg-red-600 text-white font-extrabold text-sm rounded-2xl transition-all shadow-sm cursor-pointer active:scale-[0.98] flex items-center justify-center mt-2"
            >
              Selesaikan Ujian
            </button>
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {showConfirmSubmit && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-slate-200/60 dark:border-slate-800">
            <div className="text-center">
              <div className="inline-flex items-center justify-center w-14 h-14 bg-amber-100 dark:bg-amber-700 border border-amber-200 dark:border-transparent text-amber-700 dark:text-white rounded-full mb-4">
                <HiOutlineExclamationTriangle className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-black text-slate-800 dark:text-slate-100">
                Konfirmasi Selesai Ujian
              </h3>
              
              <div className="my-6 bg-slate-50 dark:bg-slate-800/70 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-left text-sm space-y-2.5">
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Jumlah Soal:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-100 font-mono">{totalQuestions} soal</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Soal Terjawab:</span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-400 font-mono">{answeredCount} soal</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400 font-bold text-amber-700 dark:text-amber-400">Masih Ragu-Ragu:</span>
                  <span className="font-bold text-amber-700 dark:text-amber-400 font-mono">{doubts.size} soal</span>
                </div>
                {remainingCount > 0 && (
                  <div className="flex justify-between text-red-700 dark:text-white font-bold bg-red-100 dark:bg-red-700 p-2.5 rounded-xl mt-2 border border-red-200 dark:border-transparent">
                    <span>Belum Dijawab:</span>
                    <span className="font-mono">{remainingCount} soal</span>
                  </div>
                )}
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mb-6">
                Apakah Anda yakin ingin mengakhiri subtes ini? Lembar jawaban yang telah dikirim tidak dapat diubah kembali.
              </p>

              <div className="flex gap-3">
                <button
                  onClick={() => setShowConfirmSubmit(false)}
                  disabled={isSubmitting}
                  className="flex-1 py-3 px-4 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-2xl transition-all cursor-pointer"
                >
                  Batal
                </button>
                <button
                  id="btn-confirm-finish"
                  type="button"
                  onClick={() => handleSubmitSubtest()}
                  disabled={isSubmitting}
                  className="flex-1 py-3 px-4 bg-red-600 hover:bg-red-700 dark:bg-red-700 dark:hover:bg-red-600 disabled:bg-red-400 text-white font-bold rounded-2xl transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Mengirim...</span>
                    </>
                  ) : (
                    <span>Ya, Selesaikan</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Anti-Cheat Violation Warning Modal (Peringatan 1/3, 2/3, 3/3) */}
      {warningModalData && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-slate-200 dark:border-slate-800 text-center">
            <div className="inline-flex items-center justify-center w-14 h-14 bg-amber-100 dark:bg-amber-800 text-amber-800 dark:text-amber-100 rounded-full mb-4">
              <HiOutlineShieldExclamation className="w-8 h-8" />
            </div>

            <span className="inline-block px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider bg-amber-100 dark:bg-amber-800 text-amber-900 dark:text-amber-100 mb-2">
              Peringatan {warningModalData.count} dari {MAX_ANTI_CHEAT_WARNINGS}
            </span>

            <h3 className="text-lg font-black text-slate-800 dark:text-slate-100">
              {warningModalData.reason === 'closed_tab'
                ? 'Kamu Menutup / Keluar dari Halaman Ujian!'
                : 'Kamu Keluar dari Layar Ujian!'}
            </h3>

            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed mt-3">
              {warningModalData.reason === 'closed_tab' ? (
                <>
                  Kamu terdeteksi <strong>menutup tab atau meninggalkan halaman ujian</strong> sebelum selesai. Tindakan ini dicatat sebagai pelanggaran anti-curang.
                </>
              ) : (
                <>
                  Kamu tadi meninggalkan layar ujian selama{' '}
                  <strong className="text-red-600 dark:text-red-400 font-mono">
                    {warningModalData.awaySeconds} detik
                  </strong>{' '}
                  (melebihi batas {ANTI_CHEAT_TOLERANCE_SECONDS} detik).
                </>
              )}
            </p>

            <div className="my-5 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {warningModalData.count >= MAX_ANTI_CHEAT_WARNINGS ? (
                <span className="font-bold text-red-600 dark:text-red-400">
                  INI PERINGATAN TERAKHIR! Kalau kamu keluar dari layar atau menutup tab lagi, ujianmu akan langsung selesai dan dikumpulkan otomatis.
                </span>
              ) : (
                <span>
                  Kesempatan peringatanmu tinggal{' '}
                  <strong className="text-amber-700 dark:text-amber-400">
                    {MAX_ANTI_CHEAT_WARNINGS - warningModalData.count} kali lagi
                  </strong>
                  . Tetap di layar ini dan jangan buka aplikasi lain atau menutup tab supaya ujianmu tidak dikumpulkan otomatis.
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => setWarningModalData(null)}
              className="w-full py-3.5 px-6 bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600 text-white font-extrabold text-xs sm:text-sm rounded-2xl shadow-sm transition-all cursor-pointer active:scale-95"
            >
              Saya Mengerti, Lanjut Kerjakan
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
