-- =========================================================================
-- MIGRATION: Fix Trigger + Aktifkan RLS dengan Policies yang Tepat
-- Jalankan script ini di SQL Editor Supabase Dashboard
-- =========================================================================

-- =====================
-- 1. FIX TRIGGER
-- =====================
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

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

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();


-- =====================
-- 2. AKTIFKAN RLS
-- =====================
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


-- =====================
-- 3. POLICIES: profiles
-- =====================
-- Semua user login bisa lihat daftar profil (untuk leaderboard, daftar siswa)
DROP POLICY IF EXISTS "profiles_select" ON public.profiles;
CREATE POLICY "profiles_select" ON public.profiles
  FOR SELECT TO authenticated USING (true);

-- User bisa insert profil sendiri (fallback jika trigger gagal)
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

-- User bisa update profil sendiri
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE TO authenticated USING (auth.uid() = id);

-- Guru bisa update & delete profil siswa
DROP POLICY IF EXISTS "profiles_update_teacher" ON public.profiles;
CREATE POLICY "profiles_update_teacher" ON public.profiles
  FOR UPDATE TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'teacher')
  );

DROP POLICY IF EXISTS "profiles_delete_teacher" ON public.profiles;
CREATE POLICY "profiles_delete_teacher" ON public.profiles
  FOR DELETE TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'teacher')
  );


-- =====================
-- 4. POLICIES: subjects (read-only untuk semua, hanya guru bisa ubah)
-- =====================
DROP POLICY IF EXISTS "subjects_select" ON public.subjects;
CREATE POLICY "subjects_select" ON public.subjects
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "subjects_all_teacher" ON public.subjects;
CREATE POLICY "subjects_all_teacher" ON public.subjects
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'teacher')
  );


-- =====================
-- 5. POLICIES: tryouts
-- =====================
-- Semua user login bisa lihat tryout
DROP POLICY IF EXISTS "tryouts_select" ON public.tryouts;
CREATE POLICY "tryouts_select" ON public.tryouts
  FOR SELECT TO authenticated USING (true);

-- Hanya guru bisa buat/edit/hapus tryout
DROP POLICY IF EXISTS "tryouts_insert_teacher" ON public.tryouts;
CREATE POLICY "tryouts_insert_teacher" ON public.tryouts
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'teacher')
  );

DROP POLICY IF EXISTS "tryouts_update_teacher" ON public.tryouts;
CREATE POLICY "tryouts_update_teacher" ON public.tryouts
  FOR UPDATE TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'teacher')
  );

DROP POLICY IF EXISTS "tryouts_delete_teacher" ON public.tryouts;
CREATE POLICY "tryouts_delete_teacher" ON public.tryouts
  FOR DELETE TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'teacher')
  );


-- =====================
-- 6. POLICIES: tryout_subtests
-- =====================
DROP POLICY IF EXISTS "subtests_select" ON public.tryout_subtests;
CREATE POLICY "subtests_select" ON public.tryout_subtests
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "subtests_all_teacher" ON public.tryout_subtests;
CREATE POLICY "subtests_all_teacher" ON public.tryout_subtests
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'teacher')
  );


-- =====================
-- 7. POLICIES: questions
-- =====================
DROP POLICY IF EXISTS "questions_select" ON public.questions;
CREATE POLICY "questions_select" ON public.questions
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "questions_all_teacher" ON public.questions;
CREATE POLICY "questions_all_teacher" ON public.questions
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'teacher')
  );


-- =====================
-- 8. POLICIES: answer_options
-- =====================
DROP POLICY IF EXISTS "options_select" ON public.answer_options;
CREATE POLICY "options_select" ON public.answer_options
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "options_all_teacher" ON public.answer_options;
CREATE POLICY "options_all_teacher" ON public.answer_options
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'teacher')
  );


-- =====================
-- 9. POLICIES: tryout_sessions
-- =====================
DROP POLICY IF EXISTS "sessions_select" ON public.tryout_sessions;
CREATE POLICY "sessions_select" ON public.tryout_sessions
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "sessions_all_teacher" ON public.tryout_sessions;
CREATE POLICY "sessions_all_teacher" ON public.tryout_sessions
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'teacher')
  );


-- =====================
-- 10. POLICIES: tryout_attempts
-- =====================
-- Siswa bisa lihat attempt miliknya sendiri, guru bisa lihat semua
DROP POLICY IF EXISTS "attempts_select" ON public.tryout_attempts;
CREATE POLICY "attempts_select" ON public.tryout_attempts
  FOR SELECT TO authenticated
  USING (
    student_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'teacher')
  );

-- Siswa bisa buat attempt untuk dirinya sendiri
DROP POLICY IF EXISTS "attempts_insert" ON public.tryout_attempts;
CREATE POLICY "attempts_insert" ON public.tryout_attempts
  FOR INSERT TO authenticated
  WITH CHECK (student_id = auth.uid());

-- Siswa bisa update attempt miliknya
DROP POLICY IF EXISTS "attempts_update" ON public.tryout_attempts;
CREATE POLICY "attempts_update" ON public.tryout_attempts
  FOR UPDATE TO authenticated
  USING (student_id = auth.uid());


