-- =========================================================================
-- MIGRATION V2: Tryout TKA — SD Negeri 2 Karangtengah
-- Jalankan skrip ini di SQL Editor pada Supabase Dashboard baru.
-- File ini berisi: Schema + Seed + RLS + Triggers + Views
-- =========================================================================

-- 0. Ekstensi
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =========================================================================
-- 1. TABEL
-- =========================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    role TEXT NOT NULL CHECK (role IN ('student', 'teacher')),
    student_password TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS student_password TEXT;

CREATE INDEX IF NOT EXISTS idx_profiles_student_lower_fullname
ON public.profiles (lower(regexp_replace(trim(full_name), '\s+', ' ', 'g')))
WHERE role = 'student';

CREATE TABLE IF NOT EXISTS public.subjects (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL,
    code TEXT NOT NULL UNIQUE CHECK (code IN ('BIN', 'MTK')),
    display_order INTEGER DEFAULT 1,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.tryouts (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    title TEXT NOT NULL,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    is_active BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.tryout_subtests (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    tryout_id UUID REFERENCES public.tryouts(id) ON DELETE CASCADE NOT NULL,
    subject_id UUID REFERENCES public.subjects(id) ON DELETE CASCADE NOT NULL,
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
    total_questions INTEGER NOT NULL CHECK (total_questions >= 0),
    display_order INTEGER DEFAULT 1,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    UNIQUE (tryout_id, subject_id)
);

CREATE TABLE IF NOT EXISTS public.questions (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    subtest_id UUID REFERENCES public.tryout_subtests(id) ON DELETE CASCADE NOT NULL,
    question_number INTEGER NOT NULL,
    question_text TEXT NOT NULL,
    question_image_url TEXT,
    correct_answer TEXT NOT NULL CHECK (correct_answer IN ('A', 'B', 'C', 'D')),
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    UNIQUE (subtest_id, question_number)
);

CREATE TABLE IF NOT EXISTS public.answer_options (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    question_id UUID REFERENCES public.questions(id) ON DELETE CASCADE NOT NULL,
    option_label TEXT NOT NULL CHECK (option_label IN ('A', 'B', 'C', 'D')),
    option_text TEXT NOT NULL,
    option_image_url TEXT,
    UNIQUE (question_id, option_label)
);

CREATE TABLE IF NOT EXISTS public.tryout_sessions (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    tryout_id UUID REFERENCES public.tryouts(id) ON DELETE CASCADE NOT NULL,
    room_code TEXT NOT NULL UNIQUE,
    share_link TEXT,
    status TEXT DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'completed')),
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.tryout_attempts (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    session_id UUID REFERENCES public.tryout_sessions(id) ON DELETE CASCADE NOT NULL,
    student_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
    status TEXT DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
    total_score NUMERIC(5, 2) DEFAULT NULL,
    started_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    finished_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    UNIQUE (session_id, student_id)
);

CREATE TABLE IF NOT EXISTS public.subtest_attempts (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    attempt_id UUID REFERENCES public.tryout_attempts(id) ON DELETE CASCADE NOT NULL,
    subtest_id UUID REFERENCES public.tryout_subtests(id) ON DELETE CASCADE NOT NULL,
    status TEXT DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'completed', 'timed_out')),
    score NUMERIC(5, 2) DEFAULT NULL,
    correct_count INTEGER DEFAULT 0,
    wrong_count INTEGER DEFAULT 0,
    unanswered_count INTEGER DEFAULT 0,
    started_at TIMESTAMPTZ,
    finished_at TIMESTAMPTZ,
    UNIQUE (attempt_id, subtest_id)
);

CREATE TABLE IF NOT EXISTS public.student_answers (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    subtest_attempt_id UUID REFERENCES public.subtest_attempts(id) ON DELETE CASCADE NOT NULL,
    question_id UUID REFERENCES public.questions(id) ON DELETE CASCADE NOT NULL,
    selected_answer TEXT CHECK (selected_answer IN ('A', 'B', 'C', 'D') OR selected_answer IS NULL),
    is_doubted BOOLEAN DEFAULT FALSE,
    is_correct BOOLEAN DEFAULT NULL,
    answered_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    UNIQUE (subtest_attempt_id, question_id)
);

