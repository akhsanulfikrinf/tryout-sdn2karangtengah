import { useState, useEffect, useRef, useMemo } from 'react'
import { supabase, isSupabaseConfigured, uploadFile } from '@/lib/supabase'
import { processImage, generateImageFileName } from '@/utils/imageUtils'
import { useDebounce } from '@/hooks'
import { QUESTION_BANK_CAPACITY } from '@/utils/examRandomizer'
import toast from 'react-hot-toast'
import {
  HiOutlineCloudArrowUp,
  HiOutlineTrash,
  HiOutlineCheck,
  HiOutlineQuestionMarkCircle,
} from 'react-icons/hi2'

interface QuestionBankProps {
  onOpenGuide?: () => void
}

export default function QuestionBank({ onOpenGuide }: QuestionBankProps = {}) {
  const [tryouts, setTryouts] = useState<any[]>([])
  const [selectedTryoutId, setSelectedTryoutId] = useState<string>('')
  const [availableSubtests, setAvailableSubtests] = useState<any[]>([])
  const [selectedSubtestId, setSelectedSubtestId] = useState<string>('')
  const [questionNumber, setQuestionNumber] = useState<number>(1)
  const [activeRange, setActiveRange] = useState<'1-25' | '26-50' | '51-75' | '76-100' | 'all'>('1-25')
  const [filledQuestions, setFilledQuestions] = useState<number[]>([])

  // Question form state
  const [questionText, setQuestionText] = useState('')
  const [questionImageUrl, setQuestionImageUrl] = useState('')
  const [correctAnswer, setCorrectAnswer] = useState<'A' | 'B' | 'C' | 'D'>('A')
  const [options, setOptions] = useState<Record<'A' | 'B' | 'C' | 'D', string>>({
    A: '',
    B: '',
    C: '',
    D: '',
  })
  const [optionImages, setOptionImages] = useState<Record<'A' | 'B' | 'C' | 'D', string>>({
    A: '',
    B: '',
    C: '',
    D: '',
  })

  // Mode and existing IDs
  const [isEditMode, setIsEditMode] = useState<boolean>(false)
  const [existingQuestionId, setExistingQuestionId] = useState<string | null>(null)
  const [, setExistingOptionIds] = useState<Record<string, string>>({})

  // Autosave & draft tracking
  const [saveStatus, setSaveStatus] = useState<'idle' | 'unsaved' | 'saving' | 'saved'>('idle')
  const [lastSavedTime, setLastSavedTime] = useState<string>('')
  const [isFormDirty, setIsFormDirty] = useState(false)
  const isSavingRef = useRef(false)

  // Uploading states
  const [isUploadingImage, setIsUploadingImage] = useState(false)
  const [isUploadingOptionImage, setIsUploadingOptionImage] = useState<Record<string, boolean>>({
    A: false,
    B: false,
    C: false,
    D: false,
  })
  const [isSaving, setIsSaving] = useState(false)

  // Local Draft Storage Helpers
  const getDraftKey = (subtestId: string, qNum: number) => `tryout_draft_${subtestId}_${qNum}`

  const saveLocalDraft = (partial?: Partial<{
    questionText: string
    questionImageUrl: string
    correctAnswer: 'A' | 'B' | 'C' | 'D'
    options: Record<'A' | 'B' | 'C' | 'D', string>
    optionImages: Record<'A' | 'B' | 'C' | 'D', string>
  }>) => {
    if (!selectedSubtestId) return
    try {
      const data = {
        questionText: partial?.questionText ?? questionText,
        questionImageUrl: partial?.questionImageUrl ?? questionImageUrl,
        correctAnswer: partial?.correctAnswer ?? correctAnswer,
        options: partial?.options ?? options,
        optionImages: partial?.optionImages ?? optionImages,
        updatedAt: Date.now(),
      }
      localStorage.setItem(getDraftKey(selectedSubtestId, questionNumber), JSON.stringify(data))
    } catch {
      // Abaikan jika quota penyimpanan lokal penuh
    }
  }

  const clearLocalDraft = (subtestId: string, qNum: number) => {
    try {
      localStorage.removeItem(getDraftKey(subtestId, qNum))
    } catch {
      // Abaikan
    }
  }

  const getNowTimeString = () => {
    const d = new Date()
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }

  // 1. Fetch active tryouts list
  useEffect(() => {
    const fetchTryouts = async () => {
      if (!isSupabaseConfigured) return
      try {
        const { data } = await supabase
          .from('tryouts')
          .select('id, title')
          .order('created_at', { ascending: false })

        if (data && data.length > 0) {
          setTryouts(data)
          if (!selectedTryoutId) {
            setSelectedTryoutId(data[0].id)
          }
        }
      } catch (err) {
        console.error('Error fetching tryouts in QuestionBank:', err)
      }
    }

    fetchTryouts()
  }, [])

  // 2. Fetch available subtests for selected tryout
  useEffect(() => {
    const fetchSubtests = async () => {
      if (!selectedTryoutId || !isSupabaseConfigured) {
        setAvailableSubtests([])
        setSelectedSubtestId('')
        return
      }

      try {
        const { data: subtests } = await supabase
          .from('tryout_subtests')
          .select('id, subject_id, display_order, subjects(id, name, code)')
          .eq('tryout_id', selectedTryoutId)
          .order('display_order', { ascending: true })

        if (subtests && subtests.length > 0) {
          setAvailableSubtests(subtests)
          setSelectedSubtestId((prev) => {
            const exists = subtests.some((s) => s.id === prev)
            return exists ? prev : subtests[0].id
          })
        } else {
          setAvailableSubtests([])
          setSelectedSubtestId('')
        }
      } catch (err) {
        console.error('Error fetching subtests in QuestionBank:', err)
      }
    }

    fetchSubtests()
  }, [selectedTryoutId])

  // 3. Load filled questions for grid indicator
  const loadFilledQuestions = async () => {
    if (!selectedSubtestId || !isSupabaseConfigured) {
      setFilledQuestions([])
      return
    }

    try {
      const { data: qList } = await supabase
        .from('questions')
        .select('question_number')
        .eq('subtest_id', selectedSubtestId)

      if (qList) {
        setFilledQuestions(qList.map((q) => q.question_number))
      } else {
        setFilledQuestions([])
      }
    } catch (err) {
      console.error('Error loading filled questions:', err)
    }
  }

  useEffect(() => {
    loadFilledQuestions()
  }, [selectedSubtestId])

  // 4. Load question data on select (Database first, Local Draft fallback)
  useEffect(() => {
    const loadSelectedQuestion = async () => {
      if (!selectedSubtestId || !isSupabaseConfigured) {
        resetForm()
        return
      }

      try {
        const { data: q, error } = await supabase
          .from('questions')
          .select('*, answer_options(*)')
          .eq('subtest_id', selectedSubtestId)
          .eq('question_number', questionNumber)
          .single()

        if (!error && q) {
          setQuestionText(q.question_text || '')
          setQuestionImageUrl(q.question_image_url || '')
          setCorrectAnswer(q.correct_answer as any)
          setExistingQuestionId(q.id)
          setIsEditMode(true)

          const loadedOptions: Record<'A' | 'B' | 'C' | 'D', string> = { A: '', B: '', C: '', D: '' }
          const loadedOptionImages: Record<'A' | 'B' | 'C' | 'D', string> = { A: '', B: '', C: '', D: '' }
          const loadedOptionIds: Record<string, string> = {}

          if (q.answer_options && Array.isArray(q.answer_options)) {
            q.answer_options.forEach((opt: any) => {
              const label = opt.option_label as 'A' | 'B' | 'C' | 'D'
              if (label in loadedOptions) {
                loadedOptions[label] = opt.option_text || ''
                loadedOptionImages[label] = opt.option_image_url || ''
                loadedOptionIds[label] = opt.id
              }
            })
          }

          setOptions(loadedOptions)
          setOptionImages(loadedOptionImages)
          setExistingOptionIds(loadedOptionIds)

          setIsFormDirty(false)
          setSaveStatus('saved')
          clearLocalDraft(selectedSubtestId, questionNumber)
        } else {
          // Jika belum ada di DB, periksa apakah ada draf lokal tersimpan
          const draftRaw = localStorage.getItem(getDraftKey(selectedSubtestId, questionNumber))
          if (draftRaw) {
            try {
              const draft = JSON.parse(draftRaw)
              setQuestionText(draft.questionText || '')
              setQuestionImageUrl(draft.questionImageUrl || '')
              setCorrectAnswer(draft.correctAnswer || 'A')
              setOptions(draft.options || { A: '', B: '', C: '', D: '' })
              setOptionImages(draft.optionImages || { A: '', B: '', C: '', D: '' })
              setExistingOptionIds({})
              setExistingQuestionId(null)
              setIsEditMode(false)
              setIsFormDirty(true)
              setSaveStatus('unsaved')
              return
            } catch {
              // Abaikan jika draf corrupt
            }
          }

          resetForm()
        }
      } catch (err) {
        console.error('Error loading question:', err)
        resetForm()
      }
    }

    loadSelectedQuestion()
  }, [selectedSubtestId, questionNumber])

  const resetForm = () => {
    setQuestionText('')
    setQuestionImageUrl('')
    setCorrectAnswer('A')
    setOptions({ A: '', B: '', C: '', D: '' })
    setOptionImages({ A: '', B: '', C: '', D: '' })
    setExistingOptionIds({})
    setIsEditMode(false)
    setExistingQuestionId(null)
    setIsFormDirty(false)
    setSaveStatus('idle')
  }

  // Core Save / Autosave Function
  const executeSave = async (optionsParam?: { isAuto?: boolean }) => {
    const isAuto = optionsParam?.isAuto ?? false

    if (!selectedSubtestId) {
      if (!isAuto) toast.error('Pilih subtes terlebih dahulu')
      return false
    }

    const hasContent = questionText.trim() !== '' || questionImageUrl !== ''
    if (!hasContent) {
      if (!isAuto) toast.error('Mohon isi teks soal atau unggah gambar stimulus')
      return false
    }

    if (isSavingRef.current) return false
    isSavingRef.current = true
    setIsSaving(true)
    setSaveStatus('saving')

    try {
      // Upsert soal ke Supabase
      const { data: savedQ, error: qErr } = await supabase
        .from('questions')
        .upsert(
          {
            subtest_id: selectedSubtestId,
            question_number: questionNumber,
            question_text: questionText.trim(),
            question_image_url: questionImageUrl || null,
            correct_answer: correctAnswer,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'subtest_id,question_number' }
        )
        .select('id')
        .single()

      if (qErr) throw qErr

      const qId = savedQ.id
      setExistingQuestionId(qId)
      setIsEditMode(true)

      // Upsert opsi jawaban (A, B, C, D)
      const optionsPayload = (['A', 'B', 'C', 'D'] as const).map((label) => ({
        question_id: qId,
        option_label: label,
        option_text: options[label]?.trim() || '',
        option_image_url: optionImages[label] || null,
      }))

      const { data: savedOpts, error: optErr } = await supabase
        .from('answer_options')
        .upsert(optionsPayload, { onConflict: 'question_id,option_label' })
        .select('id, option_label')

      if (optErr) throw optErr

      if (savedOpts && Array.isArray(savedOpts)) {
        const optMap: Record<string, string> = {}
        savedOpts.forEach((o: any) => {
          optMap[o.option_label] = o.id
        })
        setExistingOptionIds(optMap)
      }

      // Bersihkan draf lokal karena sudah aman di DB
      clearLocalDraft(selectedSubtestId, questionNumber)

      setIsFormDirty(false)
      setSaveStatus('saved')
      setLastSavedTime(getNowTimeString())

      if (!isAuto) {
        toast.success(`Soal nomor ${questionNumber} berhasil disimpan!`)
      }

      await loadFilledQuestions()
      return true
    } catch (err: any) {
      console.error('Error saving question:', err)
      setSaveStatus('unsaved')
      if (!isAuto) {
        toast.error('Gagal menyimpan soal: ' + (err.message || 'Terjadi kesalahan'))
      }
      return false
    } finally {
      setIsSaving(false)
      isSavingRef.current = false
    }
  }

  // Debounced Autosave Trigger (1.5 detik setelah berhenti mengetik)
  const debouncedFormData = useDebounce(
    useMemo(
      () => ({
        questionText,
        questionImageUrl,
        correctAnswer,
        options,
        optionImages,
      }),
      [questionText, questionImageUrl, correctAnswer, options, optionImages]
    ),
    1500
  )

  useEffect(() => {
    if (!isFormDirty || !selectedSubtestId || isSavingRef.current) return
    if (!debouncedFormData.questionText.trim() && !debouncedFormData.questionImageUrl) return

    executeSave({ isAuto: true })
  }, [debouncedFormData])

  const syncRangeForNumber = (num: number) => {
    setActiveRange((prev) => {
      if (prev === 'all') return 'all'
      if (num <= 25) return '1-25'
      if (num <= 50) return '26-50'
      if (num <= 75) return '51-75'
      return '76-100'
    })
  }

  // Perpindahan Nomor Soal: Flush Simpan Dulu Sebelum Pindah
  const handleSelectQuestionNumber = async (nextNum: number) => {
    if (nextNum === questionNumber || nextNum < 1 || nextNum > QUESTION_BANK_CAPACITY) return

    if (isFormDirty && (questionText.trim() || questionImageUrl)) {
      await executeSave({ isAuto: true })
    }

    setQuestionNumber(nextNum)
    syncRangeForNumber(nextNum)
  }

  // Perpindahan Subtes: Flush Simpan Dulu Sebelum Pindah
  const handleSelectSubtest = async (nextSubtestId: string) => {
    if (nextSubtestId === selectedSubtestId) return

    if (isFormDirty && (questionText.trim() || questionImageUrl)) {
      await executeSave({ isAuto: true })
    }

    setSelectedSubtestId(nextSubtestId)
    setQuestionNumber(1)
    syncRangeForNumber(1)
  }

  // Warning jika menutup browser saat ada perubahan yang belum tersimpan
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isFormDirty) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [isFormDirty])

  // Image Upload Handlers
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setIsUploadingImage(true)
    try {
      const processedFile = await processImage(file)
      const fileName = generateImageFileName(file.name)
      const publicUrl = await uploadFile('question-images', fileName, processedFile)
      setQuestionImageUrl(publicUrl)
      setIsFormDirty(true)
      setSaveStatus('unsaved')
      saveLocalDraft({ questionImageUrl: publicUrl })
      toast.success('Gambar stimulus berhasil diunggah')
    } catch (err: any) {
      toast.error(err.message || 'Gagal mengunggah gambar')
    } finally {
      setIsUploadingImage(false)
    }
  }

  const handleOptionImageUpload = async (label: 'A' | 'B' | 'C' | 'D', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setIsUploadingOptionImage((prev) => ({ ...prev, [label]: true }))
    try {
      const processedFile = await processImage(file)
      const fileName = generateImageFileName(file.name)
      const publicUrl = await uploadFile('question-images', fileName, processedFile)
      const nextOptionImages = { ...optionImages, [label]: publicUrl }
      setOptionImages(nextOptionImages)
      setIsFormDirty(true)
      setSaveStatus('unsaved')
      saveLocalDraft({ optionImages: nextOptionImages })
      toast.success(`Gambar Pilihan ${label} berhasil diunggah`)
    } catch (err: any) {
      toast.error(err.message || 'Gagal mengunggah gambar pilihan')
    } finally {
      setIsUploadingOptionImage((prev) => ({ ...prev, [label]: false }))
    }
  }

  // Delete Question
  const handleDeleteQuestion = async () => {
    if (!existingQuestionId) {
      clearLocalDraft(selectedSubtestId, questionNumber)
      resetForm()
      toast.success(`Draf soal nomor ${questionNumber} dibersihkan`)
      return
    }

    if (!confirm(`Hapus soal nomor ${questionNumber}?`)) return

    try {
      const { error } = await supabase.from('questions').delete().eq('id', existingQuestionId)
      if (error) throw error

      clearLocalDraft(selectedSubtestId, questionNumber)
      toast.success(`Soal nomor ${questionNumber} berhasil dihapus`)
      resetForm()
      await loadFilledQuestions()
    } catch (err: any) {
      console.error(err)
      toast.error('Gagal menghapus soal')
    }
  }

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-6 md:p-8 border border-slate-200/60 dark:border-slate-800 shadow-sm space-y-8">
      {/* Top Selector: Tryout & Subject */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-6 border-b border-slate-100 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">Bank Soal Tryout</h2>
            {onOpenGuide && (
              <button
                type="button"
                onClick={onOpenGuide}
                className="py-1 px-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <HiOutlineQuestionMarkCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Petunjuk</span>
              </button>
            )}
          </div>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
            Kelola hingga {QUESTION_BANK_CAPACITY} butir bank soal per subtes dengan autosave otomatis. Saat ujian, soal diambil acak sesuai kuota subtes (default 30 soal).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Tryout Select */}
          <select
            value={selectedTryoutId}
            onChange={(e) => {
              setSelectedTryoutId(e.target.value)
              setQuestionNumber(1)
            }}
            className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-600"
          >
            {tryouts.map((t) => (
              <option key={t.id} value={t.id} className="dark:bg-slate-800 dark:text-slate-200">
                {t.title}
              </option>
            ))}
          </select>

          {/* Subtest Toggle */}
          <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            {availableSubtests.length === 0 ? (
              <span className="py-1.5 px-3 text-xs text-slate-400 dark:text-slate-500 font-semibold">
                Tidak ada subtes
              </span>
            ) : (
              availableSubtests.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => handleSelectSubtest(st.id)}
                  className={`py-1.5 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    selectedSubtestId === st.id
                      ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {st.subjects?.name || 'Subtes'}
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Question Number 1 - 100 Interactive Grid */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
          <span className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
            Pilih Nomor Soal (Bank Soal 1 - {QUESTION_BANK_CAPACITY}):
          </span>
          <div className="flex items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
              Sudah Terisi ({filledQuestions.length}/{QUESTION_BANK_CAPACITY})
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-200 dark:bg-slate-700" />
              Kosong ({Math.max(0, QUESTION_BANK_CAPACITY - filledQuestions.length)})
            </span>
          </div>
        </div>

        {/* Range Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: '1-25', label: '1 - 25', start: 1, end: 25 },
              { id: '26-50', label: '26 - 50', start: 26, end: 50 },
              { id: '51-75', label: '51 - 75', start: 51, end: 75 },
              { id: '76-100', label: '76 - 100', start: 76, end: 100 },
              { id: 'all', label: `Semua (1-${QUESTION_BANK_CAPACITY})`, start: 1, end: QUESTION_BANK_CAPACITY },
            ] as const
          ).map((range) => {
            const filledInRange = filledQuestions.filter(
              (n) => n >= range.start && n <= range.end
            ).length
            const rangeSize = range.end - range.start + 1
            const isActiveRange = activeRange === range.id

            return (
              <button
                key={range.id}
                type="button"
                onClick={() => setActiveRange(range.id)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5 border ${
                  isActiveRange
                    ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                <span>{range.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${
                    isActiveRange
                      ? 'bg-white/20 text-white'
                      : filledInRange === rangeSize
                      ? 'bg-emerald-100 dark:bg-emerald-700 text-emerald-800 dark:text-white'
                      : 'bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {filledInRange}/{rangeSize}
                </span>
              </button>
            )
          })}
        </div>

        <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200/80 dark:border-slate-800 max-h-72 overflow-y-auto">
          {(() => {
            const rangeBounds: Record<typeof activeRange, [number, number]> = {
              '1-25': [1, 25],
              '26-50': [26, 50],
              '51-75': [51, 75],
              '76-100': [76, 100],
              all: [1, QUESTION_BANK_CAPACITY],
            }
            const [startNum, endNum] = rangeBounds[activeRange]
            return Array.from({ length: endNum - startNum + 1 }, (_, i) => startNum + i)
          })().map((num) => {
            const isFilled = filledQuestions.includes(num)
            const isSelected = questionNumber === num

            return (
              <button
                key={num}
                type="button"
                onClick={() => handleSelectQuestionNumber(num)}
                className={`h-10 rounded-xl font-bold text-xs transition-all cursor-pointer relative flex items-center justify-center ${
                  isSelected
                    ? 'bg-blue-600 text-white shadow-md ring-2 ring-blue-600/30 scale-105 z-10'
                    : isFilled
                    ? 'bg-emerald-100 dark:bg-emerald-700 text-emerald-800 dark:text-white border border-emerald-300 dark:border-transparent hover:bg-emerald-200 dark:hover:bg-emerald-600'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <span>{num}</span>
                {isFilled && !isSelected && (
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-emerald-600 rounded-full border-2 border-white dark:border-slate-800" />
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Question Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          executeSave({ isAuto: false })
        }}
        className="space-y-6 pt-4 border-t border-slate-100 dark:border-slate-800"
      >
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-3">
            <span className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
              Form Soal Nomor {questionNumber} {isEditMode ? '(Mode Edit)' : '(Soal Baru)'}
            </span>

            {/* Autosave Status Indicator */}
            {saveStatus === 'saving' && (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-800 dark:text-white bg-blue-100 dark:bg-blue-700 px-2.5 py-1 rounded-full border border-blue-200 dark:border-transparent">
                <div className="w-3 h-3 border-2 border-white/50 border-t-white rounded-full animate-spin" />
                Menyimpan draf...
              </span>
            )}
            {saveStatus === 'saved' && (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-800 dark:text-white bg-emerald-100 dark:bg-emerald-700 px-2.5 py-1 rounded-full border border-emerald-200 dark:border-transparent">
                <HiOutlineCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-white" />
                Tersimpan otomatis {lastSavedTime ? `(${lastSavedTime})` : ''}
              </span>
            )}
            {saveStatus === 'unsaved' && (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-900 dark:text-white bg-amber-100 dark:bg-amber-700 px-2.5 py-1 rounded-full border border-amber-200 dark:border-transparent">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                Mengetik...
              </span>
            )}
          </div>

          {isEditMode && (
            <button
              type="button"
              onClick={handleDeleteQuestion}
              className="text-xs text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 font-bold flex items-center gap-1 cursor-pointer"
            >
              <HiOutlineTrash className="w-3.5 h-3.5" />
              <span>Hapus Soal Ini</span>
            </button>
          )}
        </div>

        {/* Question Text / Stimulus */}
        <div>
          <label className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider block mb-2">
            Teks Stimulus / Pertanyaan Soal
          </label>
          <textarea
            rows={4}
            value={questionText}
            onChange={(e) => {
              const val = e.target.value
              setQuestionText(val)
              setIsFormDirty(true)
              setSaveStatus('unsaved')
              saveLocalDraft({ questionText: val })
            }}
            placeholder="Tulis wacana stimulus atau teks pertanyaan di sini..."
            className="w-full p-4 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs sm:text-sm focus:outline-none focus:border-blue-600 focus:bg-white dark:focus:bg-slate-900 transition-all text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-medium leading-relaxed"
          />
        </div>

        {/* Question Image Stimulus Upload */}
        <div className="space-y-2">
          <label className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider block">
            Gambar Stimulus (Opsional)
          </label>
          {questionImageUrl ? (
            <div className="relative inline-block border border-slate-200 dark:border-slate-700 rounded-2xl p-2 bg-slate-50 dark:bg-slate-800">
              <img
                src={questionImageUrl}
                alt="Stimulus Soal"
                className="max-h-48 object-contain rounded-xl"
              />
              <button
                type="button"
                onClick={() => {
                  setQuestionImageUrl('')
                  setIsFormDirty(true)
                  setSaveStatus('unsaved')
                  saveLocalDraft({ questionImageUrl: '' })
                }}
                className="absolute top-3 right-3 p-1.5 bg-red-600 text-white rounded-full hover:bg-red-700 shadow cursor-pointer"
                title="Hapus gambar"
              >
                <HiOutlineTrash className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <label className="py-2.5 px-4 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl cursor-pointer flex items-center gap-2 border border-slate-200 dark:border-slate-700">
                <HiOutlineCloudArrowUp className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                <span>{isUploadingImage ? 'Mengunggah...' : 'Pilih Gambar Stimulus'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  disabled={isUploadingImage}
                  className="hidden"
                />
              </label>
              <span className="text-[11px] text-slate-400 dark:text-slate-500">Format: PNG, JPG, JPEG (Maks. 2MB)</span>
            </div>
          )}
        </div>

        {/* Correct Answer Selector */}
        <div className="p-4 bg-slate-50 dark:bg-slate-800/70 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider block">
            Kunci Jawaban yang Benar
          </label>
          <div className="flex flex-wrap gap-2.5 sm:gap-4">
            {(['A', 'B', 'C', 'D'] as const).map((label) => (
              <label
                key={label}
                className={`py-2 px-4 rounded-xl border-2 font-bold text-xs flex items-center gap-2 cursor-pointer transition-all ${
                  correctAnswer === label
                    ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-300 dark:hover:border-blue-600'
                }`}
              >
                <input
                  type="radio"
                  name="correct_answer"
                  checked={correctAnswer === label}
                  onChange={() => {
                    setCorrectAnswer(label)
                    setIsFormDirty(true)
                    setSaveStatus('unsaved')
                    saveLocalDraft({ correctAnswer: label })
                  }}
                  className="hidden"
                />
                <span>Pilihan {label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Options A - D */}
        <div className="space-y-4">
          <label className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider block">
            Pilihan Jawaban (A, B, C, D)
          </label>

          {(['A', 'B', 'C', 'D'] as const).map((label) => (
            <div
              key={label}
              className={`p-4 rounded-2xl border space-y-3 transition-colors ${
                correctAnswer === label
                  ? 'border-emerald-300 dark:border-transparent bg-emerald-50/50 dark:bg-emerald-900/40'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/40'
              }`}
            >
              <div className="flex items-center gap-3">
                <span className={`w-7 h-7 rounded-full font-bold text-xs flex items-center justify-center shrink-0 ${
                  correctAnswer === label ? 'bg-emerald-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                }`}>
                  {label}
                </span>
                <input
                  type="text"
                  value={options[label]}
                  onChange={(e) => {
                    const nextOptions = { ...options, [label]: e.target.value }
                    setOptions(nextOptions)
                    setIsFormDirty(true)
                    setSaveStatus('unsaved')
                    saveLocalDraft({ options: nextOptions })
                  }}
                  placeholder={`Teks pilihan jawaban ${label}...`}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                />
              </div>

              {/* Option Image Upload */}
              <div className="pl-10">
                {optionImages[label] ? (
                  <div className="relative inline-block border border-slate-200 dark:border-slate-700 rounded-xl p-1 bg-white dark:bg-slate-800">
                    <img
                      src={optionImages[label]}
                      alt={`Pilihan ${label}`}
                      className="max-h-20 object-contain rounded"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const nextOptionImages = { ...optionImages, [label]: '' }
                        setOptionImages(nextOptionImages)
                        setIsFormDirty(true)
                        setSaveStatus('unsaved')
                        saveLocalDraft({ optionImages: nextOptionImages })
                      }}
                      className="absolute -top-1.5 -right-1.5 p-1 bg-red-600 text-white rounded-full hover:bg-red-700 cursor-pointer"
                    >
                      <HiOutlineTrash className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 font-bold cursor-pointer">
                    <HiOutlineCloudArrowUp className="w-3.5 h-3.5" />
                    <span>{isUploadingOptionImage[label] ? 'Mengunggah...' : `Tambah gambar pilihan ${label}`}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleOptionImageUpload(label, e)}
                      disabled={isUploadingOptionImage[label]}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Submit Button */}
        <div className="flex justify-end pt-4">
          <button
            type="submit"
            disabled={isSaving}
            className="w-full sm:w-auto py-3 px-8 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 dark:disabled:bg-blue-900 text-white font-bold rounded-2xl text-xs shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-95"
          >
            {isSaving ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Menyimpan...</span>
              </>
            ) : (
              <>
                <HiOutlineCheck className="w-4 h-4" />
                <span>{isEditMode ? `Perbarui Soal Nomor ${questionNumber}` : `Simpan Soal Nomor ${questionNumber}`}</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  )
}
