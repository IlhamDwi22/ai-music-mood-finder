import { afterEach, describe, expect, it, vi } from "vitest";
import { logOperationalEvent } from "@/lib/logger";
import { handleApiError } from "@/lib/errors";

afterEach(() => vi.restoreAllMocks());

describe("privacy-aware logging", () => {
    it("emits safe operational fields while dropping arbitrary text and redacting credentials", () => {
        const output = vi.spyOn(console, "warn").mockImplementation(() => undefined);
        logOperationalEvent("warn", "api_error", {
            route: "POST /api/playlist/generate",
            category: "UPSTREAM_AI_ERROR",
            status: 502,
            message: "raw mood text must not be recorded",
            code: "secret=private-value",
        });

        const line = String(output.mock.calls[0][0]);
        expect(line).toContain("UPSTREAM_AI_ERROR");
        expect(line).not.toContain("raw mood text");
        expect(line).not.toContain("private-value");
    });

    it("redacts database URLs and Gemini keys from safe string metadata", () => {
        const output = vi.spyOn(console, "error").mockImplementation(() => undefined);
        logOperationalEvent("error", "api_error", {
            category: "postgresql://user:password@host/db",
        });
        const line = String(output.mock.calls[0][0]);
        expect(line).not.toContain("user:password");
        expect(line).toContain("REDACTED_UNSAFE_VALUE");

        logOperationalEvent("error", "api_error", {
            category: "AIzaSy123456789012345678901234567890",
        });
        expect(String(output.mock.calls[1][0])).not.toContain("AIzaSy");
    });

    it("does not include raw mood text from thrown provider or database errors", () => {
        const output = vi.spyOn(console, "error").mockImplementation(() => undefined);
        handleApiError(new Error("provider echoed: this raw mood must not be logged"), "POST /api/playlist/generate");
        expect(String(output.mock.calls[0][0])).not.toContain("this raw mood");
    });
});