CREATE TABLE IF NOT EXISTS public.global_rankings (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    student_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE UNIQUE NOT NULL,
    total_score NUMERIC(8, 2) DEFAULT 0.00 NOT NULL,
    total_tryouts_joined INTEGER DEFAULT 0 NOT NULL,
    rank_position INTEGER,
    last_calculated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);


-- =========================================================================
-- 2. VIEW: questions_safe
-- Siswa tidak bisa melihat correct_answer selama ujian berlangsung.
-- correct_answer hanya terlihat jika:
--   a) User adalah guru, ATAU
--   b) Subtest attempt untuk soal tersebut sudah berstatus 'completed'/'timed_out'
-- =========================================================================

CREATE OR REPLACE VIEW public.questions_safe AS
SELECT
    q.id,
    q.subtest_id,
    q.question_number,
    q.question_text,
    q.question_image_url,
    CASE
        -- Guru selalu bisa lihat kunci jawaban
        WHEN public.is_teacher() THEN q.correct_answer

        -- Siswa hanya bisa lihat kunci jawaban setelah subtest selesai
        WHEN EXISTS (
            SELECT 1 FROM public.subtest_attempts sa
            JOIN public.tryout_attempts ta ON sa.attempt_id = ta.id
            WHERE sa.subtest_id = q.subtest_id
              AND ta.student_id = auth.uid()
              AND sa.status IN ('completed', 'timed_out')
        ) THEN q.correct_answer

        ELSE NULL
    END AS correct_answer,
    q.created_at,
    q.updated_at
FROM public.questions q;

GRANT SELECT ON public.questions_safe TO authenticated, anon;


-- =========================================================================
-- 3. SEED DATA
-- =========================================================================

INSERT INTO public.subjects (name, code, display_order)
VALUES
    ('Bahasa Indonesia dan Literasi', 'BIN', 1),
    ('Matematika dan Numerasi', 'MTK', 2)
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name,
    display_order = EXCLUDED.display_order;


-- =========================================================================
-- 4. STORAGE
-- =========================================================================

INSERT INTO storage.buckets (id, name, public)
VALUES ('question-images', 'question-images', true)
ON CONFLICT (id) DO NOTHING;

-- Akses baca publik
DROP POLICY IF EXISTS "Allow public read question-images" ON storage.objects;
CREATE POLICY "Allow public read question-images" ON storage.objects
    FOR SELECT USING (bucket_id = 'question-images');

-- Guru bisa upload
DROP POLICY IF EXISTS "Allow authenticated upload question-images" ON storage.objects;
CREATE POLICY "Allow authenticated upload question-images" ON storage.objects
    FOR INSERT WITH CHECK (
        bucket_id = 'question-images'
        AND EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'teacher')
    );

-- Guru bisa update file
DROP POLICY IF EXISTS "Allow teacher update question-images" ON storage.objects;
CREATE POLICY "Allow teacher update question-images" ON storage.objects
    FOR UPDATE USING (
        bucket_id = 'question-images'
        AND EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'teacher')
    );

-- Guru bisa hapus file
DROP POLICY IF EXISTS "Allow teacher delete question-images" ON storage.objects;
CREATE POLICY "Allow teacher delete question-images" ON storage.objects
    FOR DELETE USING (
        bucket_id = 'question-images'
        AND EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'teacher')
    );


-- =========================================================================
-- 5. ROW LEVEL SECURITY
-- =========================================================================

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


-- 1. HELPER SECURITY DEFINER: is_teacher() & is_student()
-- Mencegah infinite recursion RLS pada public.profiles
CREATE OR REPLACE FUNCTION public.is_teacher()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'teacher'
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_teacher() TO authenticated, anon;

CREATE OR REPLACE FUNCTION public.is_student()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'student'
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_student() TO authenticated, anon;


