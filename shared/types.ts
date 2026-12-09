export interface User {
  id: number;
  name: string;
  email: string;
}

export interface Presentation {
  id: number;
  owner_id: number;
  topic: string;
  audience: string;
  duration_minutes: number;
  slide_count?: number;
  total_seconds?: number;
}

export interface Slide {
  id?: number;
  presentation_id?: number;
  sequence: number;
  title: string;
  bullets: string[];
  notes: string;
  seconds: number;
  presenter: string;
}

export interface SlideDraft {
  id?: number;
  clientKey: string;
  sequence: number;
  title: string;
  bullets: string[];
  notes: string;
  seconds: number;
  presenter: string;
}

export interface ApiErrorBody {
  error: string;
  field: string | null;
  message: string;
}

export type TimeStatus = 'over' | 'under' | 'exact';

export interface TimeSummary {
  totalSeconds: number;
  budgetSeconds: number;
  diffSeconds: number;
  status: TimeStatus;
}

export interface TimelineSlide extends Slide {
  start: string;
  end: string;
  startSeconds: number;
  endSeconds: number;
}

export interface ExportJsonPayload {
  topic: string;
  audience: string;
  duration_minutes: number;
  total_seconds: number;
  slides: Array<{
    sequence: number;
    title: string;
    bullets: string[];
    notes: string;
    seconds: number;
    presenter: string;
    start: string;
    end: string;
  }>;
}

export interface SuggestResponse {
  source: 'gemini' | 'mock';
  slides: Array<{
    title: string;
    bullets: string[];
    notes: string;
    seconds: number;
  }>;
}

export interface SelfTestResult {
  id: string;
  name: string;
  passed: boolean;
  detail: string;
}
