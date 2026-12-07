type LogLevel = "info" | "warn" | "error";
type SafeLogValue = string | number | boolean | null;

const SAFE_FIELDS = new Set([
    "route", "category", "status", "code", "latencyMs", "attempts",
    "source", "retryable", "fallback", "count",
]);
const SAFE_EVENTS = new Set([
    "api_error",
    "playlist_generate_failed",
    "mood_analyze_completed",
    "mood_analyze_failed",
    "gemini_attempt_failed",
    "playlist_explanation_fallback",
    "mood_analysis_fallback",
    "catalog_fetch_failed",
    "rate_limit_identity_unavailable",
    "rate_limit_rejected",
    "playlist_generate_completed",
]);
const SAFE_ROUTES = new Set([
    "/api/playlist/generate",
    "POST /api/playlist/generate",
    "GET /api/playlist/[id]",
    "/api/mood/analyze",
    "POST /api/mood/analyze",
    "/api/songs",
]);
const SAFE_CODES = new Set([
    "VALIDATION_ERROR",
    "INVALID_JSON",
    "NOT_FOUND",
    "UNPROCESSABLE_ENTITY",
    "RATE_LIMIT_EXCEEDED",
    "UPSTREAM_AI_ERROR",
    "INTERNAL_SERVER_ERROR",
    "CATALOG_FETCH_ERROR",
]);
const SAFE_CATEGORIES = new Set([
    ...SAFE_CODES,
    "per_ip_limit",
    "PROVIDER_OR_SCHEMA_ERROR",
    "INVALID_OR_UNAVAILABLE_OUTPUT",
    "UPSTREAM_AI_UNAVAILABLE",
    "EMPTY_SELECTION",
    "request_failed",
]);

function redactSafeString(value: string): string {
    return value
        .replace(/postgres(?:ql)?:\/\/[^\s"'`]+/gi, "[REDACTED_DB_URL]")
        .replace(/AIza[0-9A-Za-z\-_]{20,}/g, "[REDACTED_GEMINI_KEY]")
        .replace(/(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi, "$1[REDACTED_TOKEN]")
        .replace(/(password|secret|apikey|api_key|access_token|token|key)\s*[:=]\s*[^\s,;]+/gi, "$1=[REDACTED]");
}

function isSafeFieldValue(key: string, value: string): boolean {
    if (key === "route") return SAFE_ROUTES.has(value);
    if (key === "category") return SAFE_CATEGORIES.has(value);
    if (key === "code") return SAFE_CODES.has(value);
    if (key === "source") return ["backend", "gemini", "fallback", "safety_guardrail"].includes(value);
    return false;
}

/** Emits only allow-listed operational fields; callers should never pass request data. */
export function logOperationalEvent(
    level: LogLevel,
    event: string,
    fields: Record<string, SafeLogValue> = {},
): void {
    const safeFields: Record<string, SafeLogValue> = {};
    for (const [key, value] of Object.entries(fields)) {
        if (!SAFE_FIELDS.has(key)) continue;
        if (typeof value === "string") {
            const sanitized = redactSafeString(value).slice(0, 120);
            safeFields[key] = isSafeFieldValue(key, sanitized) ? sanitized : "[REDACTED_UNSAFE_VALUE]";
        }
        else if (value === null || ["number", "boolean"].includes(typeof value)) safeFields[key] = value;
    }

    const record = JSON.stringify({
        timestamp: new Date().toISOString(),
        event: SAFE_EVENTS.has(event) ? event : "unclassified_event",
        ...safeFields,
    });

    if (level === "error") console.error(record);
    else if (level === "warn") console.warn(record);
    else console.info(record);
}