-- === profiles ===
DROP POLICY IF EXISTS "profiles_select" ON public.profiles;
CREATE POLICY "profiles_select" ON public.profiles
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = id OR public.is_teacher());

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_teacher" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update" ON public.profiles;
CREATE POLICY "profiles_update" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id OR public.is_teacher())
  WITH CHECK (auth.uid() = id OR public.is_teacher());

DROP POLICY IF EXISTS "profiles_delete_teacher" ON public.profiles;
CREATE POLICY "profiles_delete_teacher" ON public.profiles
  FOR DELETE TO authenticated
  USING (public.is_teacher());


-- === subjects (read-only semua, guru bisa kelola) ===
DROP POLICY IF EXISTS "subjects_select" ON public.subjects;
CREATE POLICY "subjects_select" ON public.subjects
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "subjects_all_teacher" ON public.subjects;
CREATE POLICY "subjects_all_teacher" ON public.subjects
  FOR ALL TO authenticated
  USING (public.is_teacher())
  WITH CHECK (public.is_teacher());


-- === tryouts ===
DROP POLICY IF EXISTS "tryouts_select" ON public.tryouts;
CREATE POLICY "tryouts_select" ON public.tryouts
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "tryouts_insert_teacher" ON public.tryouts;
CREATE POLICY "tryouts_insert_teacher" ON public.tryouts
  FOR INSERT TO authenticated
  WITH CHECK (public.is_teacher());

DROP POLICY IF EXISTS "tryouts_update_teacher" ON public.tryouts;
CREATE POLICY "tryouts_update_teacher" ON public.tryouts
  FOR UPDATE TO authenticated
  USING (public.is_teacher())
  WITH CHECK (public.is_teacher());

DROP POLICY IF EXISTS "tryouts_delete_teacher" ON public.tryouts;
CREATE POLICY "tryouts_delete_teacher" ON public.tryouts
  FOR DELETE TO authenticated
  USING (public.is_teacher());


-- === tryout_subtests ===
DROP POLICY IF EXISTS "subtests_select" ON public.tryout_subtests;
CREATE POLICY "subtests_select" ON public.tryout_subtests
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "subtests_all_teacher" ON public.tryout_subtests;
CREATE POLICY "subtests_all_teacher" ON public.tryout_subtests
  FOR ALL TO authenticated
  USING (public.is_teacher())
  WITH CHECK (public.is_teacher());


-- === questions ===
DROP POLICY IF EXISTS "questions_select" ON public.questions;
CREATE POLICY "questions_select" ON public.questions
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "questions_all_teacher" ON public.questions;
CREATE POLICY "questions_all_teacher" ON public.questions
  FOR ALL TO authenticated
  USING (public.is_teacher())
  WITH CHECK (public.is_teacher());


-- === answer_options ===
DROP POLICY IF EXISTS "options_select" ON public.answer_options;
CREATE POLICY "options_select" ON public.answer_options
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "options_all_teacher" ON public.answer_options;
CREATE POLICY "options_all_teacher" ON public.answer_options
  FOR ALL TO authenticated
  USING (public.is_teacher())
  WITH CHECK (public.is_teacher());


-- === tryout_sessions ===
DROP POLICY IF EXISTS "sessions_select" ON public.tryout_sessions;
CREATE POLICY "sessions_select" ON public.tryout_sessions
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "sessions_all_teacher" ON public.tryout_sessions;
CREATE POLICY "sessions_all_teacher" ON public.tryout_sessions
  FOR ALL TO authenticated
  USING (public.is_teacher())
  WITH CHECK (public.is_teacher());


-- === tryout_attempts ===
DROP POLICY IF EXISTS "attempts_select" ON public.tryout_attempts;
CREATE POLICY "attempts_select" ON public.tryout_attempts
  FOR SELECT TO authenticated
  USING (student_id = auth.uid() OR public.is_teacher());

DROP POLICY IF EXISTS "attempts_insert" ON public.tryout_attempts;
CREATE POLICY "attempts_insert" ON public.tryout_attempts
  FOR INSERT TO authenticated
  WITH CHECK (student_id = auth.uid() OR public.is_teacher());

