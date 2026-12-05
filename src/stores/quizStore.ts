import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { FontSize } from '@/types'

interface QuizState {
  // Session info
  attemptId: string | null
  currentSubtestAttemptId: string | null
  currentSubtestIndex: number // 0 or 1

  // Question navigation
  currentQuestionIndex: number
  totalQuestions: number

  // Answers & doubts
  answers: Record<string, string | null> // questionId -> 'A'|'B'|'C'|'D'|null
  doubts: Set<string> // set of questionId

  // UI
  fontSize: FontSize

  // Timer
  examStartedAt: string | null // ISO timestamp per subtest
  durationMinutes: number

  // Anti-cheat state
  violationCount: number
  tabLeftAt: number | null

  // Dirty flag for auto-save
  isDirty: boolean
  lastSavedAt: string | null

  // Actions
  initQuiz: (params: {
    attemptId: string
    subtestAttemptId: string
    subtestIndex: number
    totalQuestions: number
    durationMinutes: number
    startedAt: string
    existingAnswers?: Record<string, string | null>
    existingDoubts?: string[]
    existingViolationCount?: number
  }) => void

  setAnswer: (questionId: string, answer: string) => void
  clearAnswer: (questionId: string) => void
  toggleDoubt: (questionId: string) => void

  nextQuestion: () => void
  prevQuestion: () => void
  goToQuestion: (index: number) => void

  setFontSize: (size: FontSize) => void
  setTotalQuestions: (count: number) => void
  setViolationCount: (count: number) => void
  setTabLeftAt: (timestamp: number | null) => void

  markSaved: () => void
  resetQuiz: () => void
}

const initialState = {
  attemptId: null,
  currentSubtestAttemptId: null,
  currentSubtestIndex: 0,
  currentQuestionIndex: 0,
  totalQuestions: 0,
  answers: {} as Record<string, string | null>,
  doubts: new Set<string>(),
  fontSize: 'medium' as FontSize,
  examStartedAt: null,
  durationMinutes: 0,
  violationCount: 0,
  tabLeftAt: null as number | null,
  isDirty: false,
  lastSavedAt: null,
}

export const useQuizStore = create<QuizState>()(
  persist(
    (set, get) => ({
      ...initialState,

      initQuiz: (params) =>
        set({
          attemptId: params.attemptId,
          currentSubtestAttemptId: params.subtestAttemptId,
          currentSubtestIndex: params.subtestIndex,
          currentQuestionIndex: 0,
          totalQuestions: params.totalQuestions,
          durationMinutes: params.durationMinutes,
          examStartedAt: params.startedAt,
          answers: params.existingAnswers ?? {},
          doubts: new Set(params.existingDoubts ?? []),
          violationCount: params.existingViolationCount ?? 0,
          tabLeftAt: null,
          isDirty: false,
          lastSavedAt: null,
        }),

      setAnswer: (questionId, answer) => {
        const doubts = new Set(get().doubts)
        doubts.delete(questionId)
        set({
          answers: { ...get().answers, [questionId]: answer },
          doubts,
          isDirty: true,
        })
      },

      clearAnswer: (questionId) => {
        const newAnswers = { ...get().answers }
        delete newAnswers[questionId]
        set({ answers: newAnswers, isDirty: true })
      },

      toggleDoubt: (questionId) => {
        const doubts = new Set(get().doubts)
        if (doubts.has(questionId)) {
          doubts.delete(questionId)
        } else {
          doubts.add(questionId)
        }
        set({ doubts, isDirty: true })
      },

      nextQuestion: () => {
        const { currentQuestionIndex, totalQuestions } = get()
        if (currentQuestionIndex < totalQuestions - 1) {
          set({ currentQuestionIndex: currentQuestionIndex + 1 })
        }
      },

      prevQuestion: () => {
        const { currentQuestionIndex } = get()
        if (currentQuestionIndex > 0) {
          set({ currentQuestionIndex: currentQuestionIndex - 1 })
        }
      },

      goToQuestion: (index) => {
        const { totalQuestions } = get()
        if (index >= 0 && index < totalQuestions) {
          set({ currentQuestionIndex: index })
        }
      },

      setFontSize: (size) => set({ fontSize: size }),
      setTotalQuestions: (count) => set({ totalQuestions: count }),
      setViolationCount: (count) => set({ violationCount: count }),
      setTabLeftAt: (timestamp) => set({ tabLeftAt: timestamp }),

      markSaved: () =>
        set({
          isDirty: false,
          lastSavedAt: new Date().toISOString(),
        }),

      resetQuiz: () => set(initialState),
    }),
    {
      name: 'tryout-tka-quiz',
      partialize: (state) => ({
        attemptId: state.attemptId,
        currentSubtestAttemptId: state.currentSubtestAttemptId,
        currentSubtestIndex: state.currentSubtestIndex,
        currentQuestionIndex: state.currentQuestionIndex,
        totalQuestions: state.totalQuestions,
        answers: state.answers,
        doubts: Array.from(state.doubts),
        fontSize: state.fontSize,
        examStartedAt: state.examStartedAt,
        durationMinutes: state.durationMinutes,
        violationCount: state.violationCount,
        tabLeftAt: state.tabLeftAt,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.doubts = new Set(state.doubts as unknown as string[])
        }
      },
    }
  )
)
