# Walkthrough & Dokumentasi Teknis Sistem Tryout TKA
**SD Negeri 2 Karangtengah — Korwilcam Dindik Wangon, Kabupaten Banyumas**

Dokumen ini memuat spesifikasi alur sistem, pemodelan perangkat lunak, rancangan antarmuka, hasil pengujian fungsional (*Blackbox Testing*), serta skema basis data aplikasi **Tryout Tes Kemampuan Akademik (TKA)** berbasis web ([App.tsx](file:///d:/1ZERO/tryout-sdn2karteng/src/App.tsx), [routes/index.tsx](file:///d:/1ZERO/tryout-sdn2karteng/src/routes/index.tsx)).

---

## 1. Flowchart Bisnis (Alur Proses Bisnis)

Flowchart bisnis menggambarkan alur operasional penyelenggaraan ujian dari tahap persiapan oleh Guru Kelas 6, pelaksanaan ujian oleh Siswa dengan pengawasan *anti-cheat* otomatis (toleransi pindah layar 8 detik), hingga rekapitulasi nilai resmi berkop sekolah.

```mermaid
flowchart TD
    Start(["Mulai Penyelenggaraan Tryout TKA"]) --> PrepGuru["Guru Masuk ke Panel Admin (/admin)"]
    PrepGuru --> KelolaSiswa["Guru Mendaftarkan Akun Siswa & Ekspor Daftar Sandi (Excel/PDF)"]
    KelolaSiswa --> BuatPaket["Guru Membuat Paket Tryout Baru (BIN & MTK, Durasi & Jumlah Soal)"]
    BuatPaket --> IsiSoal["Guru Mengisi Butir Soal 1-30, Stimulus Gambar, & Kunci Jawaban A-D"]
    IsiSoal --> ToggleAktif{"Jam Ujian Dimulai?"}
    ToggleAktif -- "Belum" --> StatusDraft["Paket Berstatus Nonaktif (Tampil Tanpa Tombol Kerjakan)"]
    StatusDraft --> ToggleAktif
    ToggleAktif -- "Ya, Aktifkan Saklar" --> BukaSesi["Sistem Mengaktifkan Sesi Ujian & Menampilkan Tombol Kerjakan"]

    BukaSesi --> LoginSiswa["Siswa Masuk dengan Nama Lengkap & Kata Sandi (/login)"]
    LoginSiswa --> PilihPaket["Siswa Memilih Paket Tryout Aktif di Beranda (/)"]
    PilihPaket --> BacaAturan["Siswa Membaca Petunjuk Pengerjaan Kelas 6 (/tryout/:sessionId)"]
    BacaAturan --> CekMasihAktif{"Tryout Masih Aktif di Server?"}
    CekMasihAktif -- "Tidak (Dinonaktifkan Guru)" --> PilihPaket
    CekMasihAktif -- "Ya" --> MulaiSubtes["Siswa Memulai Subtes (Bahasa Indonesia / Matematika)"]

    MulaiSubtes --> AcakSoal["Sistem Mengacak Urutan Soal & Opsi A-D Secara Deterministik"]
    AcakSoal --> Kerjakan["Siswa Menjawab Soal / Menandai Ragu-ragu (Autosave ke Database)"]

    Kerjakan --> CekCurang{"Siswa Keluar Tab / Layar > 8 Detik?"}
    CekCurang -- "Ya (< 3x Pelanggaran)" --> CatatPelanggaran["Tambah Hitungan Pelanggaran & Tampilkan Peringatan"]
    CatatPelanggaran --> Kerjakan
    CekCurang -- "Ya (> 3x Pelanggaran)" --> AutoSubmitCurang["Diskualifikasi / Auto-Submit Paksa Subtes"]

    CekCurang -- "Tidak" --> CekSelesai{"Waktu Habis atau Klik Selesaikan Ujian?"}
    CekSelesai -- "Belum" --> Kerjakan
    CekSelesai -- "Ya" --> HitungSkor["Server Menghitung Skor Subtes & Menyimpan Hasil"]
    AutoSubmitCurang --> HitungSkor

    HitungSkor --> CekSemuaSubtes{"Semua Subtes (BIN & MTK) Selesai?"}
    CekSemuaSubtes -- "Belum" --> MulaiSubtes
    CekSemuaSubtes -- "Sudah" --> RekapNilai["Hitung Skor Akhir & Perbarui Peringkat (Dense Rank: 1, 1, 2)"]

    RekapNilai --> TampilHasil["Siswa Melihat Nilai Akhir & Pembahasan Soal (/results/:attemptId)"]
    RekapNilai --> LaporanGuru["Guru Mengunduh Rekap Nilai Excel (.xlsx) & Cetak PDF Resmi Berkop Dinas"]
    TampilHasil --> End(["Selesai"])
    LaporanGuru --> End
```

---

## 2. Use Case Diagram

Diagram berikut memetakan hak akses dan fungsionalitas antara dua aktor utama sistem: **Guru (Admin)** dan **Siswa (Peserta Ujian)**.

```mermaid
flowchart LR
    Guru["Aktor: Guru / Pengawas (role = teacher)"]
    Siswa["Aktor: Siswa Kelas 6 (role = student)"]

    subgraph SistemTryout["Sistem Aplikasi Tryout TKA SDN 2 Karangtengah"]
        direction TB
        subgraph AuthGroup["Autentikasi & Preferensi"]
            UC_LoginGuru(["Login dengan Email & Kata Sandi"])
            UC_LoginSiswa(["Login dengan Nama Lengkap & Kata Sandi"])
            UC_ResolveEmail(["Resolusi Email Siswa via RPC Case-Insensitive"])
            UC_Theme(["Ganti Tema Tampilan Terang / Gelap"])
            UC_Logout(["Keluar Sesi & Auto-Logout Inaktivitas 2 Jam"])
        end

        subgraph AdminGroup["Modul Panel Guru (/admin)"]
            UC_CRUDTryout(["Kelola Paket Tryout (Buat, Edit Durasi, Hapus)"])
            UC_ToggleTryout(["Aktifkan / Nonaktifkan Saklar Akses Ujian"])
            UC_PreviewSoal(["Pratinjau Daftar Butir Soal & Kunci Jawaban"])
            UC_BankSoal(["Kelola Bank Soal Grid 1-30 & Autosave Draf"])
            UC_UploadImg(["Unggah & Kompresi Gambar Stimulus / Opsi"])
            UC_KelolaSiswa(["Kelola Akun Siswa (Tambah, Lihat/Reset Sandi, Ekspor Akun)"])
            UC_RekapNilai(["Lihat Peringkat Kelas & Ekspor Laporan Excel / PDF Kop Resmi"])
            UC_Panduan(["Buka Buku Petunjuk Guru Interaktif 18 Langkah"])
        end

        subgraph StudentGroup["Modul Ujian Siswa (/, /tryout, /results)"]
            UC_Dashboard(["Lihat Paket Tryout Aktif & Peringkat Keseluruhan"])
            UC_InfoUjian(["Baca Petunjuk Pengerjaan & Pilih Subtes"])
            UC_KerjakanUjian(["Kerjakan Lembar Ujian Split-Screen (Jawab & Ragu-ragu)"])
            UC_AntiCheat(["Deteksi Kecurangan Pindah Layar > 8 Detik & Auto-Submit"])
            UC_LihatHasil(["Lihat Ringkasan Skor Akhir & Pembahasan Soal"])
            UC_MulaiUlang(["Mulai Ulang Ujian (Reset Attempt)"])
        end
    end

    Guru --> UC_LoginGuru
    Guru --> UC_Theme
    Guru --> UC_Logout
    Guru --> UC_CRUDTryout
    Guru --> UC_ToggleTryout
    Guru --> UC_PreviewSoal
    Guru --> UC_BankSoal
    Guru --> UC_KelolaSiswa
    Guru --> UC_RekapNilai
    Guru --> UC_Panduan

    UC_BankSoal -. "<<include>>" .-> UC_UploadImg

    Siswa --> UC_LoginSiswa
    Siswa --> UC_Theme
    Siswa --> UC_Logout
    Siswa --> UC_Dashboard
    Siswa --> UC_InfoUjian
    Siswa --> UC_KerjakanUjian
    Siswa --> UC_LihatHasil
    Siswa --> UC_MulaiUlang

    UC_LoginSiswa -. "<<include>>" .-> UC_ResolveEmail
    UC_KerjakanUjian -. "<<include>>" .-> UC_AntiCheat
```

---

## 3. Activity Diagram

### 3.1. Activity Diagram — Pengelolaan Ujian & Bank Soal oleh Guru

```mermaid
flowchart TD
    A(["Mulai"]) --> B["Guru Login ke /login (Tab Guru)"]
    B --> C{"Kredensial Valid & Role = Teacher?"}
    C -- "Tidak" --> D["Tampilkan Pesan Kesalahan Login"]
    D --> B
    C -- "Ya" --> E["Redirect Otomatis ke Panel Admin (/admin)"]

    E --> F{"Pilih Menu Pengelolaan"}
    F -- "Kelola Siswa" --> G["Input Nama Lengkap & Kata Sandi Siswa -> Klik Daftar"]
    G --> H["Akun Tersimpan Tanpa Memutus Sesi Guru & Dapat Diekspor ke Excel/PDF"]

    F -- "Kelola Tryout" --> I["Input Judul Tryout, Centang BIN/MTK, Atur Soal & Durasi"]
    I --> J["Klik + Buat Tryout (Status Awal: Nonaktif)"]
    J --> K["Geser Saklar Toggle ke HIJAU (Aktif) Saat Jam Ujian Dimulai"]

    F -- "Bank Soal" --> L["Pilih Paket Tryout & Subtes (Bahasa Indonesia / Matematika)"]
    L --> M["Klik Nomor Soal (1-30) pada Grid Interaktif 6x5"]
    M --> N["Ketik Teks Stimulus/Pertanyaan, Unggah Gambar (Opsional)"]
    N --> O["Pilih Kunci Jawaban Benar (Pilihan A/B/C/D) & Isi Opsi A-D"]
    O --> P["Autosave Berjalan / Klik Simpan Soal ke Database"]

    F -- "Hasil & Peringkat" --> Q["Pilih Paket Tryout pada Dropdown"]
    Q --> R["Tampilkan Tabel Peringkat Otomatis dari Nilai Tertinggi"]
    R --> S["Klik Tombol Excel (.xlsx) atau PDF Resmi Berkop Sekolah"]

    H --> T(["Selesai"])
    K --> T
    P --> T
    S --> T
```

### 3.2. Activity Diagram — Pengerjaan Ujian & Sistem Anti-Cheat Siswa

```mermaid
flowchart TD
    S_Start(["Mulai"]) --> S_Login["Siswa Input Nama Lengkap & Kata Sandi di /login"]
    S_Login --> S_RPC["RPC resolve_student_login Mencari Email Akun Siswa"]
    S_RPC --> S_Auth{"Autentikasi Berhasil?"}
    S_Auth -- "Tidak" --> S_Err["Tampilkan Pesan Nama / Kata Sandi Salah"]
    S_Err --> S_Login
    S_Auth -- "Ya" --> S_Home["Masuk ke Beranda Siswa (/) & Pilih Paket Tryout Aktif"]

    S_Home --> S_Info["Buka Halaman Petunjuk Pengerjaan (/tryout/:sessionId)"]
    S_Info --> S_StartSub["Klik Mulai Subtes -> Masuk ke Ruang Ujian (/tryout/:sessionId/exam)"]
    S_StartSub --> S_Shuffle["Sistem Mengacak Soal & Opsi Berdasarkan Seed Attempt ID"]

    S_Shuffle --> S_Loop["Tampilkan Stimulus (Kiri) & Pertanyaan + Pilihan A-D (Kanan)"]
    S_Loop --> S_Action{"Aktivitas Siswa di Ruang Ujian"}

    S_Action -- "Pilih Opsi A/B/C/D atau Ragu-ragu" --> S_Save["Simpan Jawaban ke Zustand & Upsert ke Tabel student_answers"]
    S_Save --> S_Loop

    S_Action -- "Keluar Tab / Minimize / Blur Layar" --> S_Timer["Mulai Hitung Mundur Peringatan Anti-Cheat (8 Detik)"]
    S_Timer --> S_Back{"Kembali Dalam <= 8 Detik?"}
    S_Back -- "Ya" --> S_Safe["Batalkan Penalti & Lanjutkan Ujian"]
    S_Safe --> S_Loop
    S_Back -- "Tidak (> 8 Detik)" --> S_Viol["Tambah violation_count (+1) di Database"]
    S_Viol --> S_MaxViol{"violation_count > 3?"}
    S_MaxViol -- "Tidak (1-3x)" --> S_WarnModal["Tampilkan Modal Peringatan Pelanggaran"]
    S_WarnModal --> S_Loop
    S_MaxViol -- "Ya (> 3x)" --> S_Penalty["Set is_penalized = true & Paksa Submit Ujian Otomatis"]

    S_Action -- "Klik Selesaikan Ujian / Waktu Habis" --> S_Confirm["Konfirmasi Ringkasan Soal Terjawab, Ragu-ragu, & Kosong"]
    S_Confirm --> S_Submit["Kirim & Evaluasi Jawaban Subtes terhadap Kunci Jawaban"]
    S_Penalty --> S_Submit

    S_Submit --> S_CheckAll{"Semua Subtes Selesai?"}
    S_CheckAll -- "Belum" --> S_Info
    S_CheckAll -- "Sudah" --> S_Final["Hitung Skor Total Tryout & Redirect Instan ke /results/:attemptId"]
    S_Final --> S_End(["Selesai"])
```

---

## 4. Sequence Diagram

### 4.1. Sequence Diagram — Login Siswa, Pengerjaan Ujian, Anti-Cheat, & Penilaian Akhir

```mermaid
sequenceDiagram
    autonumber
    actor Siswa as Siswa Kelas 6
    participant UI as React Frontend (Vite + Zustand)
    participant Auth as Supabase Auth
    participant DB as Supabase PostgreSQL (RLS & RPC)

    Note over Siswa,DB: Tahap 1: Login Siswa Menggunakan Nama Lengkap
    Siswa->>UI: Input Nama Lengkap & Kata Sandi (LoginPage.tsx)
    UI->>DB: RPC resolve_student_login(p_full_name)
    DB-->>UI: Return email siswa (contoh: alfian@tryout.lokal)
    UI->>Auth: signInWithPassword(email, password)
    Auth-->>UI: Return Session JWT & User Metadata
    UI->>DB: SELECT * FROM profiles WHERE id = user.id
    DB-->>UI: Return Profile (role = 'student')
    UI-->>Siswa: Redirect ke Beranda Siswa (/)

    Note over Siswa,DB: Tahap 2: Memulai Sesi Ujian & Pengacakan Deterministik
    Siswa->>UI: Klik "Mulai Tryout" -> "Mulai Subtes" (TryoutInfoPage.tsx)
    UI->>DB: UPSERT tryout_attempts & subtest_attempts (status = 'in_progress')
    DB-->>UI: Return attempt_id & subtest_attempt_id
    UI->>DB: SELECT questions(*, answer_options(*)) WHERE subtest_id = ...
    DB-->>UI: Return Daftar 30 Butir Soal & Opsi Jawaban
    UI->>UI: seedRandom(attemptId) -> Acak Urutan Soal & Opsi A-D
    UI-->>Siswa: Render Lembar Ujian 2 Kolom (TryoutPage.tsx)

    Note over Siswa,DB: Tahap 3: Menjawab Soal & Deteksi Anti-Cheat (Batas 8 Detik)
    Siswa->>UI: Klik Pilihan Jawaban (A/B/C/D) atau Ceklis Ragu-ragu
    UI->>DB: UPSERT student_answers (selected_answer, is_doubted)
    DB-->>UI: 200 OK (Tersimpan)

    opt Siswa Keluar Tab / Pindah Aplikasi > 8 Detik
        Siswa->>UI: Event visibilitychange (hidden) / window blur > 8 detik
        UI->>DB: UPDATE subtest_attempts SET violation_count = violation_count + 1
        alt violation_count <= 3
            UI-->>Siswa: Tampilkan Modal Peringatan Pelanggaran (Maksimal 3x)
        else violation_count > 3
            UI->>DB: UPDATE subtest_attempts SET is_penalized = true
            UI->>UI: Trigger handleSubmitSubtest(isAutoSubmit = true)
        end
    end

    Note over Siswa,DB: Tahap 4: Pengumpulan Ujian & Penilaian Otomatis
    Siswa->>UI: Klik "Selesaikan Ujian" -> "Ya, Selesaikan"
    UI->>DB: SELECT questions(id, correct_answer) & student_answers(*)
    DB-->>UI: Return Kunci Jawaban & Jawaban Siswa
    UI->>UI: Hitung correct_count, wrong_count, unanswered_count, & score
    UI->>DB: UPDATE subtest_attempts SET status='completed', score=...
    alt Seluruh Subtes dalam Tryout Sudah Selesai
        UI->>DB: UPDATE tryout_attempts SET status='completed', total_score=avg(score)
        UI->>DB: UPSERT global_rankings (total_score tertinggi siswa)
        UI-->>Siswa: Redirect Langsung ke Halaman Hasil (/results/:attemptId)
    else Masih Ada Subtes Berikutnya
        UI-->>Siswa: Kembali ke Halaman Info Subtes (/tryout/:sessionId)
    end
```

### 4.2. Sequence Diagram — Pembuatan Soal (Autosave) & Cetak Laporan Resmi oleh Guru

```mermaid
sequenceDiagram
    autonumber
    actor Guru as Guru (Admin)
    participant AdminUI as Panel Admin (QuestionBank & SessionResults)
    participant Storage as Supabase Storage (question-images)
    participant DB as Supabase PostgreSQL

    Note over Guru,DB: Modul Bank Soal (Autosave & Upload Gambar)
    Guru->>AdminUI: Pilih Paket Tryout, Subtes, & Nomor Soal (1-30)
    AdminUI->>DB: SELECT * FROM questions WHERE subtest_id=... AND question_number=...
    DB-->>AdminUI: Return Data Soal & answer_options (Jika Sudah Terisi)
    opt Guru Mengunggah Gambar Stimulus / Opsi
        Guru->>AdminUI: Pilih File Gambar (PNG/JPG)
        AdminUI->>AdminUI: processImage() (Kompresi Canvas WebP/JPEG)
        AdminUI->>Storage: upload('question-images', fileName, blob)
        Storage-->>AdminUI: Return Public Image URL
    end
    Guru->>AdminUI: Ketik Pertanyaan, Pilih Kunci Jawaban (A-D), & Isi Opsi A-D
    AdminUI->>AdminUI: Simpan Draf ke localStorage & Debounce Autosave (1.5 detik)
    AdminUI->>DB: UPSERT questions & UPSERT answer_options (A, B, C, D)
    DB-->>AdminUI: 200 OK -> Indikator "Tersimpan otomatis" & Nomor Grid Menyala Hijau

    Note over Guru,DB: Modul Hasil & Peringkat (Ekspor Excel & PDF Kop Dinas)
    Guru->>AdminUI: Buka Tab "Hasil & Peringkat" & Pilih Paket Tryout
    AdminUI->>DB: SELECT tryout_attempts(*, profiles(full_name, role), subtest_attempts(*))
    DB-->>AdminUI: Return Data Nilai Seluruh Siswa
    AdminUI->>AdminUI: Urutkan Skor Tertinggi ke Terendah & Hitung Predikat
    Guru->>AdminUI: Klik Tombol "Excel" atau "PDF"
    AdminUI->>AdminUI: Generate File .xlsx (SheetJS) / Dokumen A4 Kop Banyumas (jsPDF)
    AdminUI-->>Guru: Unduh File Laporan Resmi ke Perangkat Guru
```

---

## 5. Entity Relationship Diagram (ERD)

Diagram relasi entitas basis data PostgreSQL pada Supabase yang terdiri dari **11 tabel utama**:

```mermaid
erDiagram
    profiles {
        uuid id PK
        text full_name
        text email UK
        text role "student | teacher"
        text student_password "Sandi plaintext khusus siswa"
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    subjects {
        uuid id PK
        text name "Bahasa Indonesia | Matematika"
        text code UK "BIN | MTK"
        integer display_order
        timestamptz created_at
    }

    tryouts {
        uuid id PK
        text title
        uuid created_by FK
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    tryout_subtests {
        uuid id PK
        uuid tryout_id FK
        uuid subject_id FK
        integer duration_minutes
        integer total_questions
        integer display_order
        timestamptz created_at
        timestamptz updated_at
    }

    questions {
        uuid id PK
        uuid subtest_id FK
        integer question_number
        text question_text
        text question_image_url
        text correct_answer "A | B | C | D"
        timestamptz created_at
        timestamptz updated_at
    }

    answer_options {
        uuid id PK
        uuid question_id FK
        text option_label "A | B | C | D"
        text option_text
        text option_image_url
    }

    tryout_sessions {
        uuid id PK
        uuid tryout_id FK
        text room_code UK
        text share_link
        text status "draft | active | completed"
        timestamptz created_at
        timestamptz updated_at
    }

    tryout_attempts {
        uuid id PK
        uuid session_id FK
        uuid student_id FK
        text status "in_progress | completed"
        numeric total_score
        timestamptz started_at
        timestamptz finished_at
        timestamptz created_at
    }

    subtest_attempts {
        uuid id PK
        uuid attempt_id FK
        uuid subtest_id FK
        text status "not_started | in_progress | completed | timed_out"
        numeric score
        integer correct_count
        integer wrong_count
        integer unanswered_count
        integer violation_count "Hitungan pindah layar > 8 detik"
        boolean is_penalized "True jika pelanggaran > 3x"
        timestamptz started_at
        timestamptz finished_at
    }

    student_answers {
        uuid id PK
        uuid subtest_attempt_id FK
        uuid question_id FK
        text selected_answer "A | B | C | D | NULL"
        boolean is_doubted
        boolean is_correct
        timestamptz answered_at
        timestamptz updated_at
    }

    global_rankings {
        uuid id PK
        uuid student_id FK,UK
        numeric total_score
        integer total_tryouts_joined
        integer rank_position
        timestamptz last_calculated_at
    }

    profiles ||--o{ tryouts : "created_by"
    profiles ||--o{ tryout_attempts : "student_id"
    profiles ||--o| global_rankings : "student_id"
    subjects ||--o{ tryout_subtests : "subject_id"
    tryouts ||--o{ tryout_subtests : "tryout_id"
    tryouts ||--o{ tryout_sessions : "tryout_id"
    tryout_subtests ||--o{ questions : "subtest_id"
    tryout_subtests ||--o{ subtest_attempts : "subtest_id"
    questions ||--o{ answer_options : "question_id"
    questions ||--o{ student_answers : "question_id"
    tryout_sessions ||--o{ tryout_attempts : "session_id"
    tryout_attempts ||--o{ subtest_attempts : "attempt_id"
    subtest_attempts ||--o{ student_answers : "subtest_attempt_id"
```

---

## 6. Wireframe Antarmuka (UI Wireframe)

### 6.1. Halaman Login Siswa & Guru (`/login`) — [LoginPage.tsx](file:///d:/1ZERO/tryout-sdn2karteng/src/features/auth/components/LoginPage.tsx)
```text
+-----------------------------------------------------------------------------------+
|                                                       [ Ikon Tema: Terang/Gelap ] |
|                                                                                   |
|                          +-----------------------------+                          |
|                          |         [Logo Sekolah]      |                          |
|                          |         Tryout TKA          |                          |
|                          |   SD Negeri 2 Karangtengah  |                          |
|                          |                             |                          |
|                          |  +-----------+-----------+  |                          |
|                          |  | [ Siswa ] |   Guru    |  |  <-- Tab Pemilihan Peran |
|                          |  +-----------+-----------+  |                          |
|                          |                             |                          |
|                          |  NAMA LENGKAP               |                          |
|                          |  [ Ketik nama lengkap...  ] |                          |
|                          |                             |                          |
|                          |  KATA SANDI                 |                          |
|                          |  [ Masukkan kata sandi.. O] |                          |
|                          |                             |                          |
|                          |  [      Masuk Ujian       ] |  <-- Tombol Biru Utama   |
|                          +-----------------------------+                          |
|                                                                                   |
+-----------------------------------------------------------------------------------+
```

### 6.2. Beranda Siswa (`/`) — [HomePage.tsx](file:///d:/1ZERO/tryout-sdn2karteng/src/features/home/components/HomePage.tsx)
```text
+-----------------------------------------------------------------------------------+
| [Logo] Tryout TKA SDN 2 Karangtengah     [Tema]  Halo, Alfian (SISWA) [Keluar]    |
+-----------------------------------------------------------------------------------+
|                                                                                   |
|  +-----------------------------------------------------------------------------+  |
|  | SELAMAT DATANG DI PORTAL UJIAN TKA                                          |  |
|  | Pilih paket tryout yang aktif di bawah ini untuk mulai mengerjakan ujian.   |  |
|  +-----------------------------------------------------------------------------+  |
|                                                                                   |
|  DAFTAR TRYOUT                                                                    |
|  +--------------------------------------+  +-----------------------------------+  |
|  | Tryout TKA Akbar 2026        [AKTIF] |  | Simulasi TKA Paket 2   [NONAKTIF] |  |
|  | - Bahasa Indonesia (30 Soal, 75m)    |  | - Bahasa Indonesia (30 Soal, 75m) |  |
|  | - Matematika (30 Soal, 75m)          |  | - Matematika (30 Soal, 75m)       |  |
|  |                      [ Kerjakan -> ] |  |                     Ujian Ditutup |  |
|  +--------------------------------------+  +-----------------------------------+  |
|                                                                                   |
|  PERINGKAT KESELURUHAN (DENSE RANK — SKOR SAMA PERINGKAT SAMA)                    |
|  +-----------------------------------------------------------------------------+  |
|  | PERINGKAT | NAMA SISWA               | TRYOUT DIIKUTI | TOTAL SKOR          |  |
|  |-----------+--------------------------+----------------+---------------------|  |
|  |     1     | Alfian Dhiyaa Fahrizi    |     2 Paket    |        93.3         |  |
|  |     1     | Alifah Resky Nurjannah   |     2 Paket    |        93.3         |  |
|  |     2     | Bima Sakti Pratama       |     2 Paket    |        90.0         |  |
|  +-----------------------------------------------------------------------------+  |
+-----------------------------------------------------------------------------------+
```

### 6.3. Ruang Lembar Ujian Split-Screen TKA (`/tryout/:sessionId/exam`) — [TryoutPage.tsx](file:///d:/1ZERO/tryout-sdn2karteng/src/features/tryout/components/TryoutPage.tsx)
```text
+-----------------------------------------------------------------------------------+
| [Logo] Tryout TKA | Bahasa Indonesia       [A-][A][A+] [01:14:22] [Daftar Soal]   |
+-----------------------------------------------------------------------------------+
| SOAL NO. 1 DARI 30                      | PILIH SALAH SATU JAWABAN:               |
|-----------------------------------------+-----------------------------------------|
| WACANA / STIMULUS SOAL:                 | Kalimat utama paragraf tersebut         |
|                                         | adalah...                               |
| Bacalah paragraf berikut!               |                                         |
| SD Negeri 2 Karangtengah mengadakan     | +-------------------------------------+ |
| kegiatan Jumat Bersih setiap pekan.     | | (A) SD Negeri 2 Karangtengah        | |
| Seluruh siswa kelas 6 bekerja bakti     | |     mengadakan Jumat Bersih...      | |
| membersihkan taman sekolah...           | +-------------------------------------+ |
|                                         | +-------------------------------------+ |
| +-------------------------------------+ | | (B) Seluruh siswa kelas 6 bekerja   | |
| |      [ Gambar Stimulus Soal ]       | | |     bakti membersihkan taman...     | |
| |        (Klik untuk Perbesar)        | | +-------------------------------------+ |
| +-------------------------------------+ | +-------------------------------------+ |
|                                         | | (C) Lingkungan belajar di sekolah...| |
|                                         | +-------------------------------------+ |
|                                         | +-------------------------------------+ |
|                                         | | (D) Taman sekolah dibersihkan...    | |
|                                         | +-------------------------------------+ |
+-----------------------------------------+-----------------------------------------+
| [ < Soal sebelumnya ]   [ ] Ragu-ragu   [ Selesaikan Ujian ]  [ Soal berikutnya >]|
+-----------------------------------------------------------------------------------+
```

### 6.4. Halaman Hasil & Pembahasan (`/results/:attemptId`) — [ResultsPage.tsx](file:///d:/1ZERO/tryout-sdn2karteng/src/features/results/components/ResultsPage.tsx)
```text
+-----------------------------------------------------------------------------------+
| [<- Kembali ke Beranda]               HASIL UJIAN TRYOUT TKA              [Tema]  |
+-----------------------------------------------------------------------------------+
|  +-----------------------------------------------------------------------------+  |
|  |                        SKOR AKHIR ANDA: 93.3 / 100                          |  |
|  |                     Predikat: Luar Biasa! Pertahankan!                      |  |
|  |         [ 28 Jawaban Benar ]   [ 2 Jawaban Salah ]   [ 0 Kosong ]           |  |
|  +-----------------------------------------------------------------------------+  |
|                                                                                   |
|  [ Tab: Ringkasan Nilai Subtes ]    [ Tab: Pembahasan Soal Lengkap (1 - 30) ]     |
|  +-----------------------------------------------------------------------------+  |
|  | Soal #1 - [BENAR]                                                           |  |
|  | Pertanyaan: Kalimat utama paragraf tersebut adalah...                       |  |
|  | +-------------------------------------------------------------------------+ |  |
|  | | (A) SD Negeri 2 Karangtengah mengadakan... [JAWABAN ANDA] [JAWABAN BENAR]| |  |
|  | +-------------------------------------------------------------------------+ |  |
|  +-----------------------------------------------------------------------------+  |
+-----------------------------------------------------------------------------------+
```

### 6.5. Panel Admin Guru (`/admin`) — [AdminPage.tsx](file:///d:/1ZERO/tryout-sdn2karteng/src/features/admin/components/AdminPage.tsx)
```text
+----------------------+------------------------------------------------------------+
| [Logo] Panel Guru    |  MODUL AKTIF (Contoh: BANK SOAL TRYOUT)                    |
| SDN 2 Karangtengah   |  +------------------------------------------------------+  |
|----------------------|  | Bank Soal [Petunjuk]   [Paket Tryout v] [BIN | MTK]  |  |
| MENU UTAMA:          |  |------------------------------------------------------|  |
| [x] Kelola Tryout    |  | PILIH NOMOR SOAL (Kisi Grid Interaktif 6x5):         |  |
| [ ] Bank Soal        |  | [01][02][03][04][05][06][07][08][09][10]             |  |
| [ ] Kelola Siswa     |  | [11][12][13][14][15][16][17][18][19][20]             |  |
| [ ] Hasil & Peringkat|  | [21][22][23][24][25][26][27][28][29][30]             |  |
|                      |  |------------------------------------------------------|  |
| BANTUAN:             |  | Form Soal Nomor 1 (Mode Edit)  [Tersimpan otomatis]  |  |
| [?] Panduan Guru     |  | TEKS STIMULUS / PERTANYAAN SOAL                      |  |
|                      |  | [ Ketik wacana atau teks pertanyaan di sini...     ] |  |
|----------------------|  | GAMBAR STIMULUS: [ Pilih Gambar Stimulus ]           |  |
| MASUK SEBAGAI:       |  | KUNCI JAWABAN:   ([Pilihan A]) [Pilihan B] [C] [D]   |  |
| guru@sdn2karteng...  |  | PILIHAN JAWABAN:                                     |  |
| [GURU]               |  | (A) [ Teks pilihan jawaban A...                    ] |  |
| Tema: [ Terang ]     |  | (B) [ Teks pilihan jawaban B...                    ] |  |
| [ Keluar Sesi ]      |  |                         [ Perbarui Soal Nomor 1 ]    |  |
+----------------------+------------------------------------------------------------+
```

---

## 7. Pengujian Fungsional (*Blackbox Testing*)

Tabel berikut merangkum hasil pengujian fungsional (*Blackbox Testing*) terhadap seluruh modul aplikasi Tryout TKA SD Negeri 2 Karangtengah:

| Kode Uji | Modul | Skenario Pengujian | Kasus Uji / Input | Hasil yang Diharapkan | Hasil Aktual | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-01** | Autentikasi | Login Guru dengan Email & Sandi | Input email guru & kata sandi valid pada tab Guru | Masuk ke `/admin` secara instan tanpa reload halaman (F5) | Teredireksi instan ke `/admin` tanpa reload | **LULUS** |
| **TC-02** | Autentikasi | Login Siswa *Case-Insensitive* | Input Nama Lengkap (`"Alfian Dhiyaa Fahrizi"`) & sandi (`"alfian_1"`) | RPC `resolve_student_login` menemukan email siswa & masuk ke `/` | Resolusi RPC berhasil, siswa langsung masuk ke Beranda (`/`) | **LULUS** |
| **TC-03** | Autentikasi | Logout Akun Guru & Siswa | Klik tombol `"Keluar Sesi"` | Sesi auth terhapus bersih & diarahkan kembali ke `/login` | State auth di-reset bersih & redirect instan ke `/login` | **LULUS** |
| **TC-04** | Panel Guru | Navigasi Antar Tab Admin | Klik tab `"Kelola Tryout"`, `"Bank Soal"`, `"Kelola Siswa"`, `"Hasil & Peringkat"` | Konten tab berpindah instan tanpa *unmount* atau kehilangan input form | Perpindahan tab instan; state form tetap terjaga | **LULUS** |
| **TC-05** | Kelola Tryout | Pembuatan Paket Tryout Baru | Input judul tryout, centang mapel BIN & MTK, atur jumlah soal & durasi, klik `"+ Buat Tryout"` | Paket baru tersimpan di database dengan status awal `Nonaktif` | Paket tersimpan ke Supabase & tampil di Daftar Paket Tryout | **LULUS** |
| **TC-06** | Kelola Tryout | Toggle Saklar Aktif Tryout | Geser saklar toggle paket tryout ke kanan (`Aktif`) | `is_active = true` dan sesi aktif (`tryout_sessions`) otomatis dibuat | Saklar berubah hijau (`Aktif`) & paket muncul di Beranda Siswa | **LULUS** |
| **TC-07** | Kelola Tryout | Koreksi Durasi & Pratinjau Soal | Klik `"Ubah Durasi & Soal"` dan ikon mata (`"Pratinjau soal"`) | Form edit durasi terbuka & daftar seluruh soal beserta kunci tampil di *accordion* | Durasi berhasil diperbarui & pratinjau soal tampil lengkap | **LULUS** |
| **TC-08** | Bank Soal | Pengisian Bank Soal 1-100 & Tab Rentang | Pilih rentang `1-25`, `26-50`, `51-75`, `76-100`, atau `Semua (1-100)`, isi soal & opsi A-D | Bank soal menampung 100 butir per subtes; autosave menyimpan ke DB & indikator grid menyala hijau (`100/100`) | Kapasitas 100 soal aktif (`BIN` & `MTK` terisi `100/100`); navigasi rentang & pratinjau gambar berjalan lancar | **LULUS** |
| **TC-09** | Bank Soal | Unggah Gambar Stimulus & Opsi | Pilih file gambar PNG/JPG pada `"Pilih Gambar Stimulus"` atau opsi A-D | Gambar dikompresi otomatis, terunggah ke bucket `question-images`, & tampil pratinjaunya | Gambar berhasil dikompresi, diunggah, & tampil pada editor | **LULUS** |
| **TC-10** | Kelola Siswa | Pendaftaran Akun Siswa Baru | Input Nama Lengkap & Kata Sandi (min. 6 karakter) lalu klik `"Daftar"` | Akun siswa terbuat melalui *secondary client* tanpa memutus sesi login guru | Akun siswa aktif & langsung masuk ke tabel siswa | **LULUS** |
| **TC-11** | Kelola Siswa | Intip & Reset Kata Sandi Siswa | Klik ikon Mata untuk lihat sandi dan ikon Kunci untuk ubah sandi | Sandi asli siswa terlihat & pembaruan sandi via RPC `update_student_password` berhasil | Sandi tampil akurat & berhasil diperbarui di Supabase Auth + profil | **LULUS** |
| **TC-12** | Kelola Siswa | Ekspor Daftar Akun Siswa (Excel/PDF) | Klik tombol `"Excel"` dan `"PDF"` pada tabel Daftar Siswa Terdaftar | Mengunduh file `.xlsx` dan `.pdf` berkop resmi berisi daftar nama & kata sandi siswa | File Excel dan PDF daftar akun siswa terunduh rapi | **LULUS** |
| **TC-13** | Ruang Ujian | Tampilan Tryout Aktif & Petunjuk Kelas 6 | Siswa membuka Beranda (`/`) lalu klik `"Mulai Tryout"` | Masuk ke `/tryout/:sessionId` dengan petunjuk pengerjaan ramah siswa SD kelas 6 | Kartu tryout & halaman petunjuk pengerjaan tampil jelas | **LULUS** |
| **TC-14** | Ruang Ujian | Layout Split-Screen & Pengacakan Soal | Klik `"Mulai Sekarang"` pada subtes | Soal & opsi A-D diacak deterministik (`seedRandom`); stimulus di kiri & soal di kanan | Urutan soal konsisten saat di-refresh; layout 2 kolom proporsional | **LULUS** |
| **TC-15** | Ruang Ujian | Menjawab Soal & Tandai Ragu-ragu | Klik opsi jawaban A/B/C/D dan centang `"Ragu-ragu"` | Jawaban tersimpan ke server; nomor soal pada peta soal berubah warna (hijau/kuning) | Transisi soal instan & status terjawab/ragu-ragu akurat | **LULUS** |
| **TC-16** | Ruang Ujian | Sistem Anti-Cheat (Batas 8 Detik) | Siswa berpindah tab / aplikasi selama > 8 detik saat ujian berlangsung | Sistem mencatat pelanggaran (`violation_count + 1`); > 3x otomatis *auto-submit* ujian | Peringatan tampil tepat setelah 8 detik; > 3x langsung *auto-submit* | **LULUS** |
| **TC-17** | Ruang Ujian | Modal Konfirmasi & Submit Ujian | Klik tombol merah `"Selesaikan Ujian"` -> `"Ya, Selesaikan"` | Menampilkan jumlah soal terjawab/ragu/kosong, lalu langsung pindah ke `/results/:attemptId` | Lembar jawaban dinilai & langsung beralih ke halaman hasil tanpa F5 | **LULUS** |
| **TC-18** | Hasil Ujian | Penilaian Otomatis & Pembahasan Soal | Membuka halaman hasil ujian (`/results/:attemptId`) & tab `"Pembahasan Soal"` | Menampilkan skor akurat, rincian benar/salah, & lencana `"JAWABAN BENAR"` berwarna hijau | Skor akhir, predikat, dan pembahasan tiap butir soal tampil akurat | **LULUS** |
| **TC-19** | Hasil Ujian | Mulai Ulang Ujian (Reset Attempt) | Klik `"Mulai Ulang Ujian"` -> Konfirmasi `"Ya, Mulai Ulang"` | Menghapus jawaban lama, mereset status subtes, & mengarahkan kembali ke halaman info tryout | Attempt berhasil di-reset & siswa dapat mengerjakan ulang dengan acakan baru | **LULUS** |
| **TC-20** | Laporan Nilai | Ekspor Rekap Nilai ke Excel (`.xlsx`) | Klik tombol hijau `"Excel"` pada tab Hasil & Peringkat | File `.xlsx` terunduh lengkap dengan kop sekolah, statistik nilai, peringkat, & predikat | File Excel terunduh rapi dengan *merged cells* & lebar kolom otomatis | **LULUS** |
| **TC-21** | Laporan Nilai | Cetak Laporan PDF Resmi Berkop Dinas | Klik tombol merah `"PDF"` pada tab Hasil & Peringkat | File PDF A4 memuat logo Banyumas, kop surat rata tengah, tabel nilai, & kolom tanda tangan | PDF resmi ter-generate instan sesuai standar administrasi sekolah | **LULUS** |
| **TC-22** | Tema & UI | Default Tema OS & Palet Dove Non-Neon | Buka aplikasi di mode terang & mode gelap lalu klik tombol `ThemeToggle` (`Terang` / `Gelap`) | Default mengikuti tema sistem OS; hanya 2 opsi (`Terang`/`Gelap`); warna *solid dove* tanpa efek neon | Transisi tema instan, kontras nyaman dibaca, bebas warna neon | **LULUS** |
| **TC-23** | Responsivitas | Tampilan Mobile Smartphone (`390x844`) | Akses Login, Beranda, Ruang Ujian, & Panel Guru dari layar HP | Tidak ada elemen terpotong; tabel mendukung *horizontal scroll*; tombol ramah sentuhan | Seluruh halaman responsif di layar smartphone maupun desktop | **LULUS** |
| **TC-24** | Ketahanan Sesi | Perpindahan Tab Browser & Inaktivitas | Beralih tab browser (`Alt+Tab`) & uji batas inaktivitas 2 jam | Saat kembali ke tab tidak terjadi *false logout*; inaktivitas > 2 jam otomatis logout aman | `TOKEN_REFRESHED` terisolasi dengan baik; *auto-logout* 2 jam aktif | **LULUS** |
| **TC-25** | Panduan Guru | Buku Petunjuk Guru Interaktif (Mode Terang) | Klik tombol `"Panduan Guru"` / `"Petunjuk"` di setiap modul admin | Menampilkan 18 gambar langkah bertema terang dengan anotasi kotak/lingkaran/panah yang akurat | Seluruh 18 gambar panduan tampil tajam, akurat, & mendukung fitur *zoom* | **LULUS** |
| **TC-26** | Keamanan Sesi | Proteksi Tryout Nonaktif Tanpa Refresh & Kartu Nonaktif | Guru menonaktifkan saklar tryout saat siswa belum me-refresh halaman lalu siswa klik `"Kerjakan"` / `"Mulai"` | Kartu tryout nonaktif tetap tampil di beranda siswa tanpa tombol `"Kerjakan"` (`"Ujian Ditutup"`), nilai/ranking tetap aman, dan akses mulai ujian langsung ditolak oleh server | Siswa ditolak masuk ke ruang ujian & diarahkan kembali ke beranda; kartu tampil berstatus `Nonaktif` tanpa tombol `Kerjakan` | **LULUS** |
| **TC-27** | Peringkat | Penomoran Ranking Kembar (*Dense Rank* `1, 1, 2`) | Dua atau lebih siswa memperoleh total skor akhir yang sama persis | Siswa dengan skor identik mendapat nomor peringkat yang sama (misal `1, 1`), dan skor di bawahnya berlanjut ke peringkat `2` tanpa melompati angka | Tabel Peringkat Keseluruhan, Hasil & Peringkat Guru, Excel, & PDF menampilkan *Dense Rank* (`1, 1, 2`) dengan akurat | **LULUS** |
| **TC-28** | Validasi Login | Input Kosong & Hanya Spasi (*Whitespace*) — Siswa & Guru | Klik `"Masuk Ke Tryout"` saat kolom nama/email atau kata sandi kosong atau hanya berisi spasi | Sistem menolak input, tetap berada di `/login`, dan menampilkan peringatan wajib isi | Input kosong & spasi ditolak instan pada tab Siswa dan Guru (`VAL-01`, `VAL-02`, `VAL-08`) | **LULUS** |
| **TC-29** | Validasi Login | Input Karakter Ilegal, SQL Injection, XSS, & Angka Saja (Tab Siswa) | Masukkan `' OR '1'='1`, `<script>alert(1)</script>`, atau `12345678` pada Nama Lengkap Siswa | Sistem menolak sebelum autentikasi dengan pesan `"Format nama lengkap siswa tidak valid"` | Seluruh input berbahaya/tidak valid ditolak di `/login` (`VAL-03`, `VAL-04`, `VAL-05`) | **LULUS** |
| **TC-30** | Validasi Login | Format Email Tidak Valid (Tab Guru) | Masukkan `"bukan-email-valid"` atau `"guru@"` pada kolom Email Guru | Sistem menolak dengan pesan `"Format email guru tidak valid"` dan tetap di `/login` | Format email invalid ditolak sebelum dikirim ke server (`VAL-09`, `VAL-10`) | **LULUS** |
| **TC-31** | Validasi Login | Akun Tidak Terdaftar & Kata Sandi Salah (Siswa & Guru) | Masukkan nama/email tidak terdaftar atau akun valid dengan kata sandi salah | Autentikasi Supabase menolak akses dan menampilkan pesan error tanpa membuka sesi | Seluruh kombinasi salah ditolak bersih & tetap di `/login` (`VAL-06`, `VAL-07`, `VAL-11`, `VAL-12`) | **LULUS** |
| **TC-32** | Validasi Login | Percobaan Login Lintas Peran (*Cross-Role*) | Masukkan email & kata sandi akun Siswa yang valid melalui tab **Guru** | Sistem mendeteksi ketidaksesuaian `role`, langsung `signOut()`, dan menolak masuk dengan pesan `"Akun ini bukan akun guru"` | Login lintas peran ditolak otomatis & sesi dibersihkan (`VAL-13`) | **LULUS** |
| **TC-33** | Bank Soal & Ujian | Pengambilan 30 Soal Acak dari 100 Bank Soal + Pembahasan | Siswa mengerjakan `Tryout TKA Matematika Paket A` (bank 100 soal), refresh halaman, submit, lalu klik `"Mulai Ulang Ujian"` | Ujian & Pembahasan hanya menampilkan 30 soal acak dari 1-100; refresh konsisten; Mulai Ulang mengundi 30 soal baru berbeda | Tampil tepat 30 soal (`SampleBankNums: 14, 24, 48, 33, 84, ...`), refresh konsisten, & restart menghasilkan himpunan baru (`Overlap: 8/30`) | **LULUS** |

---

## 8. Skema Data (Data Schema & Kamus Data)

Basis data menggunakan **PostgreSQL 15+ (Supabase)** dengan **Row Level Security (RLS)** aktif pada seluruh tabel ([database_schema.sql](file:///d:/1ZERO/tryout-sdn2karteng/database_schema.sql), [migration_v2.sql](file:///d:/1ZERO/tryout-sdn2karteng/migration_v2.sql)).

### 8.1. Tabel `public.profiles`
Menyimpan data profil pengguna (baik Guru maupun Siswa) yang terhubung dengan `auth.users`.

| Nama Kolom | Tipe Data | Constraint | Default | Deskripsi |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY` | `gen_random_uuid()` | ID unik pengguna (sinkron dengan `auth.users.id`) |
| `full_name` | `TEXT` | `NOT NULL` | - | Nama lengkap siswa atau guru |
| `email` | `TEXT` | `NOT NULL, UNIQUE` | - | Alamat email autentikasi |
| `role` | `TEXT` | `NOT NULL, CHECK ('student', 'teacher')` | - | Peran akses pengguna |
| `student_password` | `TEXT` | `NULLABLE` | `NULL` | Arsip kata sandi siswa untuk dilihat/diekspor oleh guru |
| `is_active` | `BOOLEAN` | `NOT NULL` | `TRUE` | Status aktif akun siswa |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Waktu pembuatan profil |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Waktu pembaruan terakhir |

### 8.2. Tabel `public.subjects`
Menyimpan master mata pelajaran yang diujikan dalam TKA.

| Nama Kolom | Tipe Data | Constraint | Default | Deskripsi |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY` | `gen_random_uuid()` | ID unik mata pelajaran |
| `name` | `TEXT` | `NOT NULL` | - | Nama mata pelajaran (`Bahasa Indonesia`, `Matematika`) |
| `code` | `TEXT` | `NOT NULL, UNIQUE, CHECK ('BIN', 'MTK')` | - | Kode singkat mata pelajaran |
| `display_order` | `INTEGER` | `NOT NULL` | `1` | Urutan tampil mata pelajaran |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Waktu pembuatan data |

### 8.3. Tabel `public.tryouts`
Menyimpan daftar paket ujian tryout.

| Nama Kolom | Tipe Data | Constraint | Default | Deskripsi |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY` | `gen_random_uuid()` | ID unik paket tryout |
| `title` | `TEXT` | `NOT NULL` | - | Judul paket tryout (contoh: `Tryout TKA Akbar 2026`) |
| `created_by` | `UUID` | `FOREIGN KEY -> profiles(id) ON DELETE SET NULL` | `NULL` | ID guru pembuat paket tryout |
| `is_active` | `BOOLEAN` | `NOT NULL` | `FALSE` | Saklar akses pengerjaan (`true` = tombol `Kerjakan` aktif; `false` = tetap tampil berstatus `Nonaktif` tanpa tombol `Kerjakan`) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Waktu pembuatan paket |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Waktu pembaruan paket |

### 8.4. Tabel `public.tryout_subtests`
Menyimpan konfigurasi subtes (mata pelajaran, jumlah soal, dan durasi) untuk setiap paket tryout.

| Nama Kolom | Tipe Data | Constraint | Default | Deskripsi |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY` | `gen_random_uuid()` | ID unik subtes |
| `tryout_id` | `UUID` | `FOREIGN KEY -> tryouts(id) ON DELETE CASCADE` | - | Referensi paket tryout induk |
| `subject_id` | `UUID` | `FOREIGN KEY -> subjects(id) ON DELETE CASCADE` | - | Referensi mata pelajaran (`BIN` / `MTK`) |
| `duration_minutes` | `INTEGER` | `NOT NULL, CHECK (> 0)` | - | Durasi waktu ujian dalam menit (default: `75`) |
| `total_questions` | `INTEGER` | `NOT NULL, CHECK (>= 0)` | - | Target jumlah butir soal (default: `30`) |
| `display_order` | `INTEGER` | `NOT NULL` | `1` | Urutan pengerjaan subtes |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Waktu pembuatan subtes |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Waktu pembaruan subtes |

### 8.5. Tabel `public.questions`
Menyimpan butir soal, wacana stimulus, gambar stimulus, dan kunci jawaban.

| Nama Kolom | Tipe Data | Constraint | Default | Deskripsi |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY` | `gen_random_uuid()` | ID unik butir soal |
| `subtest_id` | `UUID` | `FOREIGN KEY -> tryout_subtests(id) ON DELETE CASCADE` | - | Referensi subtes pemilik soal |
| `question_number` | `INTEGER` | `NOT NULL, UNIQUE(subtest_id, question_number)` | - | Nomor urut soal (`1` s.d. `30`) |
| `question_text` | `TEXT` | `NOT NULL` | - | Wacana stimulus dan teks pertanyaan soal |
| `question_image_url` | `TEXT` | `NULLABLE` | `NULL` | URL gambar stimulus soal (opsional) |
| `correct_answer` | `TEXT` | `NOT NULL, CHECK ('A', 'B', 'C', 'D')` | - | Label kunci jawaban yang benar |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Waktu pembuatan soal |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Waktu pembaruan soal |

### 8.6. Tabel `public.answer_options`
Menyimpan pilihan jawaban ganda (`A`, `B`, `C`, `D`) untuk setiap butir soal.

| Nama Kolom | Tipe Data | Constraint | Default | Deskripsi |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY` | `gen_random_uuid()` | ID unik opsi jawaban |
| `question_id` | `UUID` | `FOREIGN KEY -> questions(id) ON DELETE CASCADE` | - | Referensi butir soal |
| `option_label` | `TEXT` | `NOT NULL, CHECK ('A', 'B', 'C', 'D')` | - | Huruf opsi jawaban (`UNIQUE(question_id, option_label)`) |
| `option_text` | `TEXT` | `NOT NULL` | - | Teks pilihan jawaban |
| `option_image_url` | `TEXT` | `NULLABLE` | `NULL` | URL gambar pada opsi jawaban (opsional) |

### 8.7. Tabel `public.tryout_sessions`
Menyimpan sesi ruang ujian yang aktif ketika paket tryout diaktifkan oleh guru.

| Nama Kolom | Tipe Data | Constraint | Default | Deskripsi |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY` | `gen_random_uuid()` | ID unik sesi ujian |
| `tryout_id` | `UUID` | `FOREIGN KEY -> tryouts(id) ON DELETE CASCADE` | - | Referensi paket tryout |
| `room_code` | `TEXT` | `NOT NULL, UNIQUE` | - | Kode unik ruang sesi ujian (6 karakter alfanumerik) |
| `share_link` | `TEXT` | `NULLABLE` | `NULL` | Tautan langsung menuju ruang ujian |
| `status` | `TEXT` | `CHECK ('draft', 'active', 'completed')` | `'draft'` | Status sesi ruang ujian |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Waktu pembuatan sesi |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Waktu pembaruan sesi |

### 8.8. Tabel `public.tryout_attempts`
Menyimpan riwayat keikutsertaan siswa pada suatu sesi tryout beserta nilai akhirnya.

| Nama Kolom | Tipe Data | Constraint | Default | Deskripsi |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY` | `gen_random_uuid()` | ID unik *attempt* tryout (juga menjadi *seed* pengacakan soal) |
| `session_id` | `UUID` | `FOREIGN KEY -> tryout_sessions(id) ON DELETE CASCADE` | - | Referensi sesi tryout |
| `student_id` | `UUID` | `FOREIGN KEY -> profiles(id) ON DELETE CASCADE` | - | Referensi akun siswa (`UNIQUE(session_id, student_id)`) |
| `status` | `TEXT` | `CHECK ('in_progress', 'completed')` | `'in_progress'` | Status penyelesaian paket tryout |
| `total_score` | `NUMERIC(5,2)` | `NULLABLE` | `NULL` | Nilai akhir rata-rata seluruh subtes (`0.00` - `100.00`) |
| `started_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Waktu mulai mengerjakan tryout |
| `finished_at` | `TIMESTAMPTZ` | `NULLABLE` | `NULL` | Waktu selesai mengerjakan seluruh subtes |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Waktu pencatatan *attempt* |

### 8.9. Tabel `public.subtest_attempts`
Menyimpan rincian pengerjaan per subtes oleh siswa, termasuk jumlah jawaban benar/salah dan catatan pelanggaran *anti-cheat*.

| Nama Kolom | Tipe Data | Constraint | Default | Deskripsi |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY` | `gen_random_uuid()` | ID unik *attempt* subtes |
| `attempt_id` | `UUID` | `FOREIGN KEY -> tryout_attempts(id) ON DELETE CASCADE` | - | Referensi *attempt* tryout induk |
| `subtest_id` | `UUID` | `FOREIGN KEY -> tryout_subtests(id) ON DELETE CASCADE` | - | Referensi subtes (`UNIQUE(attempt_id, subtest_id)`) |
| `status` | `TEXT` | `CHECK ('not_started', 'in_progress', 'completed', 'timed_out')` | `'not_started'` | Status pengerjaan subtes |
| `score` | `NUMERIC(5,2)` | `NULLABLE` | `NULL` | Nilai subtes (`0.00` - `100.00`) |
| `correct_count` | `INTEGER` | `NOT NULL` | `0` | Jumlah soal dijawab benar |
| `wrong_count` | `INTEGER` | `NOT NULL` | `0` | Jumlah soal dijawab salah |
| `unanswered_count` | `INTEGER` | `NOT NULL` | `0` | Jumlah soal tidak dijawab / kosong |
| `violation_count` | `INTEGER` | `NOT NULL` | `0` | Jumlah pelanggaran keluar layar/tab > 8 detik |
| `is_penalized` | `BOOLEAN` | `NOT NULL` | `FALSE` | Bernilai `true` jika terkena *auto-submit* akibat pelanggaran > 3x |
| `started_at` | `TIMESTAMPTZ` | `NULLABLE` | `NULL` | Waktu mulai subtes |
| `finished_at` | `TIMESTAMPTZ` | `NULLABLE` | `NULL` | Waktu selesai subtes |

### 8.10. Tabel `public.student_answers`
Menyimpan lembar jawaban siswa per butir soal secara *real-time*.

| Nama Kolom | Tipe Data | Constraint | Default | Deskripsi |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY` | `gen_random_uuid()` | ID unik jawaban siswa |
| `subtest_attempt_id` | `UUID` | `FOREIGN KEY -> subtest_attempts(id) ON DELETE CASCADE` | - | Referensi *attempt* subtes |
| `question_id` | `UUID` | `FOREIGN KEY -> questions(id) ON DELETE CASCADE` | - | Referensi butir soal (`UNIQUE(subtest_attempt_id, question_id)`) |
| `selected_answer` | `TEXT` | `CHECK ('A', 'B', 'C', 'D' OR NULL)` | `NULL` | Pilihan jawaban siswa |
| `is_doubted` | `BOOLEAN` | `NOT NULL` | `FALSE` | Penanda status `"Ragu-ragu"` |
| `is_correct` | `BOOLEAN` | `NULLABLE` | `NULL` | Hasil evaluasi jawaban terhadap kunci jawaban |
| `answered_at` | `TIMESTAMPTZ` | `NULLABLE` | `NULL` | Waktu pertama kali soal dijawab |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Waktu perubahan jawaban terakhir |

### 8.11. Tabel `public.global_rankings`
Menyimpan peringkat keseluruhan siswa lintas paket tryout.

| Nama Kolom | Tipe Data | Constraint | Default | Deskripsi |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY` | `gen_random_uuid()` | ID unik entri peringkat global |
| `student_id` | `UUID` | `FOREIGN KEY -> profiles(id) ON DELETE CASCADE, UNIQUE` | - | Referensi akun siswa |
| `total_score` | `NUMERIC(8,2)` | `NOT NULL` | `0.00` | Skor tertinggi / akumulatif siswa |
| `total_tryouts_joined` | `INTEGER` | `NOT NULL` | `0` | Total paket tryout yang telah diselesaikan |
| `rank_position` | `INTEGER` | `NULLABLE` | `NULL` | Posisi peringkat siswa (*Dense Rank*: skor sama mendapat nomor peringkat sama, misal `1, 1, 2`) |
| `last_calculated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Waktu kalkulasi peringkat terakhir |

### 8.12. Fungsi RPC, Trigger, & Storage Bucket
- **`public.handle_new_user()` (Trigger `on_auth_user_created`)**: Sinkronisasi otomatis pembuatan user di `auth.users` ke `public.profiles` (default `role = 'teacher'` jika dibuat dari dashboard Supabase, atau `role = 'student'` jika dibuat melalui Panel Guru).
- **`public.resolve_student_login(p_full_name TEXT)` (RPC `SECURITY DEFINER`)**: Mencari email autentikasi siswa berdasarkan nama lengkap secara *case-insensitive* dan mengabaikan spasi ganda.
- **`public.update_student_password(p_student_id UUID, p_new_password TEXT)` (RPC `SECURITY DEFINER`)**: Mengubah kata sandi akun siswa di `auth.users` (terenkripsi `bcrypt`) sekaligus menyinkronkan kolom `student_password` pada `public.profiles`.
- **`public.update_student_global_ranking(p_student_id UUID)` (Trigger `trigger_tryout_attempt_ranking`)**: Menghitung akumulasi skor tertinggi tiap paket tryout per siswa dan memperbarui `rank_position` menggunakan `DENSE_RANK() OVER (ORDER BY total_score DESC)`.
- **`storage.buckets ('question-images')`**: Bucket penyimpanan publik untuk gambar stimulus soal dan gambar opsi jawaban.
