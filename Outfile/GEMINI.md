# Tryout TKA SD Negeri 2 Karangtengah — Workspace Context & Guidelines

> **Auto-generated context from Antigravity IDE conversations.**
> **Location:** `d:/1ZERO/tryout-sdn2karteng`  
> **Topic:** Aplikasi Ujian / Tryout Tes Kemampuan Akademik (TKA) SDN 2 Karangtengah

---

## 1. Project Overview & Architecture
An academic tryout examination platform modeled after the official PUSMENDIK / ANBK exam system, branded specifically as **"Tryout TKA"** for **SD Negeri 2 Karangtengah**.
- **Frontend Framework:** React 18, Vite, TypeScript (`.tsx`).
- **Styling:** Tailwind CSS with MagicUI / shadcn `GridPattern` background.
- **Routing:** TanStack Router (`src/routes/index.tsx`).
- **State Management:** Zustand stores (`authStore.ts`, `quizStore.ts`).
- **Backend / Database:** Supabase (PostgreSQL, Supabase Auth, Storage bucket `question-images`).
  - Distinct localStorage keys: `'tryout-supabase-auth'` for Supabase session and `'tryout-tka-auth'` for Zustand UI state (prevents storage collision corrupting auth).
  - Schema & Migration: `database_schema.sql` and `migration_fix_role.sql`.

---

## 2. Branding & Visual Theme
- **Soft Minimalism (Strictly Non-Neon):** Slate-50 clean background with subtle neutral grid overlay (`<GridPattern className="opacity-20 dark:opacity-10 stroke-slate-300/40 dark:stroke-slate-800" />`). No electric/cyan glowing wireframes in dark mode.
- **Academic Palette (Non-Neon in Light & Dark Mode):**
  - **Primary Blue:** Academic Deep Blue (`bg-blue-600 hover:bg-blue-700`, `text-blue-700 dark:text-blue-300`, header `bg-blue-700 dark:bg-slate-900 border-blue-800 dark:border-slate-800`).
  - **Doubt / Ragu-ragu:** Warm Honey Amber (`bg-amber-600 hover:bg-amber-700 text-white`, `border-amber-600`, `text-amber-700 dark:text-amber-400`).
  - **Success / Answered:** Natural Forest Emerald (`bg-emerald-600`, `text-emerald-700 dark:text-emerald-400`, `border-emerald-200 dark:border-emerald-800`).
  - **Destructive / Finish / Logout:** Classic Crimson Red (`bg-red-600 hover:bg-red-700 text-white`).
- **Branding Assets:** Official school logo at `/logo.png` used across all headers, cards, and site favicon (`index.html`).
- **No Emojis/Emotes:** User requested removing unicode emojis from UI text and feedback strings.

---

## 3. Role & Authentication Architecture
- **Automatic Role Assignment:**
  - Users created directly in **Supabase Auth Dashboard** default to `role = 'teacher'` (Guru).
  - Student accounts created by teachers in the Admin Panel have `role = 'student'` passed via user metadata.
  - The database trigger `handle_new_user` handles profile creation/linking in `public.profiles`.
- **Navigation & Route Guards:**
  - Teachers automatically redirect directly to `/admin` upon login.
  - Route guard `requireStudent` prevents teachers from entering the student exam room (`/tryout/...`).
  - Teachers are excluded from global and tryout leaderboard rankings even if they attempt tests.
- **Inactivity Auto-Logout:**
  - `src/hooks/useInactivityLogout.ts` tracks user activity across tabs using `localStorage` (`last_user_activity`).
  - Automatically logs out after **2 hours** of inactivity with a descriptive notice.

---

## 4. Exam & Quiz Engine (`TryoutPage.tsx`)
- **TKA Split Layout:** Two-column layout (stimulus text/image on left, question and choices on right).
- **Deterministic Shuffling:**
  - Questions and options are deterministically shuffled using `seedRandom` and `shuffleArray` based on the attempt ID seed.
  - Refreshing the page keeps the exact same question order.
  - Clicking "Mulai Ulang Ujian" resets the quiz state (`resetQuiz()`) and creates a new attempt with a new shuffle.
- **Options & Controls:**
  - Visual labels remain sequential **A, B, C, D** top-to-bottom.
  - Options and questions can be: **text only**, **image only**, or **both**.
  - Blue navigation buttons ("Soal sebelumnya", "Soal berikutnya").
  - Red "Selesaikan Ujian" button positioned beside "Ragu-ragu" checklist, equipped with a confirmation modal detailing answered, doubted, and empty question counts.
  - Question map modal uses color codes (green pin = answered, black background).

---

## 5. Admin Panel (`AdminPage.tsx`)
- **Kelola Tryout (CRUD):**
  - Toggle On/Off switch acts as a gatekeeper: Inactive by default (`is_active: false`). When turned ON, the tryout appears on the student homepage.
  - Inline editing of subtest question counts and timer duration (Bahasa Indonesia & Matematika).
  - Question preview accordion displaying stimuli, questions, and choice images.
- **Bank Soal (6x5 Grid):**
  - Replaced dropdown with an interactive grid of question numbers (1 to 30) with status colors (green = filled, gray = empty, blue = active).
  - Automatic Save & Load / View & Edit mode based on question number.
- **Kelola Siswa:** Student registration using secondary Supabase client without invalidating the teacher's active session.
- **Peringkat Keseluruhan (Global Leaderboard):** Dynamic leaderboard based on highest score per student.

---

## 6. Common Commands & Runbooks
```bash
# Start development server
npm run dev

# Check TypeScript types
npx tsc --noEmit

# Build production bundle
npm run build
```

---

## 7. Responsiveness & Component Stability Guidelines
- **TanStack Router Component Stability:**
  - **NEVER** use anonymous inline lambdas for route components (e.g., `component: () => <Page />`). Passing inline functions causes TanStack Router and React to recreate the component on every state change, unmounting the tree and causing UI actions (tabs, modals, submissions) to drop events or freeze until page refresh.
  - Always pass stable component references directly: `component: HomePage`, `component: TryoutPage`, `component: AdminPage`, etc.
- **Direct Submission Flow:**
  - When submitting a subtest in `TryoutPage.tsx`, the client directly verifies if all subtests in the tryout session are completed. If finished, it immediately transitions directly to `/results/:attemptId` without pausing or stranding on intermediate info pages.
- **Fresh State Fetching:**
  - `HomePage.tsx` attaches a window `focus` listener to re-query active sessions and leaderboard scores without requiring manual F5 reloads.

---

## 8. Deployment (Firebase Hosting & Analytics)
- **Project ID:** `tryoutsdn02karteng`
- **Live URLs:**
  - `https://tryoutsdn02karteng.web.app`
  - `https://tryoutsdn02karteng.firebaseapp.com`
- **Firebase Config & Analytics:** `src/lib/firebase.ts` initialized in `src/main.tsx`.
- **Hosting Config:**
  - `firebase.json` configured with SPA rewrites pointing all routes to `/index.html`.
  - `.firebaserc` sets default project to `tryoutsdn02karteng`.
- **Deploy Command:**
  ```bash
  npm run build
  firebase deploy --only hosting
  ```

