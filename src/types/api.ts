export type HttpErrorStatus = 400 | 404 | 422 | 429 | 502 | 500;

export type ApiErrorCode =
    | "VALIDATION_ERROR"
    | "INVALID_JSON"
    | "NOT_FOUND"
    | "UNPROCESSABLE_ENTITY"
    | "RATE_LIMIT_EXCEEDED"
    | "UPSTREAM_AI_ERROR"
    | "INTERNAL_SERVER_ERROR";

export interface ApiErrorDetail {
    field: string;
    message: string;
}

export interface ApiErrorPayload {
    code: ApiErrorCode;
    message: string;
    details?: ApiErrorDetail[];
    retryable: boolean;
    retryAfterSeconds?: number;
}

export interface ApiErrorResponse {
    ok: false;
    error: ApiErrorPayload;
}

export interface ApiSuccessResponse<T, M = Record<string, unknown>> {
    ok: true;
    data: T;
    meta?: M;
}

export type ApiResponse<T, M = Record<string, unknown>> =
    | ApiSuccessResponse<T, M>
    | ApiErrorResponse;