import { useState, useEffect } from 'react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import toast from 'react-hot-toast'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import * as XLSX from 'xlsx'
import { triggerFileDownload } from '@/utils/fileDownload'
import {
  HiOutlineDocumentText,
  HiOutlineTableCells,
  HiOutlinePresentationChartBar,
  HiOutlineQuestionMarkCircle,
} from 'react-icons/hi2'

interface RankingEntry {
  rank: number
  student_name: string
  correct_count: number
  wrong_count: number
  violation_count: number
  is_penalized: boolean
  score: number
}

interface SessionResultsProps {
  onOpenGuide?: () => void
}

export default function SessionResults({ onOpenGuide }: SessionResultsProps = {}) {
  const [tryouts, setTryouts] = useState<any[]>([])
  const [selectedTryoutId, setSelectedTryoutId] = useState<string>('')
  const [rankings, setRankings] = useState<RankingEntry[]>([])
  const [isLoading, setIsLoading] = useState(false)

  // Fetch tryouts on mount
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
          setSelectedTryoutId(data[0].id)
        }
      } catch (err) {
        console.error('Error fetching tryouts:', err)
      }
    }

    fetchTryouts()
  }, [])

  // Fetch rankings whenever selectedTryoutId changes
  useEffect(() => {
    const loadRankings = async () => {
      if (!selectedTryoutId || !isSupabaseConfigured) {
        setRankings([])
        return
      }

      setIsLoading(true)
      try {
        const { data: sessions } = await supabase
          .from('tryout_sessions')
          .select('id')
          .eq('tryout_id', selectedTryoutId)

        if (!sessions || sessions.length === 0) {
          setRankings([])
          return
        }

        const sessionIds = sessions.map((s) => s.id)

        const { data: attempts, error } = await supabase
          .from('tryout_attempts')
          .select('*, profiles(full_name, role), subtest_attempts(*)')
          .in('session_id', sessionIds)

        if (error) throw error

        if (attempts) {
          const entries: RankingEntry[] = attempts
            .filter((att: any) => att.profiles?.role === 'student')
            .map((att: any) => {
              const correct = (att.subtest_attempts || []).reduce(
                (sum: number, s: any) => sum + (s.correct_count || 0),
                0
              )
              const wrong = (att.subtest_attempts || []).reduce(
                (sum: number, s: any) => sum + (s.wrong_count || 0),
                0
              )
              const violations = (att.subtest_attempts || []).reduce(
                (sum: number, s: any) => sum + (s.violation_count || 0),
                0
              )
              const penalized = (att.subtest_attempts || []).some(
                (s: any) => Boolean(s.is_penalized) || (s.violation_count || 0) > 3
              )
              return {
                rank: 0,
                student_name: att.profiles?.full_name || 'Siswa',
                correct_count: correct,
                wrong_count: wrong,
                violation_count: violations,
                is_penalized: penalized,
                score: att.total_score || 0,
              }
            })

          entries.sort((a, b) => b.score - a.score)
          let currentRank = 1
          entries.forEach((e, idx) => {
            if (
              idx > 0 &&
              Number(Number(e.score || 0).toFixed(2)) <
                Number(Number(entries[idx - 1].score || 0).toFixed(2))
            ) {
              currentRank += 1
            }
            e.rank = currentRank
          })
          setRankings(entries)
        }
      } catch (err) {
        console.error('Error loading rankings:', err)
        toast.error('Gagal memuat data peringkat')
      } finally {
        setIsLoading(false)
      }
    }

    loadRankings()
  }, [selectedTryoutId])

  // Helper function to calculate predikat
  const getPredikat = (score: number) => {
    if (score >= 85) return 'Sangat Baik'
    if (score >= 70) return 'Baik'
    if (score >= 55) return 'Cukup'
    return 'Perlu Bimbingan'
  }

  // Export to Excel
  const exportToExcel = () => {
    if (rankings.length === 0) {
      toast.error('Tidak ada data peringkat untuk diekspor')
      return
    }

    const tryoutTitle = tryouts.find((t) => t.id === selectedTryoutId)?.title || 'Tryout'
    const todayStr = new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
    const timeStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })

    const scores = rankings.map((r) => r.score)
    const avgScore = scores.reduce((a, b) => a + b, 0) / (scores.length || 1)
    const maxScore = Math.max(...scores)
    const minScore = Math.min(...scores)

    // Header and metadata rows
    const worksheetData: any[][] = [
      ['PEMERINTAH KABUPATEN BANYUMAS'],
      ['DINAS PENDIDIKAN - KORWILCAM DINDIK WANGON'],
      ['SEKOLAH DASAR NEGERI 2 KARANGTENGAH'],
      ['Alamat : Karangtengah RT 04 RW 08, Desa Jambu, Kec. Wangon Kab. Banyumas Kode Pos 53176'],
      [],
      ['LAPORAN HASIL & PERINGKAT TRYOUT TES KEMAMPUAN AKADEMIK (TKA)'],
      [],
      ['Nama Ujian', `: ${tryoutTitle}`, '', '', '', ''],
      ['Tanggal Cetak', `: ${todayStr}, ${timeStr} WIB`, '', '', '', ''],
      ['Total Peserta', `: ${rankings.length} Siswa`, '', '', '', ''],
      ['Nilai Rata-rata', `: ${avgScore.toFixed(1)}`, '', '', '', ''],
      ['Nilai Tertinggi', `: ${maxScore.toFixed(1)}`, '', '', '', ''],
      ['Nilai Terendah', `: ${minScore.toFixed(1)}`, '', '', '', ''],
      [],
      // Table Header Row
      ['Peringkat', 'Nama Siswa', 'Jawaban Benar', 'Jawaban Salah', 'Skor Akhir', 'Predikat'],
    ]

    // Table Data Rows
    rankings.forEach((r) => {
      worksheetData.push([
        r.rank,
        r.student_name,
        r.correct_count,
        r.wrong_count,
        Number(r.score.toFixed(1)),
        getPredikat(r.score),
      ])
    })

    // Footer Summary Rows
    const summaryStartRow = worksheetData.length + 1
    worksheetData.push([])
    worksheetData.push(['RINGKASAN STATISTIK:'])
    worksheetData.push(['Total Peserta', rankings.length])
    worksheetData.push(['Nilai Rata-rata', Number(avgScore.toFixed(1))])
    worksheetData.push(['Nilai Tertinggi', Number(maxScore.toFixed(1))])
    worksheetData.push(['Nilai Terendah', Number(minScore.toFixed(1))])

    const worksheet = XLSX.utils.aoa_to_sheet(worksheetData)

    // Cell merges for titles & metadata
    worksheet['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 5 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: 5 } },
      { s: { r: 3, c: 0 }, e: { r: 3, c: 5 } },
      { s: { r: 5, c: 0 }, e: { r: 5, c: 5 } },
      { s: { r: 7, c: 1 }, e: { r: 7, c: 5 } },
      { s: { r: 8, c: 1 }, e: { r: 8, c: 5 } },
      { s: { r: 9, c: 1 }, e: { r: 9, c: 5 } },
      { s: { r: 10, c: 1 }, e: { r: 10, c: 5 } },
      { s: { r: 11, c: 1 }, e: { r: 11, c: 5 } },
      { s: { r: 12, c: 1 }, e: { r: 12, c: 5 } },
      { s: { r: summaryStartRow, c: 0 }, e: { r: summaryStartRow, c: 1 } },
    ]

    // Column widths for neat appearance
    const maxNameLen = rankings.reduce((max, r) => Math.max(max, (r.student_name || '').length), 15)
    worksheet['!cols'] = [
      { wch: 18 },                           // Peringkat & Label Metadata
      { wch: Math.max(maxNameLen + 6, 28) },  // Nama Siswa
      { wch: 16 },                           // Jawaban Benar
      { wch: 16 },                           // Jawaban Salah
      { wch: 14 },                           // Skor Akhir
      { wch: 18 },                           // Predikat
    ]

    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Hasil Peringkat')

    const fileName = `Laporan_Peringkat_${tryoutTitle.replace(/[^a-zA-Z0-9_-]/g, '_')}.xlsx`
    const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })
    const excelBlob = new Blob([excelBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
    triggerFileDownload(excelBlob, fileName)
    toast.success('Peringkat berhasil diekspor ke Excel!')
  }

  // Export to PDF
  const exportToPdf = async () => {
    if (rankings.length === 0) {
      toast.error('Tidak ada data peringkat untuk diekspor')
      return
    }

    const tryoutTitle = tryouts.find((t) => t.id === selectedTryoutId)?.title || 'Tryout'
    const todayStr = new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
    const timeStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })

    const scores = rankings.map((r) => r.score)
    const avgScore = scores.reduce((a, b) => a + b, 0) / (scores.length || 1)
    const maxScore = Math.max(...scores)
    const minScore = Math.min(...scores)

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    })

    // Load logo if available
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

    // 1. Kop Surat Resmi Kabupaten Banyumas (Hitam Putih)
    if (logoImg) {
      try {
        doc.addImage(logoImg, 'PNG', 16, 10, 26, 26)
      } catch {
        // Fallback jika load image gagal
      }
    }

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

    // 2. Judul Dokumen
    doc.setFont('Times', 'bold')
    doc.setFontSize(12)
    doc.setTextColor(0, 0, 0)
    doc.text('LAPORAN HASIL & PERINGKAT TRYOUT TKA', 105, 50, { align: 'center' })

    // 3. Kotak Ringkasan Metadata & Statistik (Hitam Putih)
    doc.setFillColor(255, 255, 255)
    doc.setDrawColor(0, 0, 0)
    doc.setLineWidth(0.3)
    doc.rect(14, 54, 182, 22, 'FD')

    doc.setFontSize(8.5)
    doc.setFont('Helvetica', 'bold')
    doc.setTextColor(0, 0, 0)
    doc.text('Nama Ujian', 18, 60)
    doc.text('Tanggal Cetak', 18, 65)
    doc.text('Total Peserta', 18, 70)

    const safeTitle = tryoutTitle.length > 36 ? tryoutTitle.slice(0, 34) + '...' : tryoutTitle
    doc.setFont('Helvetica', 'normal')
    doc.text(`: ${safeTitle}`, 44, 60)
    doc.text(`: ${todayStr}, ${timeStr} WIB`, 44, 65)
    doc.text(`: ${rankings.length} Siswa`, 44, 70)

    // Sisi kanan ringkasan: statistik
    doc.setFont('Helvetica', 'bold')
    doc.text('Nilai Tertinggi', 120, 60)
    doc.text('Nilai Terendah', 120, 65)
    doc.text('Rata-rata Nilai', 120, 70)

    doc.setFont('Helvetica', 'normal')
    doc.text(`: ${maxScore.toFixed(1)}`, 146, 60)
    doc.text(`: ${minScore.toFixed(1)}`, 146, 65)
    doc.text(`: ${avgScore.toFixed(1)}`, 146, 70)

    // 4. Tabel Peringkat Rapi (Hitam Putih)
    const bodyData = rankings.map((r) => [
      r.rank,
      r.student_name,
      r.correct_count,
      r.wrong_count,
      r.score.toFixed(1),
      getPredikat(r.score),
    ])

    autoTable(doc, {
      startY: 80,
      margin: { left: 14, right: 14, bottom: 22 },
      head: [['Peringkat', 'Nama Siswa', 'Benar', 'Salah', 'Skor Akhir', 'Predikat']],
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
        0: { halign: 'center', cellWidth: 20, fontStyle: 'bold' },
        1: { halign: 'left', cellWidth: 62, fontStyle: 'bold' },
        2: { halign: 'center', cellWidth: 24, fontStyle: 'bold' },
        3: { halign: 'center', cellWidth: 24, fontStyle: 'bold' },
        4: { halign: 'center', cellWidth: 26, fontStyle: 'bold' },
        5: { halign: 'center', cellWidth: 26 },
      },
      didDrawPage: (data) => {
        // Footer Halaman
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

    // 5. Tanda Tangan Guru / Pengawas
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

    const fileName = `Laporan_Peringkat_${tryoutTitle.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`
    const pdfBlob = doc.output('blob')
    triggerFileDownload(pdfBlob, fileName)
    toast.success('Peringkat berhasil diekspor ke PDF!')
  }


  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-6 md:p-8 border border-slate-200/60 dark:border-slate-800 shadow-sm space-y-6">
      {/* Header & Filter */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-6 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <HiOutlinePresentationChartBar className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            Hasil & Peringkat Tryout
          </h2>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
            Laporan skor dan peringkat seluruh siswa per paket tryout.
          </p>
        </div>

        {/* Tryout Selector & Export Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedTryoutId}
            onChange={(e) => setSelectedTryoutId(e.target.value)}
            className="px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-600"
          >
            {tryouts.map((t) => (
              <option key={t.id} value={t.id} className="dark:bg-slate-800 dark:text-slate-200">
                {t.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={exportToExcel}
            className="py-2 px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-sm transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
            title="Ekspor ke Excel"
          >
            <HiOutlineTableCells className="w-4 h-4" />
            <span>Excel</span>
          </button>

          <button
            type="button"
            onClick={exportToPdf}
            className="py-2 px-3.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-sm transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
            title="Ekspor ke PDF"
          >
            <HiOutlineDocumentText className="w-4 h-4" />
            <span>PDF</span>
          </button>

          {onOpenGuide && (
            <button
              type="button"
              onClick={onOpenGuide}
              className="py-2 px-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <HiOutlineQuestionMarkCircle className="w-4 h-4 shrink-0" />
              <span>Petunjuk</span>
            </button>
          )}
        </div>
      </div>

      {/* Table Results */}
      {isLoading ? (
        <div className="text-center py-12">
          <div className="w-8 h-8 border-3 border-slate-200 dark:border-slate-800 border-t-blue-600 dark:border-t-blue-400 rounded-full animate-spin mx-auto mb-2" />
          <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold">Memuat peringkat...</p>
        </div>
      ) : rankings.length === 0 ? (
        <div className="text-center py-12 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700">
          <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
            Belum ada data pengerjaan untuk tryout ini
          </p>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
            Data akan muncul setelah siswa menyelesaikan sesi tryout.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
          <table className="w-full min-w-[500px] text-left text-sm border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider">
                <th className="py-3 px-4 text-center w-20">Peringkat</th>
                <th className="py-3 px-4">Nama Siswa</th>
                <th className="py-3 px-4 text-center w-24">Benar</th>
                <th className="py-3 px-4 text-center w-24">Salah</th>
                <th className="py-3 px-4 text-center w-32">Pelanggaran</th>
                <th className="py-3 px-4 text-right w-28">Skor Akhir</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rankings.map((r, idx) => (
                <tr key={`${r.rank}-${r.student_name}-${idx}`} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors">
                  <td className="py-3.5 px-4 text-center font-mono font-bold text-slate-500 dark:text-slate-400">
                    {r.rank}
                  </td>
                  <td className="py-3.5 px-4 font-bold text-slate-800 dark:text-slate-100">
                    {r.student_name}
                  </td>
                  <td className="py-3.5 px-4 text-center font-mono text-emerald-700 dark:text-emerald-400 font-semibold">
                    {r.correct_count}
                  </td>
                  <td className="py-3.5 px-4 text-center font-mono text-red-700 dark:text-red-400 font-semibold">
                    {r.wrong_count}
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    {r.is_penalized ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-700 text-red-800 dark:text-white border border-red-200 dark:border-transparent">
                        {r.violation_count}x (Auto-Submit)
                      </span>
                    ) : r.violation_count > 0 ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-700 text-amber-900 dark:text-white border border-amber-200 dark:border-transparent">
                        {r.violation_count}x Peringatan
                      </span>
                    ) : (
                      <span className="text-xs font-mono text-slate-400 dark:text-slate-500">0</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-black text-blue-700 dark:text-blue-300">
                    {r.score.toFixed(1)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
