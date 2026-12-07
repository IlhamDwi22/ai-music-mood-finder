import { RATE_LIMIT_CONFIG } from "@/config/rate-limit.config";
import { AppError } from "@/lib/errors";
import { logOperationalEvent } from "@/lib/logger";

interface WindowRecord {
    count: number;
    resetAt: number;
}

export interface RateLimitDecision {
    allowed: boolean;
    limit: number;
    remaining: number;
    retryAfterSeconds: number;
    resetAt: number;
}

const windows = new Map<string, WindowRecord>();
const MAX_TRACKED_KEYS = 10_000;

function normalizeIp(raw: string): string | null {
    const value = raw.trim();
    const bracketed = value.match(/^\[([^\]]+)\](?::\d+)?$/);
    const candidate = bracketed ? bracketed[1] : value;
    if (!candidate || candidate.length > 64 || !/^[0-9a-fA-F:.]+$/.test(candidate)) return null;
    return candidate.toLowerCase();
}

/** Trusts forwarded IP metadata only when Vercel is the deployment proxy. */
export function getTrustedClientIp(headers: Headers, isVercel = process.env.VERCEL === "1"): string | null {
    if (!isVercel) return process.env.NODE_ENV === "development" ? "local-development" : null;
    const forwarded = headers.get("x-forwarded-for");
    if (!forwarded || forwarded.includes(",")) return null;

    // Vercel overwrites this header with the public IP it observed for the client.
    return normalizeIp(forwarded);
}

export function consumeRateLimit(
    key: string,
    limit: number,
    windowMs: number = RATE_LIMIT_CONFIG.windowMs,
    now = Date.now(),
): RateLimitDecision {
    let current = windows.get(key);
    if (!current || current.resetAt <= now) current = { count: 0, resetAt: now + windowMs };
    current.count += 1;
    windows.set(key, current);

    if (windows.size > MAX_TRACKED_KEYS) {
        for (const [storedKey, record] of windows) {
            if (record.resetAt <= now) windows.delete(storedKey);
        }
        while (windows.size > MAX_TRACKED_KEYS) {
            const oldestKey = windows.keys().next().value as string | undefined;
            if (!oldestKey) break;
            windows.delete(oldestKey);
        }
    }

    const allowed = current.count <= limit;
    return {
        allowed,
        limit,
        remaining: Math.max(0, limit - current.count),
        retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
        resetAt: current.resetAt,
    };
}

export function resetRateLimitsForTests(): void {
    windows.clear();
}

export function enforceIpRateLimit(
    request: Request,
    endpoint: keyof typeof RATE_LIMIT_CONFIG.endpoints,
): RateLimitDecision {
    const address = getTrustedClientIp(request.headers);
    if (!address) {
        logOperationalEvent("error", "rate_limit_identity_unavailable", {
            route: RATE_LIMIT_CONFIG.endpoints[endpoint].path,
        });
        throw AppError.internal("Server tidak dapat memverifikasi identitas koneksi.");
    }

    const config = RATE_LIMIT_CONFIG.endpoints[endpoint];
    const decision = consumeRateLimit(`${endpoint}:${address}`, config.limit);
    if (!decision.allowed) {
        logOperationalEvent("warn", "rate_limit_rejected", {
            route: config.path,
            category: "per_ip_limit",
            retryable: true,
        });
        throw AppError.tooManyRequests(undefined, decision.retryAfterSeconds);
    }
    return decision;
}
