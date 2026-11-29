-- =========================================================================
-- DATABASE SCHEMA: TRYOUT TKA - SD NEGERI 2 KARANGTENGAH
-- Jalankan skrip ini di SQL Editor dashboard Supabase Anda.
-- =========================================================================

-- 0. Aktifkan Ekstensi UUID
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. TABEL: profiles (Menyimpan profil siswa dan guru)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    role TEXT NOT NULL CHECK (role IN ('student', 'teacher')),
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. TABEL: subjects (Mata Pelajaran: BIN, MTK)
CREATE TABLE IF NOT EXISTS public.subjects (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL,
    code TEXT NOT NULL UNIQUE CHECK (code IN ('BIN', 'MTK')),
    display_order INTEGER DEFAULT 1,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. TABEL: tryouts (Daftar Ujian Tryout)
CREATE TABLE IF NOT EXISTS public.tryouts (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    title TEXT NOT NULL,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    is_active BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 4. TABEL: tryout_subtests (Subtes di dalam Tryout)
CREATE TABLE IF NOT EXISTS public.tryout_subtests (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    tryout_id UUID REFERENCES public.tryouts(id) ON DELETE CASCADE NOT NULL,
    subject_id UUID REFERENCES public.subjects(id) ON DELETE CASCADE NOT NULL,
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
    total_questions INTEGER NOT NULL CHECK (total_questions >= 0),
    display_order INTEGER DEFAULT 1,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    UNIQUE (tryout_id, subject_id)
);

-- 5. TABEL: questions (Bank Soal)
CREATE TABLE IF NOT EXISTS public.questions (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    subtest_id UUID REFERENCES public.tryout_subtests(id) ON DELETE CASCADE NOT NULL,
    question_number INTEGER NOT NULL,
    question_text TEXT NOT NULL,
    question_image_url TEXT,
    correct_answer TEXT NOT NULL CHECK (correct_answer IN ('A', 'B', 'C', 'D')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    UNIQUE (subtest_id, question_number)
);

-- 6. TABEL: answer_options (Pilihan Jawaban Soal)
CREATE TABLE IF NOT EXISTS public.answer_options (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    question_id UUID REFERENCES public.questions(id) ON DELETE CASCADE NOT NULL,
    option_label TEXT NOT NULL CHECK (option_label IN ('A', 'B', 'C', 'D')),
    option_text TEXT NOT NULL,
    option_image_url TEXT,
    UNIQUE (question_id, option_label)
);

-- 7. TABEL: tryout_sessions (Sesi Ruang Ujian Aktif)
CREATE TABLE IF NOT EXISTS public.tryout_sessions (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    tryout_id UUID REFERENCES public.tryouts(id) ON DELETE CASCADE NOT NULL,
    room_code TEXT NOT NULL UNIQUE,
    share_link TEXT,
    status TEXT DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'completed')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 8. TABEL: tryout_attempts (Upaya Pengerjaan Tryout Siswa)
CREATE TABLE IF NOT EXISTS public.tryout_attempts (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    session_id UUID REFERENCES public.tryout_sessions(id) ON DELETE CASCADE NOT NULL,
    student_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
    status TEXT DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
    total_score NUMERIC(5, 2) DEFAULT NULL,
    started_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    finished_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    UNIQUE (session_id, student_id)
);

-- 9. TABEL: subtest_attempts (Status Subtes Siswa)
CREATE TABLE IF NOT EXISTS public.subtest_attempts (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    attempt_id UUID REFERENCES public.tryout_attempts(id) ON DELETE CASCADE NOT NULL,
    subtest_id UUID REFERENCES public.tryout_subtests(id) ON DELETE CASCADE NOT NULL,
    status TEXT DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'completed', 'timed_out')),
    score NUMERIC(5, 2) DEFAULT NULL,
    correct_count INTEGER DEFAULT 0,
    wrong_count INTEGER DEFAULT 0,
    unanswered_count INTEGER DEFAULT 0,
    started_at TIMESTAMP WITH TIME ZONE,
    finished_at TIMESTAMP WITH TIME ZONE,
    UNIQUE (attempt_id, subtest_id)
);

-- 10. TABEL: student_answers (Jawaban Lembar Ujian Siswa)
CREATE TABLE IF NOT EXISTS public.student_answers (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    subtest_attempt_id UUID REFERENCES public.subtest_attempts(id) ON DELETE CASCADE NOT NULL,
    question_id UUID REFERENCES public.questions(id) ON DELETE CASCADE NOT NULL,
    selected_answer TEXT CHECK (selected_answer IN ('A', 'B', 'C', 'D') OR selected_answer IS NULL),
    is_doubted BOOLEAN DEFAULT FALSE,
    is_correct BOOLEAN DEFAULT NULL,
    answered_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    UNIQUE (subtest_attempt_id, question_id)
);

-- 11. TABEL: global_rankings (Peringkat Akumulatif)
CREATE TABLE IF NOT EXISTS public.global_rankings (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    student_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE UNIQUE NOT NULL,
    total_score NUMERIC(8, 2) DEFAULT 0.00 NOT NULL,
    total_tryouts_joined INTEGER DEFAULT 0 NOT NULL,
    rank_position INTEGER,
    last_calculated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- =========================================================================
-- TRIGGER: Sinkronisasi Otomatis Pengguna Baru Supabase Auth -> public.profiles
-- =========================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  -- 1. Jika email sudah ada di public.profiles (dibuat oleh guru), update ID-nya agar sinkron dengan auth.users
  IF EXISTS (SELECT 1 FROM public.profiles WHERE email = NEW.email) THEN
    UPDATE public.profiles
    SET id = NEW.id,
        updated_at = now()
    WHERE email = NEW.email;
  ELSE
    -- 2. Jika email belum ada di public.profiles, daftarkan baru dengan role 'teacher' secara otomatis
    INSERT INTO public.profiles (id, email, full_name, role, is_active)
    VALUES (
      NEW.id,
      NEW.email,
      COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
      COALESCE(NEW.raw_user_meta_data->>'role', 'teacher'), -- Gunakan role dari metadata, default guru
      TRUE
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Hapus trigger jika sudah ada sebelumnya
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

-- Buat trigger baru
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- =========================================================================
-- SEED DATA: Mata Pelajaran Awal (Subjects)
-- =========================================================================
INSERT INTO public.subjects (name, code, display_order)
VALUES 
    ('Bahasa Indonesia', 'BIN', 1),
    ('Matematika', 'MTK', 2)
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name,
    display_order = EXCLUDED.display_order;

-- =========================================================================
-- STORAGE: Buat Bucket untuk Gambar Soal (Jika belum ada)
-- =========================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('question-images', 'question-images', true)
ON CONFLICT (id) DO NOTHING;

-- Mengizinkan akses publik untuk membaca file dari bucket question-images
DROP POLICY IF EXISTS "Allow public read question-images" ON storage.objects;
CREATE POLICY "Allow public read question-images" ON storage.objects
    FOR SELECT USING (bucket_id = 'question-images');

-- Mengizinkan user terautentikasi (Guru) mengunggah file ke bucket question-images
DROP POLICY IF EXISTS "Allow authenticated upload question-images" ON storage.objects;
CREATE POLICY "Allow authenticated upload question-images" ON storage.objects
    FOR INSERT WITH CHECK (bucket_id = 'question-images');

-- =========================================================================
-- SECURITY / RLS (Row Level Security)
-- =========================================================================
-- RLS DIAKTIFKAN untuk keamanan. Policies ada di migration_fix_role.sql
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tryouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tryout_subtests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answer_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tryout_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tryout_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subtest_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.global_rankings ENABLE ROW LEVEL SECURITY;

-- Jalankan migration_fix_role.sql untuk membuat RLS policies yang lengkap.

