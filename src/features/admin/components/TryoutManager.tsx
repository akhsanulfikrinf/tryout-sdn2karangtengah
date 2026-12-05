import { useState, useEffect } from 'react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import toast from 'react-hot-toast'
import {
  HiOutlinePlus,
  HiOutlineTrash,
  HiOutlineEye,
  HiOutlinePencilSquare,
  HiOutlineCheck,
  HiOutlineXMark,
  HiOutlineChevronUp,
  HiOutlineQuestionMarkCircle,
} from 'react-icons/hi2'

interface TryoutManagerProps {
  onOpenGuide?: () => void
}

export default function TryoutManager({ onOpenGuide }: TryoutManagerProps = {}) {
  const [tryouts, setTryouts] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)

  // New tryout form
  const [newTryoutTitle, setNewTryoutTitle] = useState('')
  const [newBinQuestions, setNewBinQuestions] = useState(30)
  const [newBinDuration, setNewBinDuration] = useState(75)
  const [newMtkQuestions, setNewMtkQuestions] = useState(30)
  const [newMtkDuration, setNewMtkDuration] = useState(75)
  const [includeBin, setIncludeBin] = useState(true)
  const [includeMtk, setIncludeMtk] = useState(true)

  // Edit title
  const [editingTryoutId, setEditingTryoutId] = useState<string | null>(null)
  const [editingTryoutTitle, setEditingTryoutTitle] = useState<string>('')

  // Edit subtests inline
  const [editingSubtestsTryoutId, setEditingSubtestsTryoutId] = useState<string | null>(null)
  const [editSubtestValues, setEditSubtestValues] = useState<Record<string, Record<string, { total_questions: number; duration_minutes: number }>>>({})

  // Preview questions
  const [previewTryoutId, setPreviewTryoutId] = useState<string | null>(null)
  const [previewQuestions, setPreviewQuestions] = useState<any[]>([])
  const [isLoadingPreview, setIsLoadingPreview] = useState(false)

  const fetchTryouts = async () => {
    if (!isSupabaseConfigured) return
    setIsLoading(true)
    try {
      const { data, error } = await supabase
        .from('tryouts')
        .select('*, tryout_subtests(*, subjects(code, name))')
        .order('created_at', { ascending: false })

      if (error) throw error
      if (data) setTryouts(data)
    } catch (err) {
      console.error('Error fetching tryouts:', err)
      toast.error('Gagal mengambil daftar tryout')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchTryouts()
  }, [])

  const handleCreateTryout = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTryoutTitle.trim()) {
      toast.error('Judul tryout harus diisi')
      return
    }

    if (!includeBin && !includeMtk) {
      toast.error('Pilih minimal satu mata pelajaran untuk tryout ini')
      return
    }

    try {
      const { data: newTo, error: toErr } = await supabase
        .from('tryouts')
        .insert({
          title: newTryoutTitle.trim(),
          is_active: false,
        })
        .select()
        .single()

      if (toErr || !newTo) throw toErr

      const { data: subjects } = await supabase.from('subjects').select('*')
      if (subjects && subjects.length > 0) {
        const binSub = subjects.find((s) => s.code === 'BIN')
        const mtkSub = subjects.find((s) => s.code === 'MTK')

        const subtestsPayload: any[] = []
        if (includeBin && binSub) {
          subtestsPayload.push({
            tryout_id: newTo.id,
            subject_id: binSub.id,
            duration_minutes: newBinDuration,
            total_questions: newBinQuestions,
            display_order: 1,
          })
        }
        if (includeMtk && mtkSub) {
          subtestsPayload.push({
            tryout_id: newTo.id,
            subject_id: mtkSub.id,
            duration_minutes: newMtkDuration,
            total_questions: newMtkQuestions,
            display_order: 2,
          })
        }

        if (subtestsPayload.length > 0) {
          await supabase.from('tryout_subtests').insert(subtestsPayload)
        }
      }

      toast.success('Tryout berhasil dibuat!')
      setNewTryoutTitle('')
      setNewBinQuestions(30)
      setNewBinDuration(75)
      setNewMtkQuestions(30)
      setNewMtkDuration(75)
      fetchTryouts()
    } catch (err) {
      console.error(err)
      toast.error('Gagal membuat tryout')
    }
  }

  const handleUpdateTryout = async (id: string, newTitle: string) => {
    if (!newTitle.trim()) {
      toast.error('Judul tryout tidak boleh kosong')
      return
    }

    try {
      const { error } = await supabase
        .from('tryouts')
        .update({ title: newTitle.trim() })
        .eq('id', id)

      if (error) throw error

      toast.success('Judul tryout berhasil diubah')
      setTryouts(tryouts.map((t) => (t.id === id ? { ...t, title: newTitle.trim() } : t)))
      setEditingTryoutId(null)
    } catch (err) {
      console.error(err)
      toast.error('Gagal mengubah judul tryout')
    }
  }

  const handleUpdateSubtests = async (tryoutId: string) => {
    try {
      const updates = editSubtestValues[tryoutId]
      if (!updates) return

      for (const [subtestId, values] of Object.entries(updates)) {
        const { error } = await supabase
          .from('tryout_subtests')
          .update({
            total_questions: values.total_questions,
            duration_minutes: values.duration_minutes,
          })
          .eq('id', subtestId)

        if (error) throw error
      }

      toast.success('Pengaturan subtes berhasil disimpan')
      fetchTryouts()
      setEditingSubtestsTryoutId(null)
    } catch (err) {
      console.error(err)
      toast.error('Gagal menyimpan pengaturan subtes')
    }
  }

  const handleDeleteTryout = async (id: string) => {
    if (!confirm('Apakah Anda yakin ingin menghapus tryout ini? Semua subtes, soal, dan data terkait akan ikut terhapus.')) return

    try {
      const { error } = await supabase.from('tryouts').delete().eq('id', id)
      if (error) throw error

      toast.success('Tryout berhasil dihapus')
      setTryouts(tryouts.filter((t) => t.id !== id))
    } catch (err) {
      console.error(err)
      toast.error('Gagal menghapus tryout')
    }
  }

  const handleToggleTryout = async (id: string, currentActive: boolean) => {
    const newActive = !currentActive

    try {
      const { error } = await supabase
        .from('tryouts')
        .update({ is_active: newActive })
        .eq('id', id)

      if (error) throw error

      // Auto-create active session if turning on
      if (newActive) {
        const { data: existingSession, error: checkErr } = await supabase
          .from('tryout_sessions')
          .select('id')
          .eq('tryout_id', id)
          .eq('status', 'active')
          .maybeSingle()

        if (checkErr) {
          console.warn('Error checking existing session:', checkErr)
        }

        if (!existingSession) {
          const roomCode = Math.random().toString(36).substring(2, 8).toUpperCase()
          const { error: insErr } = await supabase.from('tryout_sessions').insert({
            tryout_id: id,
            room_code: roomCode,
            status: 'active',
          })

          if (insErr) {
            console.error('Error creating tryout session:', insErr)
            throw new Error('Gagal membuat sesi tryout: ' + insErr.message)
          }
        }
      }

      setTryouts(tryouts.map((t) => (t.id === id ? { ...t, is_active: newActive } : t)))
      toast.success(newActive ? 'Tryout diaktifkan! Muncul di dashboard siswa.' : 'Tryout dinonaktifkan.')
    } catch (err: any) {
      console.error(err)
      toast.error(err.message || 'Gagal memperbarui status tryout')
    }
  }

  const handleTogglePreview = async (tryoutId: string) => {
    if (previewTryoutId === tryoutId) {
      setPreviewTryoutId(null)
      setPreviewQuestions([])
      return
    }

    setPreviewTryoutId(tryoutId)
    setIsLoadingPreview(true)
    try {
      // 1. Ambil daftar subtest beserta data mata pelajaran
      const { data: subtests, error: subErr } = await supabase
        .from('tryout_subtests')
        .select('id, subjects(name, code)')
        .eq('tryout_id', tryoutId)

      if (subErr) throw subErr

      if (!subtests || subtests.length === 0) {
        setPreviewQuestions([])
        return
      }

      const subtestMap = new Map<string, string>()
      subtests.forEach((s: any) => {
        subtestMap.set(s.id, s.subjects?.name || 'Mata Uji')
      })

      const subtestIds = subtests.map((s) => s.id)

      // 2. Ambil butir soal dan pilihan jawaban langsung tanpa nested join yang rentan PostgREST cache
      const { data: questions, error: qErr } = await supabase
        .from('questions')
        .select(`
          *,
          answer_options(*)
        `)
        .in('subtest_id', subtestIds)
        .order('question_number', { ascending: true })

      if (qErr) throw qErr

      if (questions) {
        const enriched = questions.map((q: any) => ({
          ...q,
          subject_name: subtestMap.get(q.subtest_id) || q.tryout_subtests?.subjects?.name || 'Mata Uji',
        }))
        setPreviewQuestions(enriched)
      }
    } catch (err: any) {
      console.error('Error previewing questions:', err)
      toast.error('Gagal memuat pratinjau soal: ' + (err.message || 'Terjadi kesalahan'))
    } finally {
      setIsLoadingPreview(false)
    }
  }

  return (
    <div className="space-y-8">
      {/* Buat Tryout Baru */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-8 border border-slate-200/60 dark:border-slate-800 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
            Buat Paket Tryout Baru
          </h2>
          {onOpenGuide && (
            <button
              type="button"
              onClick={onOpenGuide}
              className="py-1.5 px-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <HiOutlineQuestionMarkCircle className="w-4 h-4 shrink-0" />
              <span>Petunjuk & Panduan</span>
            </button>
          )}
        </div>
        <form onSubmit={handleCreateTryout} className="space-y-6">
          <div>
            <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider block mb-2">
              Judul Tryout
            </label>
            <input
              type="text"
              value={newTryoutTitle}
              onChange={(e) => setNewTryoutTitle(e.target.value)}
              placeholder="Contoh: Tryout TKA Akbar 2026"
              className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-sm focus:outline-none focus:border-blue-600 focus:bg-white dark:focus:bg-slate-800 transition-all text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-semibold"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Bahasa Indonesia & Literasi */}
            <div className={`p-4 rounded-2xl border space-y-3 transition-all ${
              includeBin
                ? 'bg-slate-50 dark:bg-slate-800/80 border-slate-300 dark:border-slate-700'
                : 'bg-slate-50/40 dark:bg-slate-800/20 border-slate-200 dark:border-slate-800 opacity-60'
            }`}>
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeBin}
                    onChange={(e) => setIncludeBin(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-600 accent-blue-600 cursor-pointer"
                  />
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider">
                    Bahasa Indonesia & Literasi (BIN)
                  </span>
                </label>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  includeBin ? 'bg-blue-100 dark:bg-blue-700 text-blue-800 dark:text-white border border-blue-200 dark:border-transparent' : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                }`}>
                  {includeBin ? 'Aktif' : 'Dilewati'}
                </span>
              </div>

              <div className={`grid grid-cols-2 gap-3 transition-opacity ${includeBin ? '' : 'pointer-events-none'}`}>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase block mb-1">
                    Jumlah Soal Ujian (Acak dari Bank 100)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    disabled={!includeBin}
                    value={newBinQuestions}
                    onChange={(e) => setNewBinQuestions(parseInt(e.target.value) || 0)}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 disabled:bg-slate-100 dark:disabled:bg-slate-800/50"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase block mb-1">
                    Durasi (Menit)
                  </label>
                  <input
                    type="number"
                    min="5"
                    max="180"
                    disabled={!includeBin}
                    value={newBinDuration}
                    onChange={(e) => setNewBinDuration(parseInt(e.target.value) || 0)}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 disabled:bg-slate-100 dark:disabled:bg-slate-800/50"
                  />
                </div>
              </div>
            </div>

            {/* Matematika & Numerasi */}
            <div className={`p-4 rounded-2xl border space-y-3 transition-all ${
              includeMtk
                ? 'bg-slate-50 dark:bg-slate-800/80 border-slate-300 dark:border-slate-700'
                : 'bg-slate-50/40 dark:bg-slate-800/20 border-slate-200 dark:border-slate-800 opacity-60'
            }`}>
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeMtk}
                    onChange={(e) => setIncludeMtk(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-600 accent-blue-600 cursor-pointer"
                  />
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider">
                    Matematika & Numerasi (MTK)
                  </span>
                </label>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  includeMtk ? 'bg-blue-100 dark:bg-blue-700 text-blue-800 dark:text-white border border-blue-200 dark:border-transparent' : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                }`}>
                  {includeMtk ? 'Aktif' : 'Dilewati'}
                </span>
              </div>

              <div className={`grid grid-cols-2 gap-3 transition-opacity ${includeMtk ? '' : 'pointer-events-none'}`}>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase block mb-1">
                    Jumlah Soal Ujian (Acak dari Bank 100)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    disabled={!includeMtk}
                    value={newMtkQuestions}
                    onChange={(e) => setNewMtkQuestions(parseInt(e.target.value) || 0)}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 disabled:bg-slate-100 dark:disabled:bg-slate-800/50"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase block mb-1">
                    Durasi (Menit)
                  </label>
                  <input
                    type="number"
                    min="5"
                    max="180"
                    disabled={!includeMtk}
                    value={newMtkDuration}
                    onChange={(e) => setNewMtkDuration(parseInt(e.target.value) || 0)}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 disabled:bg-slate-100 dark:disabled:bg-slate-800/50"
                  />
                </div>
              </div>
            </div>

          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="py-3 px-6 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl text-xs shadow-sm flex items-center gap-2 cursor-pointer transition-all active:scale-95"
            >
              <HiOutlinePlus className="w-4 h-4" />
              <span>Buat Tryout</span>
            </button>
          </div>
        </form>
      </div>

      {/* Daftar Tryout */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-8 border border-slate-200/60 dark:border-slate-800 shadow-sm">
        <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-6 flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
          Daftar Paket Tryout
        </h2>

        {isLoading ? (
          <div className="text-center py-12">
            <div className="w-8 h-8 border-3 border-slate-200 dark:border-slate-800 border-t-blue-600 rounded-full animate-spin mx-auto mb-2" />
            <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold">Memuat tryout...</p>
          </div>
        ) : tryouts.length === 0 ? (
          <div className="text-center py-12 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
            <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">Belum ada tryout dibuat</p>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">Buat paket tryout pertama menggunakan formulir di atas.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {tryouts.map((to) => {
              const isEditing = editingTryoutId === to.id
              const isEditingSubtests = editingSubtestsTryoutId === to.id

              return (
                <div
                  key={to.id}
                  className="p-4 sm:p-5 bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 rounded-2xl hover:border-slate-300 dark:hover:border-slate-600 transition-all space-y-4 shadow-sm"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex-1">
                      {isEditing ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={editingTryoutTitle}
                            onChange={(e) => setEditingTryoutTitle(e.target.value)}
                            className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-800 dark:text-slate-100 flex-1"
                            autoFocus
                          />
                          <button
                            onClick={() => handleUpdateTryout(to.id, editingTryoutTitle)}
                            className="p-2 text-green-600 hover:bg-green-50 dark:hover:bg-green-950/50 rounded-lg cursor-pointer"
                          >
                            <HiOutlineCheck className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setEditingTryoutId(null)}
                            className="p-2 text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                          >
                            <HiOutlineXMark className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <h3 className="font-extrabold text-slate-800 dark:text-slate-100 text-sm">
                            {to.title}
                          </h3>
                          <button
                            onClick={() => {
                              setEditingTryoutId(to.id)
                              setEditingTryoutTitle(to.title)
                            }}
                            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
                            title="Edit judul"
                          >
                            <HiOutlinePencilSquare className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      {/* Subtest details */}
                      <div className="flex flex-wrap items-center gap-2 mt-2">
                        {to.tryout_subtests?.map((sub: any) => (
                          <span
                            key={sub.id}
                            className="text-[11px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-lg text-slate-600 dark:text-slate-300 font-medium"
                          >
                            <strong className="text-slate-800 dark:text-slate-100">{sub.subjects?.name}:</strong>{' '}
                            {sub.total_questions} soal &bull; {sub.duration_minutes}m
                          </span>
                        ))}
                        <button
                          onClick={() => {
                            if (isEditingSubtests) {
                              setEditingSubtestsTryoutId(null)
                            } else {
                              const initial: Record<string, any> = {}
                              to.tryout_subtests?.forEach((s: any) => {
                                initial[s.id] = {
                                  total_questions: s.total_questions,
                                  duration_minutes: s.duration_minutes,
                                }
                              })
                              setEditSubtestValues({ [to.id]: initial })
                              setEditingSubtestsTryoutId(to.id)
                            }
                          }}
                          className="text-[10px] font-bold text-blue-700 dark:text-blue-300 hover:underline cursor-pointer ml-1"
                        >
                          {isEditingSubtests ? 'Tutup Pengaturan' : 'Ubah Durasi & Soal'}
                        </button>
                      </div>
                    </div>

                    {/* Right action: Active Toggle & Delete */}
                    <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        {/* Active toggle button */}
                        <button
                          type="button"
                          onClick={() => handleToggleTryout(to.id, to.is_active)}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                            to.is_active ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                          }`}
                          title={to.is_active ? 'Nonaktifkan tryout' : 'Aktifkan tryout'}
                        >
                          <span
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                              to.is_active ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                        <span className="text-xs font-bold text-slate-600 dark:text-slate-300 min-w-14">
                          {to.is_active ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        {/* Preview toggle */}
                        <button
                          onClick={() => handleTogglePreview(to.id)}
                          className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                          title="Pratinjau soal"
                        >
                          <HiOutlineEye className="w-4 h-4" />
                        </button>

                        {/* Delete */}
                        <button
                          onClick={() => handleDeleteTryout(to.id)}
                          className="p-2 text-red-500 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/60 rounded-xl transition-colors cursor-pointer"
                          title="Hapus tryout"
                        >
                          <HiOutlineTrash className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Inline Subtests Editor */}
                  {isEditingSubtests && editSubtestValues[to.id] && (
                    <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3 animate-fade-in">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {to.tryout_subtests?.map((sub: any) => (
                          <div key={sub.id} className="space-y-2 bg-white dark:bg-slate-800 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-100 block">
                              {sub.subjects?.name} ({sub.subjects?.code})
                            </span>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase block mb-1">
                                  Jumlah Soal Ujian
                                </label>
                                <input
                                  type="number"
                                  min="1"
                                  max="100"
                                  value={editSubtestValues[to.id]?.[sub.id]?.total_questions || 0}
                                  onChange={(e) => {
                                    const val = parseInt(e.target.value) || 0
                                    setEditSubtestValues({
                                      ...editSubtestValues,
                                      [to.id]: {
                                        ...editSubtestValues[to.id],
                                        [sub.id]: {
                                          ...editSubtestValues[to.id][sub.id],
                                          total_questions: val,
                                        },
                                      },
                                    })
                                  }}
                                  className="w-full px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-100"
                                />
                              </div>
                              <div>
                                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase block mb-1">
                                  Durasi (Menit)
                                </label>
                                <input
                                  type="number"
                                  min="5"
                                  max="180"
                                  value={editSubtestValues[to.id]?.[sub.id]?.duration_minutes || 0}
                                  onChange={(e) => {
                                    const val = parseInt(e.target.value) || 0
                                    setEditSubtestValues({
                                      ...editSubtestValues,
                                      [to.id]: {
                                        ...editSubtestValues[to.id],
                                        [sub.id]: {
                                          ...editSubtestValues[to.id][sub.id],
                                          duration_minutes: val,
                                        },
                                      },
                                    })
                                  }}
                                  className="w-full px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-100"
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="flex justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setEditingSubtestsTryoutId(null)}
                          className="px-3 py-1.5 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-lg cursor-pointer"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateSubtests(to.id)}
                          className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-sm cursor-pointer"
                        >
                          Simpan Pengaturan
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Question Preview Accordion */}
                  {previewTryoutId === to.id && (
                    <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4 animate-fade-in">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                          Daftar Soal Tersimpan di Bank Soal ({previewQuestions.length})
                        </h4>
                        <button
                          onClick={() => setPreviewTryoutId(null)}
                          className="text-xs text-slate-400 dark:text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center gap-1 cursor-pointer font-bold"
                        >
                          <HiOutlineChevronUp className="w-3.5 h-3.5" />
                          <span>Tutup Pratinjau</span>
                        </button>
                      </div>

                      {isLoadingPreview ? (
                        <p className="text-xs text-slate-400 py-4 text-center">Memuat soal...</p>
                      ) : previewQuestions.length === 0 ? (
                        <p className="text-xs text-slate-400 dark:text-slate-500 py-4 text-center italic bg-slate-50 dark:bg-slate-800 rounded-xl">
                          Belum ada butir soal diinput untuk tryout ini. Silakan input di tab Bank Soal.
                        </p>
                      ) : (
                        <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                          {previewQuestions.map((q) => (
                            <div key={q.id} className="p-3.5 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-200/80 dark:border-slate-700 space-y-2 text-xs">
                              <div className="flex justify-between items-center font-bold text-slate-700 dark:text-slate-200">
                                <span>
                                  {(q as any).subject_name || q.tryout_subtests?.subjects?.name || 'Mata Uji'} &bull; Soal #{q.question_number}
                                </span>
                                <span className="bg-emerald-100 dark:bg-emerald-700 text-emerald-800 dark:text-white px-2 py-0.5 rounded-full font-mono text-[10px] border border-emerald-200 dark:border-transparent">
                                  Kunci: {q.correct_answer}
                                </span>
                              </div>

                              {q.question_image_url && (
                                <img
                                  src={q.question_image_url}
                                  alt="Stimulus"
                                  className="max-h-28 object-contain rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                                />
                              )}

                              <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                                {q.question_text}
                              </p>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 text-[11px]">
                                {q.answer_options?.map((opt: any) => (
                                  <div
                                    key={opt.id}
                                    className={`p-1.5 rounded-lg border flex items-center gap-1.5 ${
                                      opt.option_label === q.correct_answer
                                        ? 'bg-emerald-100 dark:bg-emerald-700 border-emerald-300 dark:border-transparent font-bold text-emerald-900 dark:text-white'
                                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                    }`}
                                  >
                                    <span className="w-4 h-4 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 text-[10px] text-slate-700 dark:text-slate-300">
                                      {opt.option_label}
                                    </span>
                                    <span className="truncate">{opt.option_text}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
