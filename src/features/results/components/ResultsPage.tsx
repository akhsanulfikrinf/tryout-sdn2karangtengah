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
  buildAttemptSeed,
  selectExamQuestions,
  DEFAULT_EXAM_QUESTION_COUNT,
} from '@/utils/examRandomizer'
import {
  HiOutlineTrophy,
  HiOutlineArrowLeft,
  HiOutlineCheckCircle,
  HiOutlineXCircle,
  HiOutlineMinusCircle,
  HiOutlineClipboardDocumentCheck,
  HiOutlineExclamationTriangle,
} from 'react-icons/hi2'

export default function ResultsPage() {
  usePageTitle('Hasil Ujian')
  const navigate = useNavigate()
  const { attemptId } = useParams({ from: '/results/$attemptId' })
  const { user, profile } = useAuthStore()

  const [isLoading, setIsLoading] = useState(true)
  const [attempt, setAttempt] = useState<any>(null)
  const [tryout, setTryout] = useState<any>(null)
  const [subtestAttempts, setSubtestAttempts] = useState<any[]>([])
  const [rankings, setRankings] = useState<any[]>([])
  const [activeTab, setActiveTab] = useState<'summary' | 'review'>('summary')
  const [reviewQuestions, setReviewQuestions] = useState<any[]>([])
  const [selectedSubtestId, setSelectedSubtestId] = useState<string>('')
  const [showConfirmRestart, setShowConfirmRestart] = useState(false)
  const [isRestarting, setIsRestarting] = useState(false)

  useEffect(() => {
    const loadResults = async () => {
      if (!isSupabaseConfigured) {
        toast.error('Koneksi Supabase belum terkonfigurasi')
        navigate({ to: '/' })
        return
      }

      setIsLoading(true)

      try {
        const { data: att, error: attErr } = await supabase
          .from('tryout_attempts')
          .select('*, tryout_sessions(*, tryouts(*))')
          .eq('id', attemptId)
          .single()

        if (attErr || !att) {
          toast.error('Gagal mengambil detail hasil ujian')
          navigate({ to: '/' })
          return
        }

        setAttempt(att)
        setTryout(att.tryout_sessions?.tryouts)

        const { data: subs, error: subsErr } = await supabase
          .from('subtest_attempts')
          .select('*, tryout_subtests(*, subjects(*))')
          .eq('attempt_id', att.id)

        if (subsErr || !subs) {
          toast.error('Gagal mengambil detail nilai subtes')
          return
        }

        const formattedSubs = subs.map((s) => ({
          ...s,
          subject: s.tryout_subtests?.subjects,
        }))
        setSubtestAttempts(formattedSubs)
        if (formattedSubs.length > 0) {
          setSelectedSubtestId(formattedSubs[0].id)
        }

        // Load Tryout Rankings (Student only, highest score per student)
        if (att.tryout_sessions?.tryout_id) {
          const { data: sessions } = await supabase
            .from('tryout_sessions')
            .select('id')
            .eq('tryout_id', att.tryout_sessions.tryout_id)

          if (sessions && sessions.length > 0) {
            const sessionIds = sessions.map((s) => s.id)
            const { data: attemptsList } = await supabase
              .from('tryout_attempts')
              .select('*, profiles(full_name, role)')
              .in('session_id', sessionIds)
              .eq('status', 'completed')

            if (attemptsList) {
              const studentScores: Record<string, any> = {}
              attemptsList.forEach((a: any) => {
                if (a.profiles?.role !== 'student') return

                const studentId = a.student_id
                const score = a.total_score || 0
                if (!studentScores[studentId] || score > studentScores[studentId].score) {
                  studentScores[studentId] = {
                    student_name: a.profiles?.full_name || 'Siswa',
                    score: score,
                  }
                }
              })

              const sortedList = Object.values(studentScores).sort((a: any, b: any) => b.score - a.score)
              let currentRank = 1
              const sortedRankings = sortedList.map((r: any, idx: number) => {
                if (
                  idx > 0 &&
                  Number(Number(r.score || 0).toFixed(2)) <
                    Number(Number((sortedList[idx - 1] as any).score || 0).toFixed(2))
                ) {
                  currentRank += 1
                }
                return {
                  rank: currentRank,
                  student_name: r.student_name,
                  score: r.score,
                }
              })

              setRankings(sortedRankings)
            }
          }
        }
      } catch (err) {
        console.error('Error fetching results:', err)
        toast.error('Terjadi kesalahan memuat hasil')
      } finally {
        setIsLoading(false)
      }
    }

    loadResults()
  }, [attemptId, navigate])

  // Load Review Questions when Review tab is opened or subtest is selected
  useEffect(() => {
    if (activeTab !== 'review' || !selectedSubtestId) return

    const loadReview = async () => {
      try {
        const subAttempt = subtestAttempts.find((s) => s.id === selectedSubtestId)
        if (!subAttempt) return

        // 1. Fetch questions using questions_safe (since attempt is completed, correct_answer is returned)
        const { data: qData } = await supabase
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
          .eq('subtest_id', subAttempt.subtest_id)
          .order('question_number', { ascending: true })

        // 2. Fetch student answers for this subtest attempt
        const { data: ansData } = await supabase
          .from('student_answers')
          .select('*')
          .eq('subtest_attempt_id', selectedSubtestId)

        const ansMap: Record<string, any> = {}
        if (ansData) {
          ansData.forEach((a) => {
            ansMap[a.question_id] = a
          })
        }

        if (qData) {
          const targetCount =
            Number(subAttempt.tryout_subtests?.total_questions) ||
            DEFAULT_EXAM_QUESTION_COUNT
          const attemptSeed = buildAttemptSeed(subAttempt.id, subAttempt.started_at)
          const expectedExamQs = selectExamQuestions(qData, attemptSeed, targetCount, false)

          // Tampilkan hanya 30 soal yang benar-benar dikerjakan siswa (bukan seluruh 100 bank soal)
          const answeredIds = new Set(Object.keys(ansMap))
          const expectedIds = new Set(expectedExamQs.map((q: any) => q.id))
          const allAnsweredInExpected =
            answeredIds.size === 0 ||
            Array.from(answeredIds).every((id) => expectedIds.has(id))

          const reviewSource =
            answeredIds.size > 0 && !allAnsweredInExpected
              ? qData
                  .filter((q: any) => answeredIds.has(q.id))
                  .map((q: any) => ({
                    ...q,
                    answer_options: [...(q.answer_options || [])].sort((a: any, b: any) =>
                      String(a.option_label ?? '').localeCompare(String(b.option_label ?? ''))
                    ),
                  }))
              : expectedExamQs

          const merged = reviewSource.map((q: any, idx: number) => {
            const studentAns = ansMap[q.id]
            const selected = studentAns?.selected_answer || null
            const isCorrect = selected ? selected === q.correct_answer : false
            const isUnanswered = !selected
            return {
              ...q,
              examNumber: idx + 1,
              studentAnswer: selected,
              isCorrect,
              isUnanswered,
            }
          })
          setReviewQuestions(merged)
        }
      } catch (err) {
        console.error('Error loading question review:', err)
      }
    }

    loadReview()
  }, [activeTab, selectedSubtestId, subtestAttempts])

  const handleRestartExam = async () => {
    if (!attemptId) return
    setIsRestarting(true)

    try {
      // Pastikan tryout masih aktif sebelum mereset hasil ujian siswa
      if (tryout?.id) {
        const { data: latestTryout } = await supabase
          .from('tryouts')
          .select('is_active')
          .eq('id', tryout.id)
          .maybeSingle()

        if (!latestTryout?.is_active) {
          setTryout((prev: any) => (prev ? { ...prev, is_active: false } : prev))
          toast.error('Ujian sudah dinonaktifkan oleh guru dan tidak dapat dimulai ulang')
          return
        }
      }

      // 1. Ambil seluruh subtest attempts untuk attempt ini
      const { data: subs, error: subsErr } = await supabase
        .from('subtest_attempts')
        .select('id')
        .eq('attempt_id', attemptId)

      if (subsErr) throw subsErr

      if (subs && subs.length > 0) {
        const subIds = subs.map((s) => s.id)
        
        // Hapus lembar jawaban siswa
        const { error: delErr } = await supabase
          .from('student_answers')
          .delete()
          .in('subtest_attempt_id', subIds)

        if (delErr) {
          console.warn('Delete student answers warning:', delErr)
        }

        // Reset status subtes menjadi not_started
        const { error: updSubErr } = await supabase
          .from('subtest_attempts')
          .update({
            status: 'not_started',
            score: null,
            correct_count: 0,
            wrong_count: 0,
            unanswered_count: 0,
            started_at: null,
            finished_at: null,
          })
          .in('id', subIds)

        if (updSubErr) throw updSubErr

        // Reset riwayat pelanggaran anti-curang (database & localStorage)
        try {
          await supabase
            .from('subtest_attempts')
            .update({
              violation_count: 0,
              is_penalized: false,
            })
            .in('id', subIds)
        } catch {
          // Abaikan jika kolom belum tersedia
        }

        subIds.forEach((subId) => {
          localStorage.removeItem(`tryout_violations_${subId}`)
          localStorage.removeItem(`tryout_penalized_${subId}`)
        })
      }

      // 2. Reset status tryout attempt menjadi in_progress
      const { error: updAttErr } = await supabase
        .from('tryout_attempts')
        .update({
          status: 'in_progress',
          finished_at: null,
          total_score: null,
        })
        .eq('id', attemptId)

      if (updAttErr) throw updAttErr

      // 3. Reset state store quiz
      useQuizStore.getState().resetQuiz()

      toast.success('Ujian berhasil direset! Silakan mulai kembali.')

      const targetSessionId = attempt?.session_id || attempt?.tryout_sessions?.id
      if (targetSessionId) {
        navigate({ to: `/tryout/${targetSessionId}` })
      } else {
        navigate({ to: '/' })
      }
    } catch (err: any) {
      console.error('Error restarting exam:', err)
      toast.error('Gagal mulai ulang ujian: ' + (err.message || 'Terjadi kesalahan'))
    } finally {
      setIsRestarting(false)
      setShowConfirmRestart(false)
    }
  }

  const getFeedbackMessage = (score: number) => {
    if (score >= 85) {
      return {
        title: 'Luar Biasa!',
        desc: 'Kerja kerasmu membuahkan hasil yang sangat memuaskan. Pertahankan prestasimu!',
        colorClass: 'text-emerald-800 dark:text-emerald-100',
        bgColorClass: 'bg-emerald-50 dark:bg-emerald-800/85 text-emerald-950 dark:text-white border border-emerald-200 dark:border-transparent',
      }
    }
    if (score >= 70) {
      return {
        title: 'Bagus Sekali!',
        desc: 'Kamu sudah memahami sebagian besar materi dengan baik. Terus belajar untuk nilai sempurna!',
        colorClass: 'text-blue-800 dark:text-blue-100',
        bgColorClass: 'bg-blue-50 dark:bg-blue-800/85 text-blue-950 dark:text-white border border-blue-200 dark:border-transparent',
      }
    }
    if (score >= 50) {
      return {
        title: 'Cukup Baik!',
        desc: 'Hasil yang lumayan. Pelajari kembali materi yang masih keliru agar nilaimu lebih tinggi.',
        colorClass: 'text-amber-800 dark:text-amber-100',
        bgColorClass: 'bg-amber-50 dark:bg-amber-800/85 text-amber-950 dark:text-white border border-amber-200 dark:border-transparent',
      }
    }
    return {
      title: 'Tetap Semangat!',
      desc: 'Jangan berkecil hati. Jadikan hasil ini sebagai motivasi untuk belajar lebih giat lagi!',
      colorClass: 'text-red-800 dark:text-red-100',
      bgColorClass: 'bg-red-50 dark:bg-red-800/85 text-red-950 dark:text-white border border-red-200 dark:border-transparent',
    }
  }

  if (isLoading) {
    return (
      <div className="relative min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 overflow-hidden text-slate-800 dark:text-slate-100">
        <GridPattern width={40} height={40} className="opacity-15 dark:opacity-[0.04] stroke-slate-300/40 dark:stroke-slate-800" />
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-slate-200 dark:border-slate-800 border-t-blue-600 dark:border-t-blue-400 rounded-full animate-spin" />
          <p className="text-slate-500 dark:text-slate-400 text-sm font-semibold">Memuat Hasil Ujian...</p>
        </div>
      </div>
    )
  }

  const finalScore = attempt?.total_score || 0
  const feedback = getFeedbackMessage(finalScore)

  return (
    <div className="relative min-h-screen bg-slate-50 dark:bg-slate-950 pb-16 overflow-hidden text-slate-800 dark:text-slate-100">
      <GridPattern width={40} height={40} className="opacity-15 dark:opacity-[0.04] stroke-slate-300/40 dark:stroke-slate-800" />
      
      {/* Header */}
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
              <span className="text-xs font-bold text-slate-800 dark:text-slate-100 tracking-tight uppercase hidden sm:inline">
                SD Negeri 2 Karangtengah
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-3xl mx-auto px-4 mt-6 sm:mt-8">
        
        {/* Navigation Tabs (Summary vs Review) */}
        <div className="flex justify-center mb-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-1.5 rounded-2xl shadow-sm flex items-center gap-1">
            <button
              onClick={() => setActiveTab('summary')}
              className={`py-2 px-4 sm:px-5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                activeTab === 'summary'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Ringkasan Nilai
            </button>
            <button
              onClick={() => setActiveTab('review')}
              className={`py-2 px-4 sm:px-5 rounded-xl font-bold text-xs transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'review'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <HiOutlineClipboardDocumentCheck className="w-4 h-4" />
              <span>Pembahasan Soal</span>
            </button>
          </div>
        </div>

        {activeTab === 'summary' ? (
          <>
            {/* Main Score Board */}
            <section className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200/60 dark:border-slate-800 text-center relative overflow-hidden">
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-blue-50/50 dark:text-blue-900/10 opacity-10 pointer-events-none">
                <HiOutlineTrophy className="w-80 h-80" />
              </div>

              <div className="relative z-10">
                <span className="bg-blue-100 dark:bg-blue-700 text-blue-800 dark:text-white text-[10px] px-3.5 py-1 rounded-full font-bold uppercase tracking-wider border border-blue-200 dark:border-transparent">
                  {tryout?.title}
                </span>
                
                <h1 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mt-6">
                  Nilai Akhir Ujian
                </h1>

                <div className="w-32 h-32 sm:w-36 sm:h-36 rounded-full bg-slate-50 dark:bg-slate-800 border-4 border-blue-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 flex flex-col items-center justify-center mx-auto my-6 shadow-sm">
                  <span className="text-3xl sm:text-4xl font-extrabold text-blue-700 dark:text-blue-300 font-mono leading-none tracking-tight">
                    {finalScore.toFixed(1)}
                  </span>
                  <span className="text-[10px] font-bold text-slate-400 mt-1.5 uppercase tracking-wide">Skor Maks 100</span>
                </div>

                <div className={`max-w-md mx-auto p-4 rounded-2xl border text-center ${feedback.bgColorClass}`}>
                  <h3 className={`font-bold text-base ${feedback.colorClass}`}>
                    {feedback.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-200 mt-1 leading-relaxed">
                    {feedback.desc}
                  </p>
                </div>

                {/* Restart button (hanya tampil jika tryout masih aktif) */}
                {Boolean(tryout?.is_active) && (
                  <div className="mt-5 flex justify-center">
                    <button
                      id="btn-restart-exam"
                      type="button"
                      onClick={() => setShowConfirmRestart(true)}
                      className="py-3 px-6 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-2xl cursor-pointer shadow-md hover:shadow-red-500/10 active:scale-95 transition-all flex items-center gap-2"
                    >
                      <span>Mulai Ulang Ujian</span>
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Subtests Breakdown Cards */}
            <section className="mt-8">
              <h2 className="text-sm font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest px-1 mb-4">
                Rincian Nilai per Subtes
              </h2>

              <div className={`grid grid-cols-1 ${subtestAttempts.length > 1 ? 'md:grid-cols-2' : 'max-w-md mx-auto'} gap-4`}>
                {subtestAttempts.map((sub: any) => {
                  const subScore = sub.score || 0
                  const maxSubScore = Math.round(100 / (subtestAttempts.length || 1))
                  const subViolations = Math.max(
                    sub.violation_count || 0,
                    Number(localStorage.getItem(`tryout_violations_${sub.id}`) || 0)
                  )
                  const subPenalized =
                    Boolean(sub.is_penalized) ||
                    localStorage.getItem(`tryout_penalized_${sub.id}`) === 'true' ||
                    subViolations > 3

                  return (
                    <div key={sub.id} className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/60 dark:border-slate-800 shadow-sm">
                      <div className="flex justify-between items-start mb-4">
                        <div>
                          <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">
                            {sub.subject?.name}
                          </h3>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span className="text-[10px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-full font-bold text-slate-500 dark:text-slate-400 font-mono uppercase">
                              Kode: {sub.subject?.code}
                            </span>
                            {subPenalized ? (
                              <span className="text-[10px] bg-red-100 dark:bg-red-700 border border-red-200 dark:border-transparent px-2 py-0.5 rounded-full font-bold text-red-800 dark:text-white uppercase">
                                Sanksi Auto-Submit ({subViolations}x Pelanggaran)
                              </span>
                            ) : subViolations > 0 ? (
                              <span className="text-[10px] bg-amber-100 dark:bg-amber-700 border border-amber-200 dark:border-transparent px-2 py-0.5 rounded-full font-bold text-amber-900 dark:text-white uppercase">
                                Pelanggaran: {subViolations}x
                              </span>
                            ) : null}
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] text-slate-400 block font-bold">Skor (Maks {maxSubScore})</span>
                          <span className="text-2xl font-bold text-blue-700 dark:text-blue-300 font-mono leading-none">
                            {subScore.toFixed(1)}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center text-xs font-bold pt-3 border-t border-slate-100 dark:border-slate-800">
                        <div className="bg-emerald-50 dark:bg-emerald-700 p-2.5 rounded-xl border border-emerald-200 dark:border-transparent">
                          <span className="text-emerald-700 dark:text-white block text-base font-bold font-mono">
                            {sub.correct_count}
                          </span>
                          <span className="text-[10px] text-emerald-700 dark:text-emerald-100 uppercase">Benar</span>
                        </div>
                        <div className="bg-red-50 dark:bg-red-700 p-2.5 rounded-xl border border-red-200 dark:border-transparent">
                          <span className="text-red-700 dark:text-white block text-base font-bold font-mono">
                            {sub.wrong_count}
                          </span>
                          <span className="text-[10px] text-red-700 dark:text-red-100 uppercase">Salah</span>
                        </div>
                        <div className="bg-slate-50 dark:bg-slate-800/70 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700">
                          <span className="text-slate-600 dark:text-slate-300 block text-base font-bold font-mono">
                            {sub.unanswered_count}
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase">Kosong</span>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>

            {/* Tryout Ranking Table */}
            <section className="mt-8">
              <h2 className="text-sm font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest px-1 mb-4">
                Peringkat Tryout ({rankings.length} Peserta)
              </h2>

              {rankings.length === 0 ? (
                <div className="text-center py-12 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800">
                  <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">Belum ada peringkat untuk tryout ini</p>
                </div>
              ) : (
                <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-x-auto">
                  <table className="w-full text-left text-sm border-collapse min-w-[440px]">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 font-bold uppercase tracking-wider text-center">
                        <th className="py-3 px-4 w-20">Peringkat</th>
                        <th className="py-3 px-4 text-left">Nama Siswa</th>
                        <th className="py-3 px-4 w-28 text-right">Skor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-200">
                      {rankings.map((r, idx) => {
                        const isOwnRow = r.student_name === (profile?.full_name || user?.email?.split('@')[0])
                        return (
                          <tr key={`${r.rank}-${r.student_name}-${idx}`} className={`hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors ${isOwnRow ? 'bg-blue-50/50 dark:bg-slate-800/90 font-bold' : ''}`}>
                            <td className="py-3.5 px-4 text-center font-bold font-mono">{r.rank}</td>
                            <td className="py-3.5 px-4 text-slate-800 dark:text-slate-100">
                              <span>{r.student_name}</span>
                              {isOwnRow && (
                                <span className="ml-2 text-[9px] bg-blue-600 dark:bg-blue-700 text-white font-bold px-2 py-0.5 rounded-full border-transparent uppercase">
                                  Anda
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-right font-extrabold text-blue-700 dark:text-blue-300 font-mono">{r.score.toFixed(1)}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        ) : (
          /* Review Mode (Pembahasan Soal) */
          <section className="space-y-6">
            {/* Subtest Selector Pills */}
            <div className="flex gap-2 justify-center flex-wrap">
              {subtestAttempts.map((sub) => (
                <button
                  key={sub.id}
                  onClick={() => setSelectedSubtestId(sub.id)}
                  className={`py-2 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    selectedSubtestId === sub.id
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {sub.subject?.name}
                </button>
              ))}
            </div>

            {/* Questions List */}
            {reviewQuestions.length === 0 ? (
              <div className="text-center py-12 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800">
                <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">Memuat pembahasan soal...</p>
              </div>
            ) : (
              <div className="space-y-4">
                {reviewQuestions.map((q) => {
                  return (
                    <div
                      key={q.id}
                      className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4"
                    >
                      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 flex-wrap gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-sm text-slate-800 dark:text-slate-100">
                            Soal Nomor {q.examNumber ?? q.question_number}
                          </span>
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                            Bank #{q.question_number}
                          </span>
                        </div>
                        {q.isUnanswered ? (
                          <span className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1 border border-slate-200 dark:border-slate-700">
                            <HiOutlineMinusCircle className="w-4 h-4" />
                            Tidak Dijawab
                          </span>
                        ) : q.isCorrect ? (
                          <span className="bg-emerald-100 dark:bg-emerald-700 text-emerald-800 dark:text-white text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1 border border-emerald-200 dark:border-transparent">
                            <HiOutlineCheckCircle className="w-4 h-4" />
                            Jawaban Benar
                          </span>
                        ) : (
                          <span className="bg-red-100 dark:bg-red-700 text-red-800 dark:text-white text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1 border border-red-200 dark:border-transparent">
                            <HiOutlineXCircle className="w-4 h-4" />
                            Jawaban Salah
                          </span>
                        )}
                      </div>

                      {q.question_image_url && (
                        <div className="max-w-md mx-auto p-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                          <img
                            src={q.question_image_url}
                            alt={`Soal ${q.question_number}`}
                            className="max-h-60 mx-auto object-contain rounded-lg"
                          />
                        </div>
                      )}

                      <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                        {q.question_text}
                      </p>

                      <div className="space-y-2 pt-2">
                        {q.answer_options?.map((opt: any) => {
                          const isStudentSelected = q.studentAnswer === opt.option_label
                          const isTheCorrectAnswer = q.correct_answer === opt.option_label

                          let optionStyle = 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                          if (isTheCorrectAnswer) {
                            optionStyle = 'bg-emerald-50 dark:bg-emerald-800/85 border-emerald-300 dark:border-transparent text-emerald-950 dark:text-white font-semibold'
                          } else if (isStudentSelected && !isTheCorrectAnswer) {
                            optionStyle = 'bg-red-50 dark:bg-red-800/85 border-red-300 dark:border-transparent text-red-950 dark:text-white line-through'
                          }

                          return (
                            <div
                              key={opt.id}
                              className={`p-3 rounded-xl border flex items-start gap-3 text-xs leading-relaxed ${optionStyle}`}
                            >
                              <span className="font-bold w-6 h-6 rounded-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 flex items-center justify-center shrink-0 text-slate-700 dark:text-slate-200">
                                {opt.option_label}
                              </span>
                              <div className="flex-1">
                                <span>{opt.option_text}</span>
                                {opt.option_image_url && (
                                  <img
                                    src={opt.option_image_url}
                                    alt={`Pilihan ${opt.option_label}`}
                                    className="max-h-20 mt-1 object-contain rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                                  />
                                )}
                              </div>
                              {isTheCorrectAnswer && (
                                <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-200 shrink-0">
                                  Jawaban Benar
                                </span>
                              )}
                              {isStudentSelected && !isTheCorrectAnswer && (
                                <span className="text-[10px] uppercase font-bold text-red-600 dark:text-red-200 shrink-0">
                                  Jawaban Anda
                                </span>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        )}

        {/* Footer action */}
        <div className="text-center mt-10 sm:mt-12 flex justify-center gap-4">
          <button
            onClick={() => navigate({ to: '/' })}
            className="py-3 px-6 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl shadow-sm transition-all cursor-pointer active:scale-95 flex items-center gap-2 text-xs sm:text-sm"
          >
            <HiOutlineArrowLeft className="w-4 h-4" />
            <span>Kembali ke Beranda</span>
          </button>
        </div>
      </main>

      {/* Confirmation Modal for Mulai Ulang Ujian */}
      {showConfirmRestart && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-slate-200/60 dark:border-slate-800 text-center">
            <div className="inline-flex items-center justify-center w-14 h-14 bg-red-100 dark:bg-red-700 border border-red-200 dark:border-transparent text-red-700 dark:text-white rounded-full mb-4">
              <HiOutlineExclamationTriangle className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-black text-slate-800 dark:text-slate-100">
              Mulai Ulang Ujian?
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed my-4">
              Apakah Anda yakin ingin mulai ulang ujian ini? Seluruh lembar jawaban Anda pada sesi ini akan direset dan Anda dapat mengerjakan ulang dari awal.
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowConfirmRestart(false)}
                disabled={isRestarting}
                className="flex-1 py-3 px-4 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-2xl transition-all cursor-pointer text-xs sm:text-sm"
              >
                Batal
              </button>
              <button
                id="btn-confirm-restart"
                type="button"
                onClick={handleRestartExam}
                disabled={isRestarting}
                className="flex-1 py-3 px-4 bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white font-bold rounded-2xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer text-xs sm:text-sm"
              >
                {isRestarting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Mereset...</span>
                  </>
                ) : (
                  <span>Ya, Mulai Ulang</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
