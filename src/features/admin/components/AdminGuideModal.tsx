import { useState, useEffect } from 'react'
import {
  HiOutlineXMark,
  HiOutlineDocumentText,
  HiOutlinePencilSquare,
  HiOutlineUsers,
  HiOutlineTrophy,
  HiOutlineLightBulb,
  HiOutlineArrowRight,
  HiOutlineArrowLeft,
  HiOutlineCheckCircle,
  HiOutlineMagnifyingGlassPlus,
  HiOutlineSparkles,
} from 'react-icons/hi2'

export type GuideSectionId = 'tryouts' | 'questions' | 'students' | 'sessions'

interface AdminGuideModalProps {
  isOpen: boolean
  onClose: () => void
  initialSection?: GuideSectionId
}

interface StepItem {
  number: number
  title: string
  actionText: string
  detailText: string
  imageUrl: string
  imageAlt: string
  redPointerText?: string
  orangePointerText?: string
  greenPointerText?: string
  tipText?: string
}

interface GuideModule {
  id: GuideSectionId
  title: string
  shortLabel: string
  icon: any
  summary: string
  badgeText: string
  steps: StepItem[]
}

const GUIDE_MODULES: GuideModule[] = [
  {
    id: 'tryouts',
    title: 'Panduan Kelola Paket Tryout',
    shortLabel: 'Kelola Tryout',
    icon: HiOutlineDocumentText,
    summary:
      'Panduan membuat paket ujian baru, menentukan mata pelajaran, mengatur batas waktu, dan membuka akses ujian untuk siswa.',
    badgeText: '5 Langkah',
    steps: [
      {
        number: 1,
        title: 'Beri Judul Paket Ujian',
        actionText: 'Ketikkan nama ujian pada kolom "Judul Tryout".',
        detailText:
          'Contoh: "Tryout TKA Akbar 2026". Judul ini otomatis tampil di layar ujian siswa dan dokumen laporan nilai.',
        imageUrl: '/guide/steps/tryouts_step1.png',
        imageAlt: 'Formulir Judul Tryout Baru',
        orangePointerText: 'Kotak Oranye: Menandai tempat mengetikkan nama paket ujian.',
        redPointerText: 'Panah Merah: Menunjuk ke kolom teks input Judul Tryout.',
        tipText: 'Sertakan tahun ajaran pada judul agar data arsip mudah dicari.',
      },
      {
        number: 2,
        title: 'Pilih Mapel & Atur Waktu Pengerjaan',
        actionText: 'Centang mata pelajaran yang diujikan dan atur durasi menit.',
        detailText:
          'Centang kotak "Bahasa Indonesia & Literasi" dan/atau "Matematika & Numerasi". Masukkan jumlah butir soal dan batas waktu pengerjaan (contoh: 75 menit).',
        imageUrl: '/guide/steps/tryouts_step2.png',
        imageAlt: 'Pengaturan Mata Pelajaran dan Durasi',
        redPointerText: 'Lingkaran Merah: Menandai kotak centang mata pelajaran yang aktif.',
        orangePointerText: 'Kotak Oranye: Kartu pengaturan jumlah butir soal dan durasi waktu.',
        tipText: 'Jika hanya menguji satu mapel, hilangkan centang pada mapel yang tidak dipakai.',
      },
      {
        number: 3,
        title: 'Simpan Paket Tryout Baru',
        actionText: 'Klik tombol biru bertuliskan "+ Buat Tryout".',
        detailText:
          'Tombol berada di pojok kanan bawah formulir. Setelah diklik, paket ujian tersimpan dan masuk ke daftar paket di bawah.',
        imageUrl: '/guide/steps/tryouts_step3.png',
        imageAlt: 'Tombol Buat Tryout',
        redPointerText: 'Panah & Kotak Merah: Menunjuk langsung ke tombol biru Buat Tryout.',
        tipText: 'Paket baru otomatis berstatus "Nonaktif" sampai guru mengaktifkannya.',
      },
      {
        number: 4,
        title: 'Aktifkan Saklar Ujian',
        actionText: 'Geser saklar toggle menjadi HIJAU saat jam ujian dimulai.',
        detailText:
          'Paket baru dinonaktifkan agar siswa tidak membuka soal sebelum waktunya. Saat jam ujian dimulai di kelas/lab, geser saklar ke kanan hingga menyala hijau "Aktif". Paket ujian langsung muncul di beranda siswa.',
        imageUrl: '/guide/steps/tryouts_step4.png',
        imageAlt: 'Saklar Toggle Status Ujian Aktif',
        redPointerText: 'Lingkaran Merah: Menunjuk saklar toggle. Geser ke kanan hingga HIJAU (Aktif).',
        greenPointerText: 'Kotak Hijau: Menandakan paket ujian sudah aktif dan bisa diakses siswa.',
        tipText: 'Setelah seluruh siswa selesai ujian, matikan kembali saklar ke abu-abu (Nonaktif).',
      },
      {
        number: 5,
        title: 'Koreksi Waktu & Pratinjau Butir Soal',
        actionText: 'Gunakan tautan biru dan ikon mata untuk memeriksa soal.',
        detailText:
          'Klik tautan "Ubah Durasi & Soal" untuk menyesuaikan waktu pengerjaan. Klik ikon mata untuk memeriksa butir pertanyaan dan kunci jawaban yang tersimpan sebelum ujian dimulai.',
        imageUrl: '/guide/steps/tryouts_step5.png',
        imageAlt: 'Tautan Ubah Durasi dan Ikon Mata Pratinjau',
        orangePointerText: 'Kotak Oranye: Tautan "Ubah Durasi & Soal" untuk mengoreksi waktu.',
        redPointerText: 'Lingkaran Merah: Ikon mata untuk melihat pratinjau seluruh butir soal.',
      },
    ],
  },
  {
    id: 'questions',
    title: 'Panduan Pengisian Bank Soal',
    shortLabel: 'Bank Soal',
    icon: HiOutlinePencilSquare,
    summary:
      'Panduan mengisi butir bank soal 1 sampai 100 (diambil acak 30 soal saat ujian), teks bacaan stimulus, opsi pilihan ganda, dan penentuan kunci jawaban.',
    badgeText: '5 Langkah',
    steps: [
      {
        number: 1,
        title: 'Pilih Paket & Mata Pelajaran',
        actionText: 'Gunakan dua menu pilihan (dropdown) di sudut kanan atas.',
        detailText:
          'Pilih Paket Tryout mana dan Mata Pelajaran apa yang ingin Bapak/Ibu guru inputkan butir soalnya.',
        imageUrl: '/guide/steps/questions_step1.png',
        imageAlt: 'Dropdown Pilih Paket dan Mata Uji',
        orangePointerText: 'Kotak Oranye: Dua menu dropdown untuk memilih paket dan mata uji.',
        redPointerText: 'Panah Merah: Menunjuk ke dropdown yang harus dipilih terlebih dahulu.',
      },
      {
        number: 2,
        title: 'Pilih Nomor Soal pada Kisi Grid 1 - 100',
        actionText: 'Klik tab rentang (1-25, 26-50, 51-75, 76-100) lalu pilih kotak nomor soal.',
        detailText:
          'Bank soal menampung hingga 100 butir soal dan sistem otomatis mengambil 30 soal secara acak saat ujian berlangsung.\nPerhatikan kode warna pada kotak nomor:\n• Kotak Abu-abu: Soal masih kosong (belum diisi).\n• Kotak Hijau: Soal sudah berhasil diisi dan tersimpan.\n• Kotak Biru: Nomor soal yang sedang aktif dibuka di editor.',
        imageUrl: '/guide/steps/questions_step2.png',
        imageAlt: 'Kisi Nomor Soal 1 sampai 100',
        redPointerText: 'Lingkaran Merah: Menunjuk kotak nomor yang sedang aktif (Biru).',
        greenPointerText: 'Lingkaran Hijau: Menunjuk nomor soal yang sudah terisi lengkap (Hijau).',
      },
      {
        number: 3,
        title: 'Tulis Soal & Unggah Gambar Stimulus',
        actionText: 'Ketik kalimat pertanyaan dan unggah gambar bacaan (jika ada).',
        detailText:
          'Ketik instruksi pertanyaan atau teks bacaan pada kotak editor. Jika soal menggunakan gambar denah, diagram, pecahan, atau tabel, klik tombol "Pilih Gambar Stimulus" untuk mengunggah.',
        imageUrl: '/guide/steps/questions_step3.png',
        imageAlt: 'Editor Teks Pertanyaan dan Tombol Unggah Gambar',
        orangePointerText: 'Kotak Oranye: Area pengetikan teks pertanyaan / stimulus bacaan.',
        greenPointerText: 'Kotak Hijau: Tombol "Pilih Gambar Stimulus" untuk upload file gambar.',
        tipText: 'Gambar otomatis dikompresi sistem agar cepat dimuat di HP atau laptop siswa.',
      },
      {
        number: 4,
        title: 'Tentukan Kunci Jawaban Benar (A, B, C, D)',
        actionText: 'Klik tombol Pilihan A / B / C / D pada Kunci Jawaban yang Benar.',
        detailText:
          'Klik salah satu opsi pada bagian "Kunci Jawaban yang Benar" (Pilihan A, B, C, atau D). Kartu opsi jawaban yang terpilih di bawahnya otomatis berubah menjadi HIJAU dengan bulatan huruf berwarna hijau sebagai kunci jawaban resmi.',
        imageUrl: '/guide/steps/questions_step4.png',
        imageAlt: 'Pemilihan Kunci Jawaban Benar',
        redPointerText: 'Kotak & Lingkaran Merah: Menunjuk tombol Pilihan A dan bulatan huruf kunci jawaban.',
        greenPointerText: 'Kotak Hijau: Kartu opsi jawaban yang terpilih sebagai kunci jawaban benar.',
        tipText: 'Sistem ANBK akan mengacak urutan A, B, C, D di layar siswa demi kejujuran ujian.',
      },
      {
        number: 5,
        title: 'Isi Opsi Jawaban & Simpan ke Server',
        actionText: 'Ketik pilihan opsi A-D lalu klik tombol biru Simpan Soal.',
        detailText:
          'Ketik kalimat pilihan jawaban pada masing-masing opsi. Setelah selesai, klik tombol biru "Perbarui Soal" / "Simpan Soal" di pojok kanan bawah agar tersimpan aman ke database server.',
        imageUrl: '/guide/steps/questions_step5.png',
        imageAlt: 'Pilihan Jawaban dan Tombol Simpan',
        orangePointerText: 'Kotak Oranye: Baris isian pilihan jawaban B, C, dan D.',
        redPointerText: 'Kotak & Panah Merah: Menunjuk tombol biru Simpan / Perbarui Soal.',
      },
    ],
  },
  {
    id: 'students',
    title: 'Panduan Kelola Akun Siswa',
    shortLabel: 'Kelola Siswa',
    icon: HiOutlineUsers,
    summary:
      'Panduan mendaftarkan akun siswa baru, melihat dan mereset kata sandi, serta mengekspor daftar akun siswa ke Excel atau PDF untuk dibagikan.',
    badgeText: '4 Langkah',
    steps: [
      {
        number: 1,
        title: 'Ketik Nama Lengkap Siswa Baru',
        actionText: 'Masukkan nama siswa pada kolom "NAMA LENGKAP SISWA".',
        detailText:
          'Contoh: "Budi Dimari". Nama ini yang akan diketik siswa saat login di halaman depan aplikasi ujian.',
        imageUrl: '/guide/steps/students_step1.png',
        imageAlt: 'Kolom Nama Lengkap Siswa',
        orangePointerText: 'Kotak Oranye: Kolom isian nama lengkap siswa sesuai buku induk/absen.',
        redPointerText: 'Panah Merah: Menunjuk ke kotak isian Nama Lengkap.',
        tipText: 'Gunakan penulisan nama yang konsisten agar rekap nilai rapi.',
      },
      {
        number: 2,
        title: 'Buat Kata Sandi & Klik Tombol DAFTAR',
        actionText: 'Ketik kata sandi minimal 6 karakter lalu klik "Daftar".',
        detailText:
          'Ketik sandi yang mudah diingat anak (contoh: "budim_11" atau tanggal lahir). Klik tombol biru "Daftar". Akun siswa seketika aktif dan langsung masuk ke tabel bawah.',
        imageUrl: '/guide/steps/students_step2.png',
        imageAlt: 'Kolom Kata Sandi dan Tombol Daftar',
        orangePointerText: 'Kotak Oranye: Kolom isian kata sandi (minimal 6 karakter).',
        greenPointerText: 'Kotak Hijau: Tombol biru "Daftar" untuk menyimpan akun siswa.',
      },
      {
        number: 3,
        title: 'Intip Kata Sandi Siswa yang Terdaftar',
        actionText: 'Klik ikon MATA di baris siswa untuk melihat sandi aslinya.',
        detailText:
          'Jika siswa lupa kata sandi, cari nama siswa di tabel lalu klik ikon mata di samping titik sandi untuk melihat sandi aslinya.',
        imageUrl: '/guide/steps/students_step3.png',
        imageAlt: 'Ikon Mata untuk Melihat Kata Sandi Siswa',
        redPointerText: 'Lingkaran Merah: Menunjuk tepat pada ikon mata untuk melihat sandi siswa.',
        tipText: 'Siswa login cukup mengetik Nama Lengkap dan Sandi (tidak peka huruf besar/kecil).',
      },
      {
        number: 4,
        title: 'Ganti atau Reset Kata Sandi Siswa',
        actionText: 'Klik ikon KUNCI jika siswa ingin mengubah kata sandi.',
        detailText:
          'Klik ikon kunci di samping ikon mata, masukkan kata sandi baru minimal 6 digit, lalu klik tombol simpan. Sandi siswa akan seketika terbarui.',
        imageUrl: '/guide/steps/students_step4.png',
        imageAlt: 'Ikon Kunci untuk Reset Kata Sandi',
        orangePointerText: 'Lingkaran Oranye: Menunjuk tepat pada ikon kunci untuk reset sandi.',
        tipText: 'Gunakan tombol hijau Excel atau merah PDF di kanan atas tabel untuk mengunduh dan membagikan daftar seluruh akun serta kata sandi siswa.',
      },
    ],
  },
  {
    id: 'sessions',
    title: 'Panduan Hasil & Peringkat Ujian',
    shortLabel: 'Hasil & Peringkat',
    icon: HiOutlineTrophy,
    summary:
      'Panduan melihat peringkat kelas secara langsung serta mengunduh rekap Excel (.xlsx) dan laporan resmi PDF berkop sekolah.',
    badgeText: '4 Langkah',
    steps: [
      {
        number: 1,
        title: 'Pilih Paket Ujian yang Hendak Direkap',
        actionText: 'Pilih paket ujian pada menu pilihan (dropdown) di bagian atas.',
        detailText:
          'Pilih paket ujian pada menu pilihan. Sistem langsung memuat rekap nilai seluruh siswa yang telah menyelesaikan tryout.',
        imageUrl: '/guide/steps/sessions_step1.png',
        imageAlt: 'Menu Dropdown Pilihan Paket Tryout',
        orangePointerText: 'Kotak Oranye: Menu dropdown pemilihan paket tryout.',
        redPointerText: 'Panah Merah: Menunjuk dropdown paket tryout yang ingin ditampilkan.',
      },
      {
        number: 2,
        title: 'Peringkat Otomatis dari Skor Tertinggi',
        actionText: 'Sistem langsung mengurutkan ranking 1 sampai seterusnya.',
        detailText:
          'Tabel secara otomatis diurutkan dari skor tertinggi ke terendah, dilengkapi rincian jumlah jawaban benar, salah, skor akhir, dan predikat capaian nilai (Sangat Baik / Baik / Cukup).',
        imageUrl: '/guide/steps/sessions_step2.png',
        imageAlt: 'Tabel Peringkat dan Nilai Siswa',
        greenPointerText: 'Lingkaran Hijau: Menandai peringkat ranking 1 siswa.',
        redPointerText: 'Lingkaran Merah: Menandai perolehan skor akhir siswa.',
      },
      {
        number: 3,
        title: 'Ekspor Rekap Lengkap ke Excel (.xlsx)',
        actionText: 'Klik tombol hijau bertuliskan "Excel".',
        detailText:
          'File spreadsheet yang terunduh sudah rapi berformat tabel resmi, lengkap dengan Kop Sekolah SD Negeri 2 Karangtengah, data siswa, dan ringkasan nilai rata-rata kelas.',
        imageUrl: '/guide/steps/sessions_step3.png',
        imageAlt: 'Tombol Hijau Ekspor Excel',
        greenPointerText: 'Kotak Hijau: Tombol hijau bertuliskan "Excel".',
        redPointerText: 'Panah Merah: Menunjuk tepat ke tombol Excel (.xlsx).',
      },
      {
        number: 4,
        title: 'Cetak Laporan PDF Resmi Berkop Dinas',
        actionText: 'Klik tombol merah bertuliskan "PDF".',
        detailText:
          'Dokumen yang terunduh siap dicetak (ukuran A4) lengkap dengan Kop Surat resmi Dinas Pendidikan, logo sekolah, tabel nilai bergaris rapi, dan lembar tanda tangan Kepala Sekolah/Guru.',
        imageUrl: '/guide/steps/sessions_step4.png',
        imageAlt: 'Tombol Merah Cetak PDF Resmi',
        orangePointerText: 'Kotak Oranye: Menandai tombol merah bertuliskan "PDF".',
        redPointerText: 'Panah Merah: Menunjuk tombol cetak dokumen PDF resmi.',
        tipText: 'Laporan PDF sudah memenuhi standar dinas dan siap dijadikan arsip fisik penilaian.',
      },
    ],
  },
]