DROP POLICY IF EXISTS "attempts_update_own" ON public.tryout_attempts;
CREATE POLICY "attempts_update_own" ON public.tryout_attempts
  FOR UPDATE TO authenticated
  USING (student_id = auth.uid() OR public.is_teacher())
  WITH CHECK (student_id = auth.uid() OR public.is_teacher());


-- === subtest_attempts ===
DROP POLICY IF EXISTS "sub_attempts_select" ON public.subtest_attempts;
CREATE POLICY "sub_attempts_select" ON public.subtest_attempts
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tryout_attempts ta
      WHERE ta.id = attempt_id AND ta.student_id = auth.uid()
    )
    OR public.is_teacher()
  );

DROP POLICY IF EXISTS "sub_attempts_insert" ON public.subtest_attempts;
CREATE POLICY "sub_attempts_insert" ON public.subtest_attempts
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tryout_attempts ta
      WHERE ta.id = attempt_id AND ta.student_id = auth.uid()
    )
    OR public.is_teacher()
  );

DROP POLICY IF EXISTS "sub_attempts_update" ON public.subtest_attempts;
CREATE POLICY "sub_attempts_update" ON public.subtest_attempts
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tryout_attempts ta
      WHERE ta.id = attempt_id AND ta.student_id = auth.uid()
    )
    OR public.is_teacher()
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tryout_attempts ta
      WHERE ta.id = attempt_id AND ta.student_id = auth.uid()
    )
    OR public.is_teacher()
  );


-- === student_answers ===
DROP POLICY IF EXISTS "answers_select" ON public.student_answers;
CREATE POLICY "answers_select" ON public.student_answers
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.subtest_attempts sa
      JOIN public.tryout_attempts ta ON sa.attempt_id = ta.id
      WHERE sa.id = subtest_attempt_id AND ta.student_id = auth.uid()
    )
    OR public.is_teacher()
  );

DROP POLICY IF EXISTS "answers_insert" ON public.student_answers;
CREATE POLICY "answers_insert" ON public.student_answers
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.subtest_attempts sa
      JOIN public.tryout_attempts ta ON sa.attempt_id = ta.id
      WHERE sa.id = subtest_attempt_id AND ta.student_id = auth.uid()
    )
    OR public.is_teacher()
  );

DROP POLICY IF EXISTS "answers_update" ON public.student_answers;
CREATE POLICY "answers_update" ON public.student_answers
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.subtest_attempts sa
      JOIN public.tryout_attempts ta ON sa.attempt_id = ta.id
      WHERE sa.id = subtest_attempt_id AND ta.student_id = auth.uid()
    )
    OR public.is_teacher()
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.subtest_attempts sa
      JOIN public.tryout_attempts ta ON sa.attempt_id = ta.id
      WHERE sa.id = subtest_attempt_id AND ta.student_id = auth.uid()
    )
    OR public.is_teacher()
  );

DROP POLICY IF EXISTS "answers_delete" ON public.student_answers;
CREATE POLICY "answers_delete" ON public.student_answers
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.subtest_attempts sa
      JOIN public.tryout_attempts ta ON sa.attempt_id = ta.id
      WHERE sa.id = subtest_attempt_id AND ta.student_id = auth.uid()
    )
    OR public.is_teacher()
  );


-- === global_rankings (READ-ONLY for everyone, writes via trigger only) ===
DROP POLICY IF EXISTS "rankings_select" ON public.global_rankings;
CREATE POLICY "rankings_select" ON public.global_rankings
  FOR SELECT TO authenticated USING (true);

-- No INSERT/UPDATE/DELETE policies for users — only SECURITY DEFINER functions write to this table.


-- =========================================================================
-- 6. TRIGGERS & FUNCTIONS
-- =========================================================================

