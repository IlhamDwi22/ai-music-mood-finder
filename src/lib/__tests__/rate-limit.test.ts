import { afterEach, describe, expect, it } from "vitest";
import { consumeRateLimit, getTrustedClientIp, resetRateLimitsForTests } from "@/lib/rate-limit";

afterEach(() => resetRateLimitsForTests());

describe("per-IP rate limiting", () => {
    it("allows requests under the configured limit and rejects the next request", () => {
        expect(consumeRateLimit("playlist:198.51.100.4", 2, 60_000, 1_000).allowed).toBe(true);
        expect(consumeRateLimit("playlist:198.51.100.4", 2, 60_000, 1_001).allowed).toBe(true);
        const rejected = consumeRateLimit("playlist:198.51.100.4", 2, 60_000, 1_002);
        expect(rejected.allowed).toBe(false);
        expect(rejected.remaining).toBe(0);
        expect(rejected.retryAfterSeconds).toBe(60);
    });

    it("starts a fresh window after reset time", () => {
        consumeRateLimit("mood:198.51.100.5", 1, 1_000, 5_000);
        expect(consumeRateLimit("mood:198.51.100.5", 1, 1_000, 6_001).allowed).toBe(true);
    });

    it("uses Vercel's normalized public IP and ignores untrusted forwarded headers elsewhere", () => {
        const headers = new Headers({ "x-forwarded-for": "198.51.100.8" });
        expect(getTrustedClientIp(headers, true)).toBe("198.51.100.8");
        expect(getTrustedClientIp(headers, false)).toBeNull();
        expect(getTrustedClientIp(new Headers({ "x-forwarded-for": "203.0.113.9, 10.0.0.8" }), true)).toBeNull();
    });

    it("rejects missing or malformed forwarded IPs", () => {
        expect(getTrustedClientIp(new Headers(), true)).toBeNull();
        expect(getTrustedClientIp(new Headers({ "x-forwarded-for": "not-an-ip" }), true)).toBeNull();
        expect(getTrustedClientIp(new Headers({ "x-forwarded-for": "2001:db8::1" }), true)).toBe("2001:db8::1");
    });
});
