export type AppRole = 'super_admin' | 'teacher' | 'student';

export type QuestionType =
  | 'single_choice'
  | 'multiple_choice'
  | 'short_answer'
  | 'numeric'
  | 'true_false'
  | 'fill_in_blank'
  | 'drag_and_drop'
  | 'matching'
  | 'ordering'
  | 'essay'
  | 'file_upload'
  | 'external_link';

export type ScoringMethod =
  | 'per_question'
  | 'partial_credit'
  | 'winner_takes_all'
  | 'weighted_sections'
  | 'custom';

export type ExamDisplayStatus =
  | 'draft'
  | 'upcoming'
  | 'available'
  | 'in_progress'
  | 'submitted'
  | 'awaiting_grading'
  | 'grading'
  | 'graded'
  | 'expired'
  | 'missed';

export interface QuestionOption {
  id: string;
  label: string;
  content_html: string;
  match_target?: string | null;
  sort_order: number;
  is_correct?: boolean;
}

export interface ExamSection {
  id: string;
  exam_id: string;
  title: string;
  description?: string | null;
  weight: number;
  sort_order: number;
}

export interface ExamQuestion {
  id: string;
  section_id?: string | null;
  type: QuestionType;
  prompt_html: string;
  media_urls?: Array<{ type: 'image' | 'audio' | 'video'; url: string; caption?: string }>;
  points: number;
  partial_credit_enabled?: boolean;
  sort_order: number;
  options: QuestionOption[];
}

export type AnswerPayload =
  | { type: 'single_choice'; selectedOptionId: string | null }
  | { type: 'multiple_choice'; selectedOptionIds: string[] }
  | { type: 'true_false'; value: boolean | null }
  | { type: 'short_answer'; text: string }
  | { type: 'numeric'; value: number | null; unit?: string }
  | { type: 'fill_in_blank'; blanks: Record<string, string> }
  | { type: 'drag_and_drop'; placements: Record<string, string> }
  | { type: 'matching'; pairs: Record<string, string> }
  | { type: 'ordering'; orderedIds: string[] }
  | { type: 'essay'; html: string }
  | { type: 'file_upload'; storagePath: string; fileName: string; sizeBytes: number }
  | { type: 'external_link'; url: string; note?: string };

export interface ExamMonitoringEvent {
  event_type:
    | 'fullscreen_exit'
    | 'tab_hidden'
    | 'window_blur'
    | 'break_taken'
    | 'file_picker_open'
    | 'file_picker_close';
  occurred_at: string;
  metadata?: Record<string, unknown>;
}
