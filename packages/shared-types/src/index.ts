/** Shapes the API returns. Dates cross the wire as ISO 8601 strings. */

export type EmailVerification = "DONE" | "PENDING" | "UNAVAILABLE";

export type PublicUser = {
  id: string;
  email: string;
  fullName: string;
  createdAt: string;
  /** UNAVAILABLE means that this site cannot send email. */
  emailVerification: EmailVerification;
  /** IANA name, such as "Asia/Kolkata". */
  timeZone: string;
  /** The calendar date where the user is, as YYYY-MM-DD. */
  today: string;
};

export type CurrentUserResponse = { user: PublicUser };

export const API_ERROR_CODES = [
  "VALIDATION_ERROR",
  "INVALID_JSON",
  "PAYLOAD_TOO_LARGE",
  "UNAUTHENTICATED",
  "INVALID_CREDENTIALS",
  "ORIGIN_NOT_ALLOWED",
  "NOT_FOUND",
  "EMAIL_TAKEN",
  "REGISTRATION_CLOSED",
  "LINK_INVALID",
  "EMAIL_NOT_CONFIGURED",
  "RATE_LIMITED",
  "BAD_REQUEST",
  "INTERNAL_ERROR",
  "FILE_REJECTED",
  "PROFILE_INCOMPLETE",
  "RESUME_NOT_ANALYSED",
  "ASSESSMENT_IN_PROGRESS",
  "ASSESSMENT_CLOSED",
  "SESSION_OPEN",
  "SESSION_CLOSED",
  "PLAN_IN_PROGRESS",
  "PLAN_TOO_SHORT",
  "PLAN_CLOSED",
  "PRACTICE_CLOSED",
  "PRACTICE_IN_PROGRESS",
  "RECOMMENDATION_CHANGED",
  "AI_NOT_CONFIGURED",
  "AI_UNAVAILABLE",
  "AI_RATE_LIMITED",
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export type FieldErrors = Record<string, string[]>;

export type ApiErrorBody = {
  error: {
    code: ApiErrorCode;
    message: string;
    /** Present when the error concerns specific fields, keyed by dotted field path. */
    fields?: FieldErrors;
    requestId?: string;
  };
};

export * from "./profile";
export * from "./assessment";
export * from "./study-plan";
export * from "./tracking";
export * from "./mentor";
export * from "./practice";
export * from "./recommendation";