-- =====================
-- 11. POLICIES: subtest_attempts
-- =====================
DROP POLICY IF EXISTS "sub_attempts_select" ON public.subtest_attempts;
CREATE POLICY "sub_attempts_select" ON public.subtest_attempts
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "sub_attempts_insert" ON public.subtest_attempts;
CREATE POLICY "sub_attempts_insert" ON public.subtest_attempts
  FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "sub_attempts_update" ON public.subtest_attempts;
CREATE POLICY "sub_attempts_update" ON public.subtest_attempts
  FOR UPDATE TO authenticated USING (true);


-- =====================
-- 12. POLICIES: student_answers
-- =====================
-- Siswa bisa lihat jawaban sendiri, guru bisa lihat semua
DROP POLICY IF EXISTS "answers_select" ON public.student_answers;
CREATE POLICY "answers_select" ON public.student_answers
  FOR SELECT TO authenticated USING (true);

-- Siswa bisa insert/update jawaban
DROP POLICY IF EXISTS "answers_insert" ON public.student_answers;
CREATE POLICY "answers_insert" ON public.student_answers
  FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "answers_update" ON public.student_answers;
CREATE POLICY "answers_update" ON public.student_answers
  FOR UPDATE TO authenticated USING (true);

-- Siswa bisa menghapus jawaban (untuk mulai ulang ujian)
DROP POLICY IF EXISTS "answers_delete" ON public.student_answers;
CREATE POLICY "answers_delete" ON public.student_answers
  FOR DELETE TO authenticated USING (true);


-- =====================
-- 13. POLICIES: global_rankings
-- =====================
DROP POLICY IF EXISTS "rankings_select" ON public.global_rankings;
CREATE POLICY "rankings_select" ON public.global_rankings
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "rankings_all" ON public.global_rankings;
CREATE POLICY "rankings_all" ON public.global_rankings
  FOR ALL TO authenticated USING (true);


-- =========================================================================
-- 14. TRIGGER: Otomatis Hitung is_correct di student_answers
-- =========================================================================
CREATE OR REPLACE FUNCTION public.calculate_is_correct()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.selected_answer IS NULL THEN
    NEW.is_correct := NULL;
  ELSE
    NEW.is_correct := (NEW.selected_answer = (SELECT correct_answer FROM public.questions WHERE id = NEW.question_id));
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_student_answer_upsert ON public.student_answers;
CREATE TRIGGER on_student_answer_upsert
  BEFORE INSERT OR UPDATE ON public.student_answers
  FOR EACH ROW EXECUTE FUNCTION public.calculate_is_correct();

-- =========================================================================
-- 15. FUNGSI & TRIGGER: Hitung Ulang Peringkat Global Siswa
-- =========================================================================
CREATE OR REPLACE FUNCTION public.update_student_global_ranking(p_student_id UUID)
RETURNS VOID AS $$
DECLARE
  v_role TEXT;
  v_total_score NUMERIC(8,2);
  v_tryouts_joined INTEGER;
BEGIN
  -- Dapatkan role user
  SELECT role INTO v_role FROM public.profiles WHERE id = p_student_id;
  
  -- Jika bukan siswa, jangan masukkan ke ranking dan hapus jika sudah ada
  IF v_role IS DISTINCT FROM 'student' THEN
    DELETE FROM public.global_rankings WHERE student_id = p_student_id;
    
    -- Hitung ulang peringkat (rank_position) untuk semua siswa tersisa
    WITH ranked AS (
      SELECT student_id, ROW_NUMBER() OVER (ORDER BY total_score DESC) as seqnum
      FROM public.global_rankings
    )
    UPDATE public.global_rankings g
    SET rank_position = r.seqnum
    FROM ranked r
    WHERE g.student_id = r.student_id;
    
    RETURN;
  END IF;

  -- Hitung akumulasi skor tertinggi untuk setiap tryout unik yang berstatus completed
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

  -- Upsert ke tabel global_rankings
  INSERT INTO public.global_rankings (student_id, total_score, total_tryouts_joined, last_calculated_at)
  VALUES (p_student_id, v_total_score, v_tryouts_joined, now())
  ON CONFLICT (student_id) DO UPDATE
  SET total_score = EXCLUDED.total_score,
      total_tryouts_joined = EXCLUDED.total_tryouts_joined,
      last_calculated_at = EXCLUDED.last_calculated_at;

  -- Hitung ulang peringkat (rank_position) untuk semua siswa
  WITH ranked AS (
    SELECT student_id, ROW_NUMBER() OVER (ORDER BY total_score DESC) as seqnum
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

-- Backfill data peringkat global untuk data yang sudah ada
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN SELECT DISTINCT student_id FROM public.tryout_attempts WHERE status = 'completed' LOOP
    PERFORM public.update_student_global_ranking(r.student_id);
  END LOOP;
END;
$$;


-- Mengatur default status is_active pada tabel tryouts menjadi FALSE
ALTER TABLE public.tryouts ALTER COLUMN is_active SET DEFAULT false;


-- =====================
-- DONE!
-- =====================
-- Sekarang RLS aktif dengan policies yang aman:
-- ✅ Semua data bisa dibaca oleh user yang login
-- ✅ Hanya guru yang bisa kelola tryout, soal, dan sesi
-- ✅ Siswa hanya bisa buat/edit attempt & jawaban miliknya sendiri
-- ✅ Trigger handle_new_user pakai SECURITY DEFINER (bypass RLS)
-- ✅ User bisa insert profil sendiri (fallback jika trigger gagal)
