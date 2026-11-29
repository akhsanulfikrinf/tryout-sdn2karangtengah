-- =========================================================================
-- SEED AKUN SISWA (25 SISWA) — Tryout TKA SD Negeri 2 Karangtengah
-- Format Password: <nama_depan_lowercase>_<no_urut>
-- Cara Pakai: Copy-paste seluruh isi file ini ke SQL Editor di Supabase
--             lalu klik "Run". Aman dijalankan berulang kali (Idempotent).
-- =========================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
DECLARE
    r RECORD;
    v_existing_id UUID;
    v_user_id UUID;
    v_clean_name TEXT;
    v_slug TEXT;
    v_email TEXT;
    v_encrypted_password TEXT;
BEGIN
    FOR r IN
        SELECT * FROM (VALUES
            (1,  'Alfian Dhiyaa Fahrizi',    'alfian_1'),
            (2,  'Alifah Resky Nurjannah',   'alifah_2'),
            (3,  'Arista Mar''atu Solichah', 'arista_3'),
            (4,  'Avena Putri Anindya',      'avena_4'),
            (5,  'Bhella Salsabila',         'bhella_5'),
            (6,  'Bima Adirajada Yudha',     'bima_6'),
            (7,  'Danis Dwi Endryan',        'danis_7'),
            (8,  'Faeyza Zakariyya Indi',    'faeyza_8'),
            (9,  'Ghafar Arief Yusuf',       'ghafar_9'),
            (10, 'Hafiza Dwi Aprilia',       'hafiza_10'),
            (11, 'Humaira Tara Aifa',        'humaira_11'),
            (12, 'Ibnu Raynand Muttaqin',    'ibnu_12'),
            (13, 'Kukuh Setia Aji',          'kukuh_13'),
            (14, 'Lidiya Oktaviani',         'lidiya_14'),
            (15, 'Muhammad Al Dhafi',        'muhammad_15'),
            (16, 'Qori Fatih Alfaritzi',     'qori_16'),
            (17, 'Queena Amarta Ruslani',    'queena_17'),
            (18, 'Rahma Nur Fitriani',       'rahma_18'),
            (19, 'Raka Abimanyu Ramdhani',   'raka_19'),
            (20, 'Rasyad Aqil Musyafa',      'rasyad_20'),
            (21, 'Rohim Sabil Musodik',      'rohim_21'),
            (22, 'Salman Alfahrizi Baihaqi', 'salman_22'),
            (23, 'Tiara Kartika Putri',      'tiara_23'),
            (24, 'Virza Azril Naryan',       'virza_24'),
            (25, 'Zakiyya Talita Sakhi',     'zakiyya_25')
        ) AS t(no_urut, full_name, password)
    LOOP
        v_clean_name := trim(r.full_name);
        v_encrypted_password := crypt(trim(r.password), gen_salt('bf', 10));

        -- Cek apakah siswa dengan nama yang sama sudah terdaftar
        SELECT id INTO v_existing_id
        FROM public.profiles
        WHERE role = 'student'
          AND lower(regexp_replace(trim(full_name), '\s+', ' ', 'g')) = lower(regexp_replace(v_clean_name, '\s+', ' ', 'g'))
        LIMIT 1;

        IF v_existing_id IS NOT NULL THEN
            -- Jika sudah ada, perbarui password di auth.users dan public.profiles
            UPDATE auth.users
            SET encrypted_password = v_encrypted_password,
                raw_user_meta_data = jsonb_build_object('full_name', v_clean_name, 'role', 'student'),
                updated_at = now()
            WHERE id = v_existing_id;

            UPDATE public.profiles
            SET full_name = v_clean_name,
                student_password = trim(r.password),
                role = 'student',
                is_active = TRUE,
                updated_at = now()
            WHERE id = v_existing_id;
        ELSE
            -- Jika belum ada, buat akun baru di auth.users dan public.profiles
            v_slug := lower(regexp_replace(v_clean_name, '\s+', '.', 'g'));
            v_slug := regexp_replace(v_slug, '[^a-z0-9.]', '', 'g');
            IF v_slug = '' THEN
                v_slug := 'siswa';
            END IF;

            v_user_id := gen_random_uuid();
            v_email := v_slug || '.' || substr(replace(v_user_id::text, '-', ''), 1, 6) || '@sdn2karteng.sch.id';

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
                trim(r.password),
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
        END IF;
    END LOOP;
END $$;

-- Tampilkan daftar akun siswa yang berhasil dibuat / diperbarui
SELECT
    ROW_NUMBER() OVER (ORDER BY full_name ASC) AS no,
    full_name AS nama_lengkap_siswa,
    student_password AS password_login,
    email AS email_internal,
    is_active AS status_aktif
FROM public.profiles
WHERE role = 'student'
ORDER BY full_name ASC;

