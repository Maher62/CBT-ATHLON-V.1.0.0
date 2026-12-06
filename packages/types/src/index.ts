export type UserStatus = "ACTIVE" | "INACTIVE" | "SUSPENDED";

export type MembershipScope = "FOUNDATION" | "CAMPUS";

export type QuestionType =
  | "SINGLE_CHOICE"
  | "MULTI_CHOICE"
  | "TRUE_FALSE"
  | "MATCHING"
  | "SHORT_ANSWER"
  | "ESSAY"
  | "FILE_UPLOAD";

export type QuestionStatus = "DRAFT" | "REVIEW" | "PUBLISHED" | "ARCHIVED";

export type QuestionScope = "PRIVATE" | "CAMPUS" | "FOUNDATION";

export type PackageStatus =
  | "DRAFT"
  | "READY"
  | "SCHEDULED"
  | "ACTIVE"
  | "COMPLETED"
  | "ARCHIVED";

export type ScheduleStatus = "DRAFT" | "PUBLISHED" | "ONGOING" | "CLOSED";

export type ParticipantStatus = "INVITED" | "CONFIRMED" | "ATTENDED" | "ABSENT";

export type AttemptStatus =
  | "NOT_STARTED"
  | "IN_PROGRESS"
  | "SUBMITTED"
  | "GRADING"
  | "GRADED"
  | "EXPIRED"
  | "VOIDED";

export type ProctorEventType =
  | "TAB_BLUR"
  | "FULLSCREEN_EXIT"
  | "COPY"
  | "PASTE"
  | "CONTEXT_MENU"
  | "MULTI_TAB"
  | "DEVTOOLS"
  | "NETWORK_LOST"
  | "SUSPICIOUS_INPUT";

export type AttemptActionType =
  | "RESET_TIMER"
  | "RESET_PERMISSION"
  | "FORCE_SUBMIT"
  | "RETAKE"
  | "WARN";

export interface AuthUser {
  id: string;
  foundationId: string;
  campusId: string | null;
  role: string;
  permissions: string[];
  fullName: string;
  email: string;
  username: string;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

export interface ApiEnvelope<T> {
  data: T;
  meta?: Record<string, unknown> | null;
  error: ApiError | null;
}

export interface ApiError {
  code: string;
  message: string;
  details?: Array<{ field: string; message: string }>;
}

export interface AnswerPayload {
  optionIds?: string[];
  pairs?: Array<{ left: string; right: string }>;
  text?: string;
  fileUrl?: string;
}
