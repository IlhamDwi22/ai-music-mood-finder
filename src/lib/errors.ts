import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { logOperationalEvent } from "@/lib/logger";
import type {
    ApiErrorCode,
    ApiErrorDetail,
    ApiErrorResponse,
    HttpErrorStatus,
} from "@/types/api";

export interface AppErrorOptions {
    statusCode: HttpErrorStatus;
    code: ApiErrorCode;
    message: string;
    details?: ApiErrorDetail[];
    retryable?: boolean;
    retryAfterSeconds?: number;
    cause?: unknown;
}

/**
 * Kelas error terstandar untuk seluruh layanan Backend & AI.
 * Hanya pesan ramah yang diekspos ke klien; penyebab teknis tetap di server.
 */
export class AppError extends Error {
    public readonly statusCode: HttpErrorStatus;
    public readonly code: ApiErrorCode;
    public readonly details?: ApiErrorDetail[];
    public readonly retryable: boolean;
    public readonly retryAfterSeconds?: number;
    public readonly cause?: unknown;

    constructor(options: AppErrorOptions) {
        super(options.message);
        this.name = "AppError";
        this.statusCode = options.statusCode;
        this.code = options.code;
        this.details = options.details;
        this.retryable =
            options.retryable ??
            (options.statusCode === 429 ||
                options.statusCode === 502 ||
                options.statusCode === 500);
        this.retryAfterSeconds = options.retryAfterSeconds;
        this.cause = options.cause;

        Object.setPrototypeOf(this, new.target.prototype);
    }

    static badRequest(
        message = "Permintaan tidak valid. Periksa kembali isianmu.",
        details?: ApiErrorDetail[],
        code: ApiErrorCode = "VALIDATION_ERROR"
    ) {
        return new AppError({
            statusCode: 400,
            code,
            message,
            details,
            retryable: false,
        });
    }

    static notFound(message = "Data yang kamu cari tidak ditemukan.") {
        return new AppError({
            statusCode: 404,
            code: "NOT_FOUND",
            message,
            retryable: false,
        });
    }

    static unprocessable(
        message = "Cerita belum dapat diproses menjadi rekomendasi saat ini.",
        details?: ApiErrorDetail[]
    ) {
        return new AppError({
            statusCode: 422,
            code: "UNPROCESSABLE_ENTITY",
            message,
            details,
            retryable: false,
        });
    }

    static tooManyRequests(
        message = "Permintaan sedang terlalu ramai. Tunggu sebentar lalu coba lagi ya.",
        retryAfterSeconds = 30
    ) {
        return new AppError({
            statusCode: 429,
            code: "RATE_LIMIT_EXCEEDED",
            message,
            retryable: true,
            retryAfterSeconds,
        });
    }

    static badGateway(
        message = "Layanan AI sedang sibuk atau tidak merespons. Silakan coba lagi sebentar.",
        cause?: unknown
    ) {
        return new AppError({
            statusCode: 502,
            code: "UPSTREAM_AI_ERROR",
            message,
            retryable: true,
            cause,
        });
    }

    static internal(
        message = "Terjadi kendala pada server kami. Silakan coba lagi beberapa saat lagi.",
        cause?: unknown
    ) {
        return new AppError({
            statusCode: 500,
            code: "INTERNAL_SERVER_ERROR",
            message,
            retryable: true,
            cause,
        });
    }
}

/**
 * Menyensor pola kredensial/secret agar tidak pernah tercetak di log server.
 */
export function redactSecrets(input: string): string {
    return input
        .replace(/postgres(?:ql)?:\/\/[^\s"'`]+/gi, "[REDACTED_DB_URL]")
        .replace(/AIza[0-9A-Za-z\-_]{20,}/g, "[REDACTED_GEMINI_KEY]")
        .replace(/(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi, "$1[REDACTED_TOKEN]")
        .replace(/(password|secret|apikey|api_key)\s*[:=]\s*[^\s,;]+/gi, "$1=[REDACTED]");
}

/**
 * Mengonversi ZodError (Zod v4) menjadi AppError HTTP 400 yang bersih.
 */
export function fromZodError(error: ZodError): AppError {
    const details: ApiErrorDetail[] = error.issues.map((issue) => ({
        field: issue.path.length > 0 ? issue.path.join(".") : "body",
        message: issue.message,
    }));

    const primaryMessage =
        details[0]?.message ?? "Input yang dikirim tidak memenuhi format yang diminta.";

    return AppError.badRequest(primaryMessage, details, "VALIDATION_ERROR");
}

/**
 * Memetakan error apa pun (AppError, ZodError, JSON rusak, atau crash tak terduga)
 * ke bentuk NextResponse JSON terstandar tanpa pernah membocorkan stack trace / secret.
 */
export function mapErrorToApiResponse(error: unknown): {
    status: HttpErrorStatus;
    body: ApiErrorResponse;
    headers: Record<string, string>;
} {
    let normalized: AppError;

    if (error instanceof AppError) {
        normalized = error;
    } else if (error instanceof ZodError) {
        normalized = fromZodError(error);
    } else if (error instanceof SyntaxError) {
        normalized = AppError.badRequest(
            "Format JSON permintaan tidak valid.",
            undefined,
            "INVALID_JSON"
        );
    } else {
        normalized = AppError.internal(undefined, error);
    }

    const headers: Record<string, string> = {};
    if (normalized.statusCode === 429 && normalized.retryAfterSeconds) {
        headers["Retry-After"] = String(normalized.retryAfterSeconds);
    }

    const body: ApiErrorResponse = {
        ok: false,
        error: {
            code: normalized.code,
            message: normalized.message,
            ...(normalized.details && normalized.details.length > 0
                ? { details: normalized.details }
                : {}),
            retryable: normalized.retryable,
            ...(normalized.retryAfterSeconds !== undefined
                ? { retryAfterSeconds: normalized.retryAfterSeconds }
                : {}),
        },
    };

    return { status: normalized.statusCode, body, headers };
}

/**
 * Helper utama untuk dipakai di blok catch setiap Route Handler Next.js.
 * Privacy-aware: hanya mencatat nama konteks, kode error, dan pesan tersensor.
 */
export function handleApiError(
    error: unknown,
    context = "API"
): NextResponse<ApiErrorResponse> {
    const mapped = mapErrorToApiResponse(error);

    if (mapped.status >= 500) {
        logOperationalEvent("error", "api_error", {
            route: context,
            status: mapped.status,
            code: mapped.body.error.code,
            retryable: mapped.body.error.retryable,
        });
    } else {
        logOperationalEvent("warn", "api_error", {
            route: context,
            status: mapped.status,
            code: mapped.body.error.code,
            retryable: mapped.body.error.retryable,
        });
    }

    return NextResponse.json(mapped.body, {
        status: mapped.status,
        headers: mapped.headers,
    });
}