export default function AdminGuideModal({
  isOpen,
  onClose,
  initialSection = 'tryouts',
}: AdminGuideModalProps) {
  const [activeSection, setActiveSection] = useState<GuideSectionId>(initialSection)
  const [activeStepIndex, setActiveStepIndex] = useState(0)
  const [lightboxImage, setLightboxImage] = useState<{ url: string; title: string } | null>(null)

  // Sync initialSection whenever modal opens
  useEffect(() => {
    if (isOpen) {
      setActiveSection(initialSection)
      setActiveStepIndex(0)
      setLightboxImage(null)
    }
  }, [isOpen, initialSection])

  // Reset active step when changing module section
  const handleSectionChange = (sectionId: GuideSectionId) => {
    setActiveSection(sectionId)
    setActiveStepIndex(0)
  }

  // Keyboard navigation & ESC
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        if (lightboxImage) {
          setLightboxImage(null)
        } else {
          onClose()
        }
      }
      if (isOpen && !lightboxImage) {
        if (e.key === 'ArrowRight') {
          handleNextStep()
        } else if (e.key === 'ArrowLeft') {
          handlePrevStep()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, lightboxImage, activeStepIndex, activeSection, onClose])

  if (!isOpen) return null

  const currentGuide = GUIDE_MODULES.find((g) => g.id === activeSection) || GUIDE_MODULES[0]
  const currentStep = currentGuide.steps[activeStepIndex] || currentGuide.steps[0]
  const totalSteps = currentGuide.steps.length
  const isFirstStep = activeStepIndex === 0
  const isLastStep = activeStepIndex === totalSteps - 1

  const currentModuleIndex = GUIDE_MODULES.findIndex((g) => g.id === activeSection)
  const nextModule = currentModuleIndex < GUIDE_MODULES.length - 1 ? GUIDE_MODULES[currentModuleIndex + 1] : null

  const handleNextStep = () => {
    if (!isLastStep) {
      setActiveStepIndex((prev) => prev + 1)
    } else if (nextModule) {
      handleSectionChange(nextModule.id)
    } else {
      onClose()
    }
  }

  const handlePrevStep = () => {
    if (!isFirstStep) {
      setActiveStepIndex((prev) => prev - 1)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-y-auto animate-fade-in">
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 w-full max-w-5xl rounded-3xl shadow-2xl overflow-hidden flex flex-col my-auto max-h-[94vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ============================================================ */}
        {/* 1. Modal Header: Clean, high-contrast, non-squishing         */}
        {/* ============================================================ */}
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 bg-slate-50 dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-black text-sm shrink-0 shadow-sm shadow-blue-500/20">
              <HiOutlineLightBulb className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[10px] bg-blue-100 dark:bg-blue-700 text-blue-800 dark:text-white font-extrabold uppercase px-2 py-0.5 rounded-full border border-blue-200 dark:border-transparent tracking-wider">
                  Buku Petunjuk Guru
                </span>
                <span className="text-xs text-slate-400 hidden sm:inline">&bull;</span>
                <span className="text-xs text-slate-500 dark:text-slate-400 hidden sm:inline truncate">
                  SD Negeri 2 Karangtengah
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-black text-slate-800 dark:text-slate-100 tracking-tight leading-tight mt-0.5 truncate">
                Panduan Pengoperasian Aplikasi Tryout
              </h2>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer shrink-0"
            title="Tutup Panduan (ESC)"
          >
            <HiOutlineXMark className="w-6 h-6" />
          </button>
        </div>

        {/* ============================================================ */}
        {/* 2. Module Selector Tabs: 4 Modules with distinct indicators  */}
        {/* ============================================================ */}
        <div className="bg-slate-100/90 dark:bg-slate-900/95 border-b border-slate-200/80 dark:border-slate-800 px-3 sm:px-6 py-2 overflow-x-auto no-scrollbar shrink-0">
          <div className="flex items-center gap-2 min-w-max">
            {GUIDE_MODULES.map((mod) => {
              const Icon = mod.icon
              const isActive = mod.id === activeSection
              return (
                <button
                  key={mod.id}
                  id={`guide-tab-${mod.id}`}
                  onClick={() => handleSectionChange(mod.id)}
                  className={`py-2 px-3.5 sm:px-4 rounded-xl font-extrabold text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-sm ring-2 ring-blue-600/20'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700 border border-slate-200/70 dark:border-slate-700/60'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{mod.shortLabel}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {mod.badgeText}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* ============================================================ */}
        {/* 3. Stepper Progress Bar & Quick Step Jumpers                */}
        {/* ============================================================ */}
        <div className="bg-white dark:bg-slate-900 border-b border-slate-200/60 dark:border-slate-800 px-3 sm:px-6 py-2 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-black text-blue-700 dark:text-blue-300 uppercase tracking-wider shrink-0">
              Langkah {currentStep.number} dari {totalSteps}:
            </span>
            <span className="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100 truncate">
              {currentStep.title}
            </span>
          </div>

          {/* Step Pill Indicators */}
          <div className="flex items-center gap-1 shrink-0">
            {currentGuide.steps.map((st, idx) => (
              <button
                key={st.number}
                id={`guide-step-dot-${st.number}`}
                onClick={() => setActiveStepIndex(idx)}
                className={`transition-all rounded-full flex items-center justify-center font-black cursor-pointer text-xs ${
                  idx === activeStepIndex
                    ? 'w-7 h-7 bg-blue-600 text-white shadow-xs scale-105'
                    : idx < activeStepIndex
                    ? 'w-6 h-6 bg-emerald-100 dark:bg-emerald-700 text-emerald-800 dark:text-white border border-emerald-300 dark:border-transparent'
                    : 'w-6 h-6 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200'
                }`}
                title={`Buka Langkah ${st.number}: ${st.title}`}
              >
                {st.number}
              </button>
            ))}
          </div>
        </div>

        {/* ============================================================ */}
        {/* 4. Main Stage: 2-Column Desktop / Stacked Mobile             */}
        {/* ============================================================ */}
        <div className="p-3 sm:p-5 overflow-y-auto flex-1 flex flex-col justify-center">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 lg:gap-6 items-center">
            {/* -------------------------------------------------------- */}
            {/* Left Column (md:col-span-7): The Hero Annotated Image    */}
            {/* -------------------------------------------------------- */}
            <div className="md:col-span-7 space-y-2">
              <div
                onClick={() =>
                  setLightboxImage({ url: currentStep.imageUrl, title: currentStep.title })
                }
                className="relative overflow-hidden rounded-2xl border-2 border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/50 cursor-zoom-in group shadow-md"
              >
                <img
                  src={currentStep.imageUrl}
                  alt={currentStep.imageAlt}
                  className="w-full object-contain max-h-[260px] sm:max-h-[290px] mx-auto group-hover:scale-[1.01] transition-transform duration-200"
                />

                {/* Perbesar Button Overlay */}
                <div className="absolute top-2.5 right-2.5 px-2.5 py-1 bg-black/75 hover:bg-black/90 backdrop-blur-sm text-white text-[11px] font-bold rounded-lg flex items-center gap-1.5 transition-all shadow-sm">
                  <HiOutlineMagnifyingGlassPlus className="w-3.5 h-3.5 text-blue-400" />
                  <span>Perbesar</span>
                </div>
              </div>

              {/* Visual Legend below image */}
              <div className="bg-slate-100/90 dark:bg-slate-800/80 rounded-xl p-2.5 border border-slate-200/80 dark:border-slate-700 space-y-1 text-xs">
                <div className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-400 tracking-wider flex items-center gap-1.5">
                  <HiOutlineSparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Keterangan Penanda pada Gambar:</span>
                </div>
                {currentStep.redPointerText && (
                  <div className="flex items-start gap-1.5 text-slate-700 dark:text-slate-300 text-[11px]">
                    <span className="w-2 h-2 rounded-full bg-red-600 shrink-0 mt-0.5 shadow-xs" />
                    <span className="leading-tight font-medium">{currentStep.redPointerText}</span>
                  </div>
                )}
                {currentStep.orangePointerText && (
                  <div className="flex items-start gap-1.5 text-slate-700 dark:text-slate-300 text-[11px]">
                    <span className="w-2 h-2 rounded-full bg-amber-600 shrink-0 mt-0.5 shadow-xs" />
                    <span className="leading-tight font-medium">{currentStep.orangePointerText}</span>
                  </div>
                )}
                {currentStep.greenPointerText && (
                  <div className="flex items-start gap-1.5 text-slate-700 dark:text-slate-300 text-[11px]">
                    <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0 mt-0.5 shadow-xs" />
                    <span className="leading-tight font-medium">{currentStep.greenPointerText}</span>
                  </div>
                )}
              </div>
            </div>

            {/* -------------------------------------------------------- */}
            {/* Right Column (md:col-span-5): Clear Instruction & Action */}
            {/* -------------------------------------------------------- */}
            <div className="md:col-span-5 flex flex-col justify-between space-y-3">
              <div className="space-y-2.5">
                {/* Step Header */}
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 bg-blue-100 dark:bg-blue-700 border border-blue-200 dark:border-transparent px-2 py-0.5 rounded-lg text-[11px] font-black text-blue-800 dark:text-white">
                    <span>Langkah {currentStep.number}</span>
                    <span>&bull;</span>
                    <span>{currentGuide.shortLabel}</span>
                  </div>
                  <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-100 tracking-tight leading-snug">
                    {currentStep.title}
                  </h3>
                </div>

                {/* Primary Action Callout */}
                <div className="p-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 rounded-xl space-y-0.5">
                  <span className="text-[10px] font-black uppercase text-blue-700 dark:text-blue-300 tracking-wider block">
                    Yang Harus Dilakukan:
                  </span>
                  <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 leading-snug">
                    {currentStep.actionText}
                  </p>
                </div>

                {/* Detailed Instruction */}
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-normal whitespace-pre-line">
                  {currentStep.detailText}
                </p>

                {/* Optional Helpful Tip */}
                {currentStep.tipText && (
                  <div className="p-2 bg-amber-50 dark:bg-slate-800 border border-amber-200 dark:border-slate-700 rounded-xl flex items-start gap-1.5">
                    <HiOutlineLightBulb className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <p className="text-[10px] sm:text-[11px] text-amber-900/90 dark:text-amber-200 leading-snug font-medium">
                      {currentStep.tipText}
                    </p>
                  </div>
                )}
              </div>

              {/* Big, Easy Action Navigation Buttons */}
              <div className="pt-1 space-y-1.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    id="guide-btn-prev"
                    disabled={isFirstStep}
                    onClick={handlePrevStep}
                    className={`py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      !isFirstStep
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 border border-slate-200 dark:border-slate-700'
                        : 'opacity-30 cursor-not-allowed bg-slate-100 dark:bg-slate-800 text-slate-400'
                    }`}
                  >
                    <HiOutlineArrowLeft className="w-3.5 h-3.5" />
                    <span>Kembali</span>
                  </button>

                  <button
                    type="button"
                    id="guide-btn-next"
                    onClick={handleNextStep}
                    className={`flex-1 py-2 px-4 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md ${
                      !isLastStep
                        ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-sm'
                        : nextModule
                        ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-sm'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                    }`}
                  >
                    {!isLastStep ? (
                      <>
                        <span>Lanjut ke Langkah {currentStep.number + 1}</span>
                        <HiOutlineArrowRight className="w-4 h-4" />
                      </>
                    ) : nextModule ? (
                      <>
                        <span>Lanjut ke {nextModule.shortLabel}</span>
                        <HiOutlineArrowRight className="w-4 h-4" />
                      </>
                    ) : (
                      <>
                        <HiOutlineCheckCircle className="w-4 h-4" />
                        <span>Selesai & Tutup Panduan</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="text-center text-[10px] text-slate-400 dark:text-slate-500 font-medium">
                  Tekan panah keyboard <span className="font-bold">←</span> atau{' '}
                  <span className="font-bold">→</span> untuk berpindah langkah.
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ============================================================ */}
        {/* 5. Modal Footer: Fast Module Switching & Close               */}
        {/* ============================================================ */}
        <div className="px-4 py-3 bg-slate-50 dark:bg-slate-900 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-bold">Modul Aktif:</span>
            <span className="text-blue-700 dark:text-blue-300 font-extrabold">
              {currentGuide.shortLabel}
            </span>
            <span>&bull;</span>
            <span>Total {totalSteps} Langkah Tersedia</span>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="py-2 px-5 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-100 font-extrabold text-xs rounded-xl transition-all cursor-pointer flex items-center gap-1.5"
            >
              <HiOutlineCheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Saya Mengerti / Tutup</span>
            </button>
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* 6. Lightbox Fullscreen Image View Modal                      */}
      {/* ============================================================ */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-60 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-3 sm:p-6 animate-fade-in"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="max-w-5xl w-full bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-3 sm:p-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between text-white shrink-0">
              <span className="text-xs sm:text-sm font-bold truncate">
                Pratinjau Penuh: {lightboxImage.title}
              </span>
              <button
                onClick={() => setLightboxImage(null)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                <HiOutlineXMark className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 sm:p-6 overflow-auto flex items-center justify-center bg-black/50">
              <img
                src={lightboxImage.url}
                alt={lightboxImage.title}
                className="max-w-full max-h-[75vh] object-contain rounded-xl border border-slate-800 shadow-md"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
