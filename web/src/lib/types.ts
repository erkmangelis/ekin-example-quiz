// The shapes the server sends. The quiz state is documented in docs/quiz.md.

export type Phase = 'lobby' | 'countdown' | 'question' | 'reveal' | 'leaderboard' | 'finished';

export interface PlayerView {
  id: string;
  name: string;
  score: number;
  rank: number;
  /** Whether a phone plays this place now. */
  online: boolean;
  answered: boolean;
  lastPoints?: number;
  lastCorrect?: boolean;
}

/** Sent to one phone alone (a `direct` message): which player it is, or that the host removed it. */
export type QuizDirect =
  | { kind: 'you'; player?: string; question?: number; choice?: number }
  | { kind: 'removed' };

export interface QuizState {
  phase: Phase;
  title: string;
  total: number;
  index: number;
  hostOnline: boolean;
  locked: boolean;
  remainingMs?: number;
  question?: { text: string; choices?: string[]; seconds: number };
  answered: number;
  correct?: number;
  counts?: number[];
  players: PlayerView[];
}

export interface Question {
  text: string;
  choices: string[];
  correct: number;
  seconds: number;
}

export interface QuizDetail {
  id: string;
  title: string;
  questions: Question[];
  updatedAt: string;
}

export interface QuizSummary {
  id: string;
  title: string;
  questions: number;
  updatedAt: string;
}

export interface ResultSummary {
  gameId: string;
  title: string;
  endedAt: string;
  players: number;
  winner?: string;
}

export interface ResultDetail {
  gameId: string;
  title: string;
  pin: string;
  endedAt: string;
  questions: number;
  players: { rank: number; name: string; score: number; correct: number }[];
}
