/* ============================================
   SHARED TYPES — Tryout TKA
   ============================================ */

// === User & Auth ===
export type UserRole = 'student' | 'teacher'

export interface Profile {
  id: string
  full_name: string
  email: string
  role: UserRole
  is_active: boolean
  created_at: string
  updated_at: string
}

// === Subjects ===
export interface Subject {
  id: string
  name: string
  code: 'BIN' | 'MTK'
  display_order: number
  created_at: string
}

// === Tryout ===
export interface Tryout {
  id: string
  title: string
  created_by: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface TryoutWithSubtests extends Tryout {
  subtests: TryoutSubtest[]
}

// === Tryout Subtest ===
export interface TryoutSubtest {
  id: string
  tryout_id: string
  subject_id: string
  duration_minutes: number
  total_questions: number
  display_order: number
  created_at: string
  updated_at: string
  subject?: Subject
}

// === Questions ===
export interface Question {
  id: string
  subtest_id: string
  question_number: number
  question_text: string
  question_image_url: string | null
  correct_answer?: 'A' | 'B' | 'C' | 'D' | null
  created_at: string
  updated_at: string
  answer_options?: AnswerOption[]
}

export interface AnswerOption {
  id: string
  question_id: string
  option_label: 'A' | 'B' | 'C' | 'D'
  option_text: string
  option_image_url: string | null
}

// === Sessions ===
export type SessionStatus = 'draft' | 'active' | 'completed'

export interface TryoutSession {
  id: string
  tryout_id: string
  room_code: string
  share_link: string
  status: SessionStatus
  created_at: string
  updated_at: string
}

// === Attempts ===
export type AttemptStatus = 'in_progress' | 'completed'
export type SubtestAttemptStatus = 'not_started' | 'in_progress' | 'completed' | 'timed_out'

export interface TryoutAttempt {
  id: string
  session_id: string
  student_id: string
  status: AttemptStatus
  total_score: number | null
  started_at: string
  finished_at: string | null
  created_at: string
}

export interface SubtestAttempt {
  id: string
  attempt_id: string
  subtest_id: string
  status: SubtestAttemptStatus
  score: number | null
  correct_count: number
  wrong_count: number
  unanswered_count: number
  started_at: string | null
  finished_at: string | null
}

// === Student Answers ===
export interface StudentAnswer {
  id: string
  subtest_attempt_id: string
  question_id: string
  selected_answer: 'A' | 'B' | 'C' | 'D' | null
  is_doubted: boolean
  is_correct: boolean | null
  answered_at: string | null
  updated_at: string
}

// === Rankings ===
export interface GlobalRanking {
  id: string
  student_id: string
  total_score: number
  total_tryouts_joined: number
  rank_position: number
  last_calculated_at: string
  profile?: Profile
}

export interface TryoutRankingEntry {
  rank: number
  student_name: string
  correct_count: number
  wrong_count: number
  score: number
}

// === UI State ===
export type FontSize = 'small' | 'medium' | 'large'

export interface QuestionStatus {
  questionId: string
  isAnswered: boolean
  isDoubted: boolean
}

// === Forms ===
export interface CreateTryoutInput {
  title: string
  subtests: {
    subject_id: string
    duration_minutes: number
  }[]
}

export interface CreateQuestionInput {
  subtest_id: string
  question_number: number
  question_text: string
  question_image_url?: string | null
  correct_answer: 'A' | 'B' | 'C' | 'D'
  options: {
    option_label: 'A' | 'B' | 'C' | 'D'
    option_text: string
    option_image_url?: string | null
  }[]
}

export interface CreateParticipantInput {
  full_name: string
  email: string
  password: string
}

// === Export ===
export interface ExportRankingData {
  tryoutTitle: string
  sessionCode: string
  exportDate: string
  rankings: TryoutRankingEntry[]
  totalParticipants: number
  averageScore: number
}