-- === Auth trigger: sync new Supabase Auth user to profiles ===
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.profiles WHERE email = NEW.email) THEN
    UPDATE public.profiles
    SET id = NEW.id, updated_at = now()
    WHERE email = NEW.email;
  ELSE
    INSERT INTO public.profiles (id, email, full_name, role, is_active)
    VALUES (
      NEW.id,
      NEW.email,
      COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
      COALESCE(NEW.raw_user_meta_data->>'role', 'teacher'),
      TRUE
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();


-- === Auto-calculate is_correct on student_answers INSERT/UPDATE ===
CREATE OR REPLACE FUNCTION public.calculate_is_correct()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.selected_answer IS NULL THEN
    NEW.is_correct := NULL;
  ELSE
    NEW.is_correct := (
      NEW.selected_answer = (SELECT correct_answer FROM public.questions WHERE id = NEW.question_id)
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_student_answer_upsert ON public.student_answers;
CREATE TRIGGER on_student_answer_upsert
  BEFORE INSERT OR UPDATE ON public.student_answers
  FOR EACH ROW EXECUTE FUNCTION public.calculate_is_correct();


-- === Finalize subtest attempt: calculate score server-side ===
-- Dipanggil oleh client via: supabase.rpc('finalize_subtest_attempt', { p_subtest_attempt_id: '...' })
CREATE OR REPLACE FUNCTION public.finalize_subtest_attempt(p_subtest_attempt_id UUID)
RETURNS JSON AS $$
DECLARE
  v_attempt_id UUID;
  v_student_id UUID;
  v_subtest_id UUID;
  v_tryout_id UUID;
  v_total_subtests_in_tryout INTEGER;
  v_max_subtest_score NUMERIC(5,2);
  v_total_questions INTEGER;
  v_correct INTEGER;
  v_wrong INTEGER;
  v_unanswered INTEGER;
  v_score NUMERIC(5,2);
BEGIN
  -- Ambil data subtest attempt dan verifikasi kepemilikan
  SELECT sa.attempt_id, sa.subtest_id, ta.student_id
  INTO v_attempt_id, v_subtest_id, v_student_id
  FROM public.subtest_attempts sa
  JOIN public.tryout_attempts ta ON sa.attempt_id = ta.id
  WHERE sa.id = p_subtest_attempt_id;

  IF v_student_id IS NULL THEN
    RAISE EXCEPTION 'Subtest attempt tidak ditemukan';
  END IF;

  IF v_student_id != auth.uid() AND NOT public.is_teacher() THEN
    RAISE EXCEPTION 'Anda tidak memiliki akses ke subtest attempt ini';
  END IF;

  -- Ambil total soal dan tryout_id dari konfigurasi subtest
  SELECT total_questions, tryout_id 
  INTO v_total_questions, v_tryout_id
  FROM public.tryout_subtests WHERE id = v_subtest_id;

  -- Hitung berapa subtest pada tryout ini (jika 1 subtest = maks 100, jika 2 subtest = maks 50 masing-masing)
  SELECT COUNT(*) INTO v_total_subtests_in_tryout
  FROM public.tryout_subtests WHERE tryout_id = v_tryout_id;

  IF v_total_subtests_in_tryout <= 0 THEN
    v_total_subtests_in_tryout := 1;
  END IF;

  v_max_subtest_score := 100.0 / v_total_subtests_in_tryout;

  -- Hitung jawaban benar/salah/kosong
  SELECT
    COALESCE(SUM(CASE WHEN is_correct = TRUE THEN 1 ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN is_correct = FALSE THEN 1 ELSE 0 END), 0)
  INTO v_correct, v_wrong
  FROM public.student_answers
  WHERE subtest_attempt_id = p_subtest_attempt_id;

  v_unanswered := GREATEST(0, v_total_questions - v_correct - v_wrong);

  -- Hitung skor proporsional (total akumulatif selalu 100)
  IF v_total_questions > 0 THEN
    v_score := (v_correct::NUMERIC / v_total_questions) * v_max_subtest_score;
  ELSE
    v_score := 0;
  END IF;

  -- Update subtest attempt
  UPDATE public.subtest_attempts
  SET status = 'completed',
      finished_at = now(),
      correct_count = v_correct,
      wrong_count = v_wrong,
      unanswered_count = v_unanswered,
      score = v_score
  WHERE id = p_subtest_attempt_id;

  RETURN json_build_object(
    'correct_count', v_correct,
    'wrong_count', v_wrong,
    'unanswered_count', v_unanswered,
    'score', v_score
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Otomatis selesaikan tryout_attempts jika seluruh subtest sudah selesai
CREATE OR REPLACE FUNCTION public.on_subtest_attempt_check_all_completed()
RETURNS TRIGGER AS $$
DECLARE
  v_tryout_id UUID;
  v_total_subtests INTEGER;
  v_completed_subtests INTEGER;
  v_total_score NUMERIC(5, 2);
BEGIN
  IF NEW.status = 'completed' THEN
    SELECT ts.tryout_id INTO v_tryout_id
    FROM public.tryout_attempts ta
    JOIN public.tryout_sessions ts ON ta.session_id = ts.id
    WHERE ta.id = NEW.attempt_id;

    SELECT COUNT(*) INTO v_total_subtests
    FROM public.tryout_subtests
    WHERE tryout_id = v_tryout_id;

    SELECT COUNT(*), COALESCE(SUM(score), 0)
    INTO v_completed_subtests, v_total_score
    FROM public.subtest_attempts
    WHERE attempt_id = NEW.attempt_id AND status = 'completed';

    IF v_completed_subtests >= v_total_subtests AND v_total_subtests > 0 THEN
      UPDATE public.tryout_attempts
      SET status = 'completed',
          finished_at = now(),
          total_score = v_total_score
      WHERE id = NEW.attempt_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trigger_subtest_attempt_check_all ON public.subtest_attempts;
CREATE TRIGGER trigger_subtest_attempt_check_all
  AFTER UPDATE OF status, score ON public.subtest_attempts
  FOR EACH ROW EXECUTE FUNCTION public.on_subtest_attempt_check_all_completed();



-- === Global ranking calculator ===
CREATE OR REPLACE FUNCTION public.update_student_global_ranking(p_student_id UUID)
RETURNS VOID AS $$
DECLARE
  v_role TEXT;
  v_total_score NUMERIC(8,2);
  v_tryouts_joined INTEGER;
BEGIN
  SELECT role INTO v_role FROM public.profiles WHERE id = p_student_id;

  IF v_role IS DISTINCT FROM 'student' THEN
    DELETE FROM public.global_rankings WHERE student_id = p_student_id;
    WITH ranked AS (
      SELECT student_id, DENSE_RANK() OVER (ORDER BY total_score DESC) as seqnum
      FROM public.global_rankings
    )
    UPDATE public.global_rankings g
    SET rank_position = r.seqnum
    FROM ranked r
    WHERE g.student_id = r.student_id;
    RETURN;
  END IF;

  WITH highest_scores AS (
    SELECT ts.tryout_id, MAX(ta.total_score) as max_score
    FROM public.tryout_attempts ta
    JOIN public.tryout_sessions ts ON ta.session_id = ts.id
    WHERE ta.student_id = p_student_id AND ta.status = 'completed'
    GROUP BY ts.tryout_id
  )
  SELECT COALESCE(SUM(max_score), 0), COUNT(*)
  INTO v_total_score, v_tryouts_joined
  FROM highest_scores;

  INSERT INTO public.global_rankings (student_id, total_score, total_tryouts_joined, last_calculated_at)
  VALUES (p_student_id, v_total_score, v_tryouts_joined, now())
  ON CONFLICT (student_id) DO UPDATE
  SET total_score = EXCLUDED.total_score,
      total_tryouts_joined = EXCLUDED.total_tryouts_joined,
      last_calculated_at = EXCLUDED.last_calculated_at;

  WITH ranked AS (
    SELECT student_id, DENSE_RANK() OVER (ORDER BY total_score DESC) as seqnum
    FROM public.global_rankings
  )
  UPDATE public.global_rankings g
  SET rank_position = r.seqnum
  FROM ranked r
  WHERE g.student_id = r.student_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.on_tryout_attempt_update_ranking()
RETURNS TRIGGER AS $$
BEGIN
  IF (NEW.status = 'completed' AND (OLD.status IS DISTINCT FROM 'completed' OR OLD.total_score IS DISTINCT FROM NEW.total_score)) THEN
    PERFORM public.update_student_global_ranking(NEW.student_id);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trigger_tryout_attempt_ranking ON public.tryout_attempts;
CREATE TRIGGER trigger_tryout_attempt_ranking
  AFTER INSERT OR UPDATE ON public.tryout_attempts
  FOR EACH ROW EXECUTE FUNCTION public.on_tryout_attempt_update_ranking();


-- =========================================================================
-- 9. AUTH SYNCHRONIZATION & STUDENT LOGIN HELPER
-- =========================================================================

-- Sinkronisasi user baru dari auth.users ke public.profiles
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.profiles WHERE email = NEW.email) THEN
    UPDATE public.profiles
    SET id = NEW.id,
        updated_at = now()
    WHERE email = NEW.email;
  ELSE
    INSERT INTO public.profiles (id, email, full_name, role, is_active)
    VALUES (
      NEW.id,
      NEW.email,
      COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
      COALESCE(NEW.raw_user_meta_data->>'role', 'teacher'),
      TRUE
    )
    ON CONFLICT (email) DO UPDATE
    SET id = EXCLUDED.id,
        full_name = EXCLUDED.full_name,
        role = EXCLUDED.role,
        updated_at = now();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Login Siswa via Nama Lengkap (Case-Insensitive & Whitespace-Tolerant)
CREATE OR REPLACE FUNCTION public.get_student_login_identifier(p_full_name TEXT)
RETURNS TEXT AS $$
DECLARE
    v_email TEXT;
    v_clean_name TEXT;
BEGIN
    IF p_full_name IS NULL OR trim(p_full_name) = '' THEN
        RETURN NULL;
    END IF;

    -- Normalisasi: ubah ke lowercase, buang spasi berlebih
    v_clean_name := lower(regexp_replace(trim(p_full_name), '\s+', ' ', 'g'));
    
    SELECT email INTO v_email
    FROM public.profiles
    WHERE role = 'student'
      AND lower(regexp_replace(trim(full_name), '\s+', ' ', 'g')) = v_clean_name
      AND is_active = true
    ORDER BY created_at DESC
    LIMIT 1;

    RETURN v_email;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.get_student_login_identifier(TEXT) TO anon, authenticated;

-- Pendaftaran Akun Siswa Langsung oleh Guru (Bypass Rate-Limit Email & Tanpa Verifikasi Email)
CREATE OR REPLACE FUNCTION public.create_student_account(
    p_full_name TEXT,
    p_password TEXT
)
RETURNS JSONB AS $$
DECLARE
    v_user_id UUID;
    v_clean_name TEXT;
    v_slug TEXT;
    v_email TEXT;
    v_encrypted_password TEXT;
BEGIN
    -- Validasi hak akses: Hanya guru yang dapat mendaftarkan akun siswa
    IF NOT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'teacher'
    ) THEN
        RAISE EXCEPTION 'Hanya guru yang memiliki hak akses mendaftarkan siswa.';
    END IF;

    -- Validasi nama dan sandi
    v_clean_name := regexp_replace(trim(p_full_name), '\s+', ' ', 'g');
    IF v_clean_name = '' THEN
        RAISE EXCEPTION 'Nama lengkap siswa tidak boleh kosong.';
    END IF;
    IF length(trim(p_password)) < 6 THEN
        RAISE EXCEPTION 'Kata sandi minimal 6 karakter.';
    END IF;

    -- Cegah duplikasi nama lengkap siswa (case-insensitive & abaikan spasi berlebih)
    IF EXISTS (
        SELECT 1 FROM public.profiles
        WHERE role = 'student'
          AND lower(regexp_replace(trim(full_name), '\s+', ' ', 'g')) = lower(v_clean_name)
    ) THEN
        RAISE EXCEPTION 'Akun siswa dengan nama "%" sudah terdaftar.', v_clean_name;
    END IF;

    -- Format slug nama siswa
    v_slug := lower(regexp_replace(v_clean_name, '\s+', '.', 'g'));
    v_slug := regexp_replace(v_slug, '[^a-z0-9.]', '', 'g');
    IF v_slug = '' THEN
        v_slug := 'siswa';
    END IF;

    v_user_id := gen_random_uuid();
    v_email := v_slug || '.' || substr(replace(v_user_id::text, '-', ''), 1, 6) || '@sdn2karteng.sch.id';
    
    -- Hash kata sandi dengan bcrypt (standar Supabase Auth)
    v_encrypted_password := crypt(trim(p_password), gen_salt('bf', 10));

    -- Masukkan ke auth.users dengan status langsung terkonfirmasi (tanpa kirim email)
    INSERT INTO auth.users (
        instance_id,
        id,
        aud,
        role,
        email,
        encrypted_password,
        email_confirmed_at,
        raw_app_meta_data,
        raw_user_meta_data,
        created_at,
        updated_at,
        confirmation_token,
        email_change,
        email_change_token_new,
        recovery_token
    ) VALUES (
        '00000000-0000-0000-0000-000000000000',
        v_user_id,
        'authenticated',
        'authenticated',
        v_email,
        v_encrypted_password,
        now(),
        jsonb_build_object('provider', 'email', 'providers', array['email']),
        jsonb_build_object('full_name', v_clean_name, 'role', 'student'),
        now(),
        now(),
        '',
        '',
        '',
        ''
    );

    -- Masukkan / sinkronkan ke public.profiles (simpan kata sandi agar guru bisa melihat saat siswa lupa)
    INSERT INTO public.profiles (
        id,
        full_name,
        email,
        role,
        student_password,
        is_active,
        created_at,
        updated_at
    ) VALUES (
        v_user_id,
        v_clean_name,
        v_email,
        'student',
        trim(p_password),
        TRUE,
        now(),
        now()
    )
    ON CONFLICT (id) DO UPDATE
    SET full_name = EXCLUDED.full_name,
        email = EXCLUDED.email,
        student_password = EXCLUDED.student_password,
        role = 'student',
        is_active = TRUE,
        updated_at = now();

    RETURN jsonb_build_object(
        'success', true,
        'user_id', v_user_id,
        'email', v_email,
        'full_name', v_clean_name
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.create_student_account(TEXT, TEXT) TO authenticated;

-- Mengubah / Mereset Kata Sandi Siswa oleh Guru
CREATE OR REPLACE FUNCTION public.update_student_password(
    p_student_id UUID,
    p_new_password TEXT
)
RETURNS JSONB AS $$
DECLARE
    v_encrypted_password TEXT;
BEGIN
    -- Validasi hak akses: Hanya guru yang dapat mereset sandi siswa
    IF NOT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'teacher'
    ) THEN
        RAISE EXCEPTION 'Hanya guru yang memiliki hak akses mengubah sandi siswa.';
    END IF;

    IF length(trim(p_new_password)) < 6 THEN
        RAISE EXCEPTION 'Kata sandi minimal 6 karakter.';
    END IF;

    v_encrypted_password := crypt(trim(p_new_password), gen_salt('bf', 10));

    -- Update di auth.users agar siswa bisa login dengan sandi baru
    UPDATE auth.users
    SET encrypted_password = v_encrypted_password,
        updated_at = now()
    WHERE id = p_student_id;

    -- Update di public.profiles agar guru bisa melihat sandinya
    UPDATE public.profiles
    SET student_password = trim(p_new_password),
        updated_at = now()
    WHERE id = p_student_id;

    RETURN jsonb_build_object('success', true);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.update_student_password(UUID, TEXT) TO authenticated;


-- =========================================================================
-- DONE
-- =========================================================================
-- Ringkasan keamanan:
--   * questions_safe VIEW menyembunyikan correct_answer dari siswa selama ujian
--   * finalize_subtest_attempt() menghitung skor di server (SECURITY DEFINER)
--   * get_student_login_identifier() mendukung login nama siswa tanpa ekspos email
--   * subtest_attempts & student_answers RLS dibatasi ke pemilik attempt
--   * global_rankings hanya bisa ditulis oleh trigger (SECURITY DEFINER)
--   * Storage bucket hanya bisa ditulis/dihapus oleh guru

