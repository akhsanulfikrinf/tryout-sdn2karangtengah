import { useState, useEffect } from 'react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import toast from 'react-hot-toast'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import * as XLSX from 'xlsx'
import { triggerFileDownload } from '@/utils/fileDownload'
import {
  HiOutlineTrash,
  HiOutlineUserPlus,
  HiOutlineMagnifyingGlass,
  HiOutlineEye,
  HiOutlineEyeSlash,
  HiOutlineKey,
  HiOutlineXMark,
  HiOutlineQuestionMarkCircle,
  HiOutlineTableCells,
  HiOutlineDocumentText,
  HiOutlineExclamationTriangle,
} from 'react-icons/hi2'

interface StudentManagerProps {
  onOpenGuide?: () => void
}

export default function StudentManager({ onOpenGuide }: StudentManagerProps = {}) {
  const [students, setStudents] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')

  // Form states
  const [studentName, setStudentName] = useState('')
  const [studentPassword, setStudentPassword] = useState('')
  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, boolean>>({})

  const normalizeStudentName = (name: string) =>
    name.trim().toLowerCase().replace(/\s+/g, ' ')

  const normalizedInputName = normalizeStudentName(studentName)
  const existingDuplicateStudent = normalizedInputName
    ? students.find((s) => normalizeStudentName(s.full_name || '') === normalizedInputName)
    : undefined

  // Reset password modal state
  const [resetTarget, setResetTarget] = useState<any>(null)
  const [newPassword, setNewPassword] = useState('')
  const [isResetting, setIsResetting] = useState(false)

  const toggleRevealPassword = (id: string) => {
    setRevealedPasswords((prev) => ({
      ...prev,
      [id]: !prev[id],
    }))
  }

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resetTarget) return

    if (newPassword.trim().length < 6) {
      toast.error('Kata sandi minimal 6 karakter')
      return
    }

    setIsResetting(true)
    try {
      const { error } = await supabase.rpc('update_student_password', {
        p_student_id: resetTarget.id,
        p_new_password: newPassword.trim(),
      })

      if (error) {
        if (error.message.includes('update_student_password')) {
          throw new Error('Fungsi update_student_password belum dipasang. Jalankan query migration_v2.sql terbaru di Supabase.')
        }
        throw error
      }

      toast.success(`Kata sandi siswa "${resetTarget.full_name}" berhasil diubah!`)
      setRevealedPasswords((prev) => ({ ...prev, [resetTarget.id]: true }))
      setResetTarget(null)
      setNewPassword('')
      await fetchStudents()
    } catch (err: any) {
      console.error('Error resetting password:', err)
      toast.error(err.message || 'Gagal mengubah kata sandi')
    } finally {
      setIsResetting(false)
    }
  }

  const fetchStudents = async () => {
    if (!isSupabaseConfigured) return
    setIsLoading(true)
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('role', 'student')
        .order('full_name', { ascending: true })

      if (error) throw error
      if (data) setStudents(data)
    } catch (err) {
      console.error('Error fetching students:', err)
      toast.error('Gagal mengambil daftar siswa')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchStudents()
  }, [])

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')

    const cleanedName = studentName.trim().replace(/\s+/g, ' ')
    const cleanedPassword = studentPassword.trim()

    if (!cleanedName || !cleanedPassword) {
      const msg = 'Mohon lengkapi nama lengkap dan kata sandi siswa.'
      setFormError(msg)
      toast.error(msg)
      return
    }

    if (cleanedPassword.length < 6) {
      const msg = 'Kata sandi minimal 6 karakter.'
      setFormError(msg)
      toast.error(msg)
      return
    }

    // 1. Cek duplikasi nama pada daftar siswa lokal (case-insensitive & abaikan spasi berlebih)
    const normalizedInput = normalizeStudentName(cleanedName)
    const localDuplicate = students.find(
      (s) => normalizeStudentName(s.full_name || '') === normalizedInput
    )
    if (localDuplicate) {
      const msg = `Akun siswa dengan nama "${localDuplicate.full_name}" sudah terdaftar. Akun tidak dapat dibuat ulang, silakan gunakan nama berbeda atau tambahkan inisial pembeda.`
      setFormError(msg)
      toast.error(msg)
      return
    }

    setIsSubmitting(true)

    try {
      // 2. Verifikasi ulang langsung ke database untuk mencegah duplikasi lintas tab/perangkat
      const { data: latestStudents, error: checkErr } = await supabase
        .from('profiles')
        .select('id, full_name')
        .eq('role', 'student')

      if (!checkErr && latestStudents) {
        const dbDuplicate = latestStudents.find(
          (s) => normalizeStudentName(s.full_name || '') === normalizedInput
        )
        if (dbDuplicate) {
          const msg = `Akun siswa dengan nama "${dbDuplicate.full_name}" sudah terdaftar. Akun tidak dapat dibuat ulang, silakan gunakan nama berbeda atau tambahkan inisial pembeda.`
          setFormError(msg)
          toast.error(msg)
          await fetchStudents()
          return
        }
      }

      // Pendaftaran siswa via RPC server-side (bebas rate-limit, tanpa kirim email & langsung confirmed)
      const { data: rpcRes, error: rpcErr } = await supabase.rpc('create_student_account', {
        p_full_name: cleanedName,
        p_password: cleanedPassword,
      })

      if (rpcErr) {
        if (rpcErr.message.includes('create_student_account')) {
          throw new Error('Fungsi create_student_account belum dipasang di Supabase. Mohon jalankan skrip migration_v2.sql terbaru di SQL Editor.')
        }
        throw new Error(rpcErr.message)
      }

      if (rpcRes?.success) {
        toast.success(`Akun siswa "${cleanedName}" berhasil dibuat!`)
        setStudentName('')
        setStudentPassword('')
        setFormError('')
        await fetchStudents()
      }
    } catch (err: any) {
      const errMsg = err.message || 'Gagal mendaftarkan akun siswa'
      setFormError(errMsg)
      toast.error(errMsg)
      console.error(err)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDeleteStudent = async (id: string, name: string) => {
    if (!confirm(`Hapus data akun siswa "${name}"?`)) return

    try {
      const { error } = await supabase.from('profiles').delete().eq('id', id)
      if (error) throw error

      toast.success('Siswa berhasil dihapus')
      setStudents(students.filter((s) => s.id !== id))
    } catch (err: any) {
      console.error(err)
      toast.error('Gagal menghapus siswa')
    }
  }

  const handleToggleActive = async (id: string, currentStatus: boolean) => {
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ is_active: !currentStatus })
        .eq('id', id)

      if (error) throw error

      setStudents(
        students.map((s) => (s.id === id ? { ...s, is_active: !currentStatus } : s))
      )
      toast.success(!currentStatus ? 'Akun siswa diaktifkan' : 'Akun siswa dinonaktifkan')
    } catch (err) {
      console.error(err)
      toast.error('Gagal mengubah status aktif siswa')
    }
  }

  const filteredStudents = students.filter((s) =>
    s.full_name?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const exportToExcel = () => {
    const exportList = filteredStudents.length > 0 ? filteredStudents : students
    if (exportList.length === 0) {
      toast.error('Tidak ada data akun siswa untuk diekspor')
      return
    }

    const todayStr = new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
    const timeStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    const activeCount = exportList.filter((s) => s.is_active ?? true).length

    const worksheetData: any[][] = [
      ['PEMERINTAH KABUPATEN BANYUMAS'],
      ['DINAS PENDIDIKAN - KORWILCAM DINDIK WANGON'],
      ['SEKOLAH DASAR NEGERI 2 KARANGTENGAH'],
      ['Alamat : Karangtengah RT 04 RW 08, Desa Jambu, Kec. Wangon Kab. Banyumas Kode Pos 53176'],
      [],
      ['DAFTAR AKUN DAN KATA SANDI SISWA - TRYOUT TES KEMAMPUAN AKADEMIK (TKA)'],
      [],
      ['Tanggal Cetak', `: ${todayStr}, ${timeStr} WIB`, '', ''],
      ['Total Siswa', `: ${exportList.length} Siswa (${activeCount} Aktif)`, '', ''],
      ['Laman Ujian', `: ${window.location.origin}`, '', ''],
      ['Petunjuk Login', ': Masuk menggunakan Nama Lengkap & Kata Sandi (tidak peka huruf besar/kecil)', '', ''],
      [],
      ['No', 'Nama Lengkap Siswa', 'Kata Sandi', 'Status Akun'],
    ]

    exportList.forEach((stud, idx) => {
      worksheetData.push([
        idx + 1,
        stud.full_name || '-',
        stud.student_password || 'Belum tercatat',
        (stud.is_active ?? true) ? 'Aktif' : 'Nonaktif',
      ])
    })

    const worksheet = XLSX.utils.aoa_to_sheet(worksheetData)

    worksheet['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 3 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 3 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: 3 } },
      { s: { r: 3, c: 0 }, e: { r: 3, c: 3 } },
      { s: { r: 5, c: 0 }, e: { r: 5, c: 3 } },
      { s: { r: 7, c: 1 }, e: { r: 7, c: 3 } },
      { s: { r: 8, c: 1 }, e: { r: 8, c: 3 } },
      { s: { r: 9, c: 1 }, e: { r: 9, c: 3 } },
      { s: { r: 10, c: 1 }, e: { r: 10, c: 3 } },
    ]

    const maxNameLen = exportList.reduce((max, s) => Math.max(max, (s.full_name || '').length), 20)
    const maxPassLen = exportList.reduce((max, s) => Math.max(max, (s.student_password || '').length), 14)

    worksheet['!cols'] = [
      { wch: 16 },
      { wch: Math.max(maxNameLen + 6, 30) },
      { wch: Math.max(maxPassLen + 6, 22) },
      { wch: 18 },
    ]

    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Akun Siswa')

    const fileName = 'Daftar_Akun_Siswa_SDN2_Karangtengah.xlsx'
    const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })
    const excelBlob = new Blob([excelBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
    triggerFileDownload(excelBlob, fileName)
    toast.success('Daftar akun siswa berhasil diekspor ke Excel!')
  }

  const exportToPdf = async () => {
    const exportList = filteredStudents.length > 0 ? filteredStudents : students
    if (exportList.length === 0) {
      toast.error('Tidak ada data akun siswa untuk diekspor')
      return
    }

    const todayStr = new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
    const timeStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    const activeCount = exportList.filter((s) => s.is_active ?? true).length

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    })

    const loadLogo = (): Promise<HTMLImageElement | null> => {
      return new Promise((resolve) => {
        const img = new Image()
        img.crossOrigin = 'Anonymous'
        img.onload = () => resolve(img)
        img.onerror = () => resolve(null)
        img.src = '/logo_banyumas.png'
      })
    }

    const logoImg = await loadLogo()

    if (logoImg) {
      try {
        doc.addImage(logoImg, 'PNG', 16, 10, 26, 26)
      } catch {
        // Fallback jika load image gagal
      }
    }

    // Kop Surat Resmi Kabupaten Banyumas (Hitam Putih)
    const kopCenterX = 115
    doc.setTextColor(0, 0, 0)
    doc.setFont('Times', 'bold')
    doc.setFontSize(11.5)
    doc.text('PEMERINTAH KABUPATEN BANYUMAS', kopCenterX, 14, { align: 'center' })
    doc.text('DINAS PENDIDIKAN', kopCenterX, 19, { align: 'center' })
    doc.text('KORWILCAM DINDIK WANGON', kopCenterX, 24, { align: 'center' })

    doc.setFontSize(13)
    doc.text('SEKOLAH DASAR NEGERI 2 KARANGTENGAH', kopCenterX, 29.5, { align: 'center' })

    doc.setFont('Helvetica', 'normal')
    doc.setFontSize(9)
    doc.text(
      'Alamat : Karangtengah RT 04 RW 08, Desa Jambu, Kec. Wangon Kab. Banyumas',
      kopCenterX,
      34.2,
      { align: 'center' }
    )
    doc.text('Kode Pos 53176', kopCenterX, 38.2, { align: 'center' })

    // Garis Kop Tiga Lapis (Tipis - Tebal - Tipis) Hitam Putih
    doc.setDrawColor(0, 0, 0)
    doc.setLineWidth(0.25)
    doc.line(14, 41, 196, 41)
    doc.setLineWidth(0.9)
    doc.line(14, 42, 196, 42)
    doc.setLineWidth(0.25)
    doc.line(14, 43, 196, 43)

    // Judul Dokumen
    doc.setFont('Times', 'bold')
    doc.setFontSize(12)
    doc.setTextColor(0, 0, 0)
    doc.text('DAFTAR AKUN & KATA SANDI SISWA TRYOUT TKA', 105, 50, { align: 'center' })

    // Kotak Ringkasan Metadata & Petunjuk Login (Hitam Putih)
    doc.setFillColor(255, 255, 255)
    doc.setDrawColor(0, 0, 0)
    doc.setLineWidth(0.3)
    doc.rect(14, 54, 182, 22, 'FD')

    doc.setFontSize(8.5)
    doc.setFont('Helvetica', 'bold')
    doc.setTextColor(0, 0, 0)
    doc.text('Sekolah', 18, 60)
    doc.text('Tanggal Cetak', 18, 65)
    doc.text('Total Akun', 18, 70)

    doc.setFont('Helvetica', 'normal')
    doc.text(': SD Negeri 2 Karangtengah', 44, 60)
    doc.text(`: ${todayStr}, ${timeStr} WIB`, 44, 65)
    doc.text(`: ${exportList.length} Siswa (${activeCount} Aktif)`, 44, 70)

    doc.setFont('Helvetica', 'bold')
    doc.text('Laman Ujian', 110, 60)
    doc.text('Cara Masuk', 110, 65)
    doc.text('Sifat Sandi', 110, 70)

    const displayHost = window.location.hostname.replace('.firebaseapp.com', '.web.app')
    doc.setFont('Helvetica', 'normal')
    doc.text(`: ${displayHost}`, 134, 60)
    doc.text(': Nama Lengkap & Kata Sandi', 134, 65)
    doc.text(': Tidak peka huruf besar/kecil', 134, 70)

    const bodyData = exportList.map((stud, idx) => [
      idx + 1,
      stud.full_name || '-',
      stud.student_password || 'Belum tercatat',
      (stud.is_active ?? true) ? 'Aktif' : 'Nonaktif',
    ])

    autoTable(doc, {
      startY: 80,
      margin: { left: 14, right: 14, bottom: 22 },
      head: [['No', 'Nama Lengkap Siswa', 'Kata Sandi Login', 'Status Akun']],
      body: bodyData,
      theme: 'grid',
      styles: {
        cellPadding: 2.8,
        lineColor: [0, 0, 0],
        lineWidth: 0.25,
        textColor: [0, 0, 0],
      },
      headStyles: {
        fillColor: [255, 255, 255],
        textColor: [0, 0, 0],
        fontStyle: 'bold',
        halign: 'center',
        valign: 'middle',
        fontSize: 8.5,
      },
      bodyStyles: {
        fillColor: [255, 255, 255],
        fontSize: 8.5,
        valign: 'middle',
        textColor: [0, 0, 0],
      },
      alternateRowStyles: {
        fillColor: [255, 255, 255],
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 16, fontStyle: 'bold' },
        1: { halign: 'left', cellWidth: 86, fontStyle: 'bold' },
        2: { halign: 'center', cellWidth: 50, fontStyle: 'bold' },
        3: { halign: 'center', cellWidth: 30 },
      },
      didDrawPage: (data) => {
        doc.setFont('Helvetica', 'normal')
        doc.setFontSize(7.5)
        doc.setTextColor(0, 0, 0)
        doc.text(
          `Tryout TKA SDN 2 Karangtengah | Halaman ${data.pageNumber}`,
          14,
          290
        )
        doc.text(
          `Waktu Cetak: ${todayStr} ${timeStr} WIB`,
          196,
          290,
          { align: 'right' }
        )
      },
    })

    const lastY = (doc as any).lastAutoTable?.finalY || 160
    let sigY = lastY + 12
    if (sigY > 235) {
      doc.addPage()
      sigY = 25
    }

    doc.setFont('Helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(0, 0, 0)
    doc.text(`Karangtengah, ${todayStr}`, 135, sigY)
    doc.text('Guru Kelas / Pengawas Ujian,', 135, sigY + 5)
    doc.text('( ..................................................... )', 135, sigY + 26)
    doc.text('NIP. .................................................', 135, sigY + 31)

    const fileName = 'Daftar_Akun_Siswa_SDN2_Karangtengah.pdf'
    const pdfBlob = doc.output('blob')
    triggerFileDownload(pdfBlob, fileName)
    toast.success('Daftar akun siswa berhasil diekspor ke PDF!')
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Form Pendaftaran Siswa */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-8 border border-slate-200/60 dark:border-slate-800 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
          <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <HiOutlineUserPlus className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            Daftarkan Akun Siswa Baru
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
        <p className="text-xs text-slate-400 dark:text-slate-500 mb-6">
          Siswa masuk hanya menggunakan Nama Lengkap dan Kata Sandi (tidak peka huruf besar/kecil).
        </p>

        <form onSubmit={handleCreateStudent} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
            <div>
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider block mb-2">
                Nama Lengkap Siswa
              </label>
              <input
                type="text"
                value={studentName}
                onChange={(e) => {
                  setStudentName(e.target.value)
                  if (formError) setFormError('')
                }}
                placeholder="Contoh: Budi Santoso"
                className={`w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border rounded-2xl text-xs sm:text-sm font-semibold focus:outline-none focus:bg-white dark:focus:bg-slate-800 transition-all text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 ${
                  existingDuplicateStudent
                    ? 'border-red-500 dark:border-red-500 focus:border-red-600'
                    : 'border-slate-200 dark:border-slate-700 focus:border-blue-600'
                }`}
              />
            </div>

            <div className="flex gap-2">
              <div className="flex-1">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider block mb-2">
                  Kata Sandi
                </label>
                <input
                  type="text"
                  value={studentPassword}
                  onChange={(e) => {
                    setStudentPassword(e.target.value)
                    if (formError) setFormError('')
                  }}
                  placeholder="Minimal 6 karakter"
                  className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs sm:text-sm font-semibold focus:outline-none focus:border-blue-600 focus:bg-white dark:focus:bg-slate-800 transition-all text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>
              <button
                type="submit"
                disabled={isSubmitting || Boolean(existingDuplicateStudent)}
                className="py-3 px-6 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 dark:disabled:bg-blue-900 disabled:cursor-not-allowed text-white font-bold text-xs rounded-2xl shadow-sm transition-all cursor-pointer active:scale-95 h-[46px] shrink-0 flex items-center justify-center gap-1.5"
              >
                {isSubmitting ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <span>Daftar</span>
                )}
              </button>
            </div>
          </div>

          {(existingDuplicateStudent || formError) && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-red-50 dark:bg-red-900/40 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-100 text-xs font-semibold leading-relaxed"
            >
              <HiOutlineExclamationTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-300" />
              <span>
                {existingDuplicateStudent
                  ? `Nama lengkap "${existingDuplicateStudent.full_name}" sudah terdaftar sebagai akun siswa. Akun tidak dapat dibuat ulang — gunakan nama berbeda atau tambahkan inisial pembeda.`
                  : formError}
              </span>
            </div>
          )}
        </form>
      </div>

      {/* Tabel Daftar Siswa */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-8 border border-slate-200/60 dark:border-slate-800 shadow-sm space-y-6">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">
              Daftar Siswa Terdaftar ({students.length})
            </h2>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
              Akun siswa yang memiliki hak akses mengikuti ujian.
            </p>
          </div>

          {/* Search Bar & Export Buttons */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
            <div className="relative flex-1 sm:w-60">
              <HiOutlineMagnifyingGlass className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari nama siswa..."
                className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none focus:border-blue-600 focus:bg-white dark:focus:bg-slate-800 transition-all text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={exportToExcel}
                disabled={students.length === 0}
                className="flex-1 sm:flex-initial py-2 px-3.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-sm transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
                title="Ekspor Daftar Akun & Kata Sandi ke Excel"
              >
                <HiOutlineTableCells className="w-4 h-4 shrink-0" />
                <span>Excel</span>
              </button>

              <button
                type="button"
                onClick={exportToPdf}
                disabled={students.length === 0}
                className="flex-1 sm:flex-initial py-2 px-3.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-sm transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
                title="Ekspor Daftar Akun & Kata Sandi ke PDF"
              >
                <HiOutlineDocumentText className="w-4 h-4 shrink-0" />
                <span>PDF</span>
              </button>
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="text-center py-12">
            <div className="w-8 h-8 border-3 border-slate-200 dark:border-slate-800 border-t-blue-600 dark:border-t-blue-400 rounded-full animate-spin mx-auto mb-2" />
            <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold">Memuat daftar siswa...</p>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="text-center py-12 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
            <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
              {searchTerm ? 'Tidak ada siswa yang sesuai pencarian' : 'Belum ada siswa terdaftar'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-2xl">
            <table className="w-full text-left text-sm border-collapse min-w-[500px]">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider">
                  <th className="py-3 px-4">Nama Lengkap Siswa</th>
                  <th className="py-3 px-4">Kata Sandi</th>
                  <th className="py-3 px-4 text-center w-28">Status</th>
                  <th className="py-3 px-4 text-center w-20">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredStudents.map((stud) => (
                  <tr key={stud.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3.5 px-4 font-bold text-slate-800 dark:text-slate-100">
                      {stud.full_name}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-700 dark:text-slate-300">
                      <div className="flex items-center gap-1.5">
                        <span className={`px-2.5 py-1 rounded-xl border font-bold tracking-wider inline-block ${
                          revealedPasswords[stud.id] && !stud.student_password
                            ? 'bg-amber-100 dark:bg-amber-700 text-amber-900 dark:text-white border border-amber-200 dark:border-transparent text-[11px] font-sans font-medium'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                        }`}>
                          {revealedPasswords[stud.id]
                            ? (stud.student_password || 'Belum tercatat')
                            : '••••••'}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleRevealPassword(stud.id)}
                          className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                          title={revealedPasswords[stud.id] ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                        >
                          {revealedPasswords[stud.id] ? (
                            <HiOutlineEyeSlash className="w-4 h-4" />
                          ) : (
                            <HiOutlineEye className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(stud)
                            setNewPassword('')
                          }}
                          className="p-1.5 text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                          title="Ubah / Setel ulang sandi siswa"
                        >
                          <HiOutlineKey className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(stud.id, stud.is_active ?? true)}
                        className={`text-[10px] font-bold px-2.5 py-1 rounded-full cursor-pointer transition-colors ${
                          stud.is_active ?? true
                            ? 'bg-emerald-100 dark:bg-emerald-700 text-emerald-800 dark:text-white hover:bg-emerald-200 dark:hover:bg-emerald-600 border border-emerald-200 dark:border-transparent'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {stud.is_active ?? true ? 'Aktif' : 'Nonaktif'}
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <button
                        onClick={() => handleDeleteStudent(stud.id, stud.full_name)}
                        className="p-1.5 text-red-500 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-colors cursor-pointer"
                        title="Hapus siswa"
                      >
                        <HiOutlineTrash className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Ubah Kata Sandi Siswa */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-6 shadow-xl border border-slate-200 dark:border-slate-800 space-y-5 animate-in fade-in zoom-in-95 duration-150 text-slate-800 dark:text-slate-100">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100">Setel Kata Sandi Baru</h3>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">{resetTarget.full_name}</p>
              </div>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
              >
                <HiOutlineXMark className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider block mb-2">
                  Kata Sandi Baru
                </label>
                <input
                  type="text"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 6 karakter (contoh: 123456)"
                  autoFocus
                  className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs sm:text-sm font-semibold focus:outline-none focus:border-blue-600 focus:bg-white dark:focus:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="py-2.5 px-4 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isResetting}
                  className="py-2.5 px-5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white text-xs font-bold rounded-xl shadow-sm transition-all cursor-pointer flex items-center gap-1.5"
                >
                  {isResetting ? 'Menyimpan...' : 'Simpan Sandi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
