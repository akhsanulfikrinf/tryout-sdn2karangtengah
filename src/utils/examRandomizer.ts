export const QUESTION_BANK_CAPACITY = 100
export const DEFAULT_EXAM_QUESTION_COUNT = 30

// Deterministic seed-based PRNG (Mulberry32-style hash + mixing)
export function seedRandom(seedStr: string) {
  let h = 1779033703 ^ seedStr.length
  for (let i = 0; i < seedStr.length; i++) {
    h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  let a = (h ^ (h >>> 16)) >>> 0
  return function () {
    a = (a + 0x7ed55d16) + (a << 12)
    a = (a ^ 0xc761c23c) ^ (a >>> 19)
    a = (a + 0x165667b1) + (a << 5)
    a = (a + 0xd3a2646c) ^ (a << 9)
    a = (a + 0xfd7046c5) + (a << 3)
    a = (a ^ 0xb55a4f09) ^ (a >>> 16)
    return (a >>> 0) / 4294967296
  }
}

export function shuffleArray<T>(array: T[], seed: string): T[] {
  const shuffled = [...array]
  const rand = seedRandom(seed)
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    const temp = shuffled[i]
    shuffled[i] = shuffled[j]
    shuffled[j] = temp
  }
  return shuffled
}

/**
 * Builds a deterministic seed per exam attempt.
 * Including `startedAt` guarantees:
 * - Page refresh within the same attempt yields the EXACT same 30 questions & order.
 * - Restarting the exam ("Mulai Ulang Ujian") resets `started_at`, yielding a NEW random 30-question draw.
 * - Different students always have unique `subtestAttemptId` values, getting distinct random subsets.
 */
export function buildAttemptSeed(
  subtestAttemptId: string,
  startedAt?: string | null
): string {
  return startedAt ? `${subtestAttemptId}_${startedAt}` : subtestAttemptId
}

/**
 * Deterministically selects `examCount` random questions (default 30) from a larger question bank (e.g. 100),
 * and shuffles each selected question's options A-D deterministically.
 */
export function selectExamQuestions<
  T extends {
    id: string
    question_number?: number
    answer_options?: Array<{ option_label?: string; [key: string]: any }>
  }
>(
  bankQuestions: T[],
  seed: string,
  examCount: number = DEFAULT_EXAM_QUESTION_COUNT,
  shuffleOptions: boolean = true
): T[] {
  if (!bankQuestions || bankQuestions.length === 0) return []

  // Sort deterministically by question_number then id before shuffling
  const canonicalBank = [...bankQuestions].sort((a, b) => {
    const numDiff = (a.question_number ?? 0) - (b.question_number ?? 0)
    if (numDiff !== 0) return numDiff
    return a.id.localeCompare(b.id)
  })

  const targetCount = examCount > 0
    ? Math.min(examCount, canonicalBank.length)
    : Math.min(DEFAULT_EXAM_QUESTION_COUNT, canonicalBank.length)

  const picked = shuffleArray(canonicalBank, seed).slice(0, targetCount)

  return picked.map((q) => {
    if (!q.answer_options || q.answer_options.length === 0) return q
    const canonicalOpts = [...q.answer_options].sort((a, b) =>
      String(a.option_label ?? '').localeCompare(String(b.option_label ?? ''))
    )
    return {
      ...q,
      answer_options: shuffleOptions
        ? shuffleArray(canonicalOpts, `${seed}_${q.id}`)
        : canonicalOpts,
    }
  })
}
