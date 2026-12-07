import { describe, it, expect } from "vitest";
import { ZodError } from "zod";
import {
    MOOD_INPUT_MAX_LENGTH,
    MoodInputSchema,
    parseMoodInput,
    sanitizeMoodText,
} from "@/lib/mood-input-validation";
import {
    AppError,
    mapErrorToApiResponse,
    redactSecrets,
} from "@/lib/errors";

describe("MoodInputSchema & Sanitasi Dasar (Fitur 2)", () => {
    it("menerima cerita Bahasa Indonesia informal, campuran Inggris, tanda baca, dan emotikon <3", () => {
        const raw =
            "   Hari ini capek bgt habis ngoding + meeting seharian, pengen chill sore-sore sambil ngopi <3   ";
        const parsed = parseMoodInput({ text: raw });

        expect(parsed.text).toBe(
            "Hari ini capek bgt habis ngoding + meeting seharian, pengen chill sore-sore sambil ngopi <3"
        );
    });

    it("menerima teks tepat 500 karakter (batas maksimum PRD FR-01)", () => {
        const exact500 = "a".repeat(MOOD_INPUT_MAX_LENGTH);
        const result = MoodInputSchema.safeParse({ text: exact500 });

        expect(result.success).toBe(true);
        if (result.success) {
            expect(result.data.text.length).toBe(500);
        }
    });

    it("menolak teks 501 karakter agar menghasilkan HTTP 400", () => {
        const over500 = "a".repeat(MOOD_INPUT_MAX_LENGTH + 1);
        const result = MoodInputSchema.safeParse({ text: over500 });

        expect(result.success).toBe(false);
        if (!result.success) {
            const mapped = mapErrorToApiResponse(result.error);
            expect(mapped.status).toBe(400);
            expect(mapped.body.ok).toBe(false);
            expect(mapped.body.error.code).toBe("VALIDATION_ERROR");
            expect(mapped.body.error.message).toContain("500");
        }
    });

    it("menolak teks kosong, hanya spasi, atau hanya karakter zero-width tak terlihat", () => {
        const emptyCases = ["", "     ", "\n\t  \r\n", "\u200B\uFEFF   "];

        for (const text of emptyCases) {
            const result = MoodInputSchema.safeParse({ text });
            expect(result.success).toBe(false);
        }
    });

    it("membersihkan tag HTML/script dan karakter kontrol berbahaya tanpa menghilangkan cerita asli", () => {
        const dirty =
            "Lagi pusing\u0000 banget <script>alert('xss')</script> pengen <b>tenang</b>\n\n\n\naja";
        const cleaned = sanitizeMoodText(dirty);

        expect(cleaned).not.toContain("<script>");
        expect(cleaned).not.toContain("alert");
        expect(cleaned).not.toContain("<b>");
        expect(cleaned).not.toContain("\u0000");
        expect(cleaned).toBe("Lagi pusing banget pengen tenang\n\naja");
    });

    it("menolak input yang menjadi kosong setelah tag <script> dibersihkan", () => {
        const onlyScript = "<script>fetch('https://evil.test')</script>";
        const result = MoodInputSchema.safeParse({ text: onlyScript });

        expect(result.success).toBe(false);
    });
});

describe("AppError & Error Response Mapping (400, 404, 422, 429, 502, 500)", () => {
    it("memetakan seluruh kode status HTTP standar dengan akurat", () => {
        expect(mapErrorToApiResponse(AppError.badRequest()).status).toBe(400);
        expect(mapErrorToApiResponse(AppError.notFound()).status).toBe(404);
        expect(mapErrorToApiResponse(AppError.unprocessable()).status).toBe(422);

        const rateLimit = mapErrorToApiResponse(AppError.tooManyRequests("Pelan-pelan", 45));
        expect(rateLimit.status).toBe(429);
        expect(rateLimit.headers["Retry-After"]).toBe("45");
        expect(rateLimit.body.error.retryable).toBe(true);

        const aiFail = mapErrorToApiResponse(AppError.badGateway());
        expect(aiFail.status).toBe(502);
        expect(aiFail.body.error.code).toBe("UPSTREAM_AI_ERROR");
        expect(aiFail.body.error.retryable).toBe(true);

        expect(mapErrorToApiResponse(AppError.internal()).status).toBe(500);
    });

    it("TIDAK PERNAH membocorkan stack trace, password DB, atau GEMINI_API_KEY ke klien", () => {
        const leakedError = new Error(
            "Connection failed at postgresql://postgres.abc:SuperSecretPass123@aws.pooler.supabase.com:5432/postgres with key AIzaSyD1234567890ABCDEFGHIJKLMN"
        );

        const mapped = mapErrorToApiResponse(leakedError);
        const serialized = JSON.stringify(mapped.body);

        expect(mapped.status).toBe(500);
        expect(serialized).not.toContain("SuperSecretPass123");
        expect(serialized).not.toContain("postgresql://");
        expect(serialized).not.toContain("AIzaSyD");
        expect(serialized).not.toContain("at Object.");
        expect(mapped.body.error.code).toBe("INTERNAL_SERVER_ERROR");
    });

    it("menyensor pola rahasia pada fungsi redactSecrets untuk log server", () => {
        const rawLog =
            "Error hitting postgresql://user:pass123@host:5432/db key=AIzaSyAbCdEfGhIjKlMnOpQrStUvWxYz";
        const safeLog = redactSecrets(rawLog);

        expect(safeLog).toContain("[REDACTED_DB_URL]");
        expect(safeLog).toContain("[REDACTED_GEMINI_KEY]");
        expect(safeLog).not.toContain("pass123");
        expect(safeLog).not.toContain("AIzaSy");
    });

    it("memetakan SyntaxError JSON rusak menjadi HTTP 400 INVALID_JSON", () => {
        const mapped = mapErrorToApiResponse(new SyntaxError("Unexpected token } in JSON"));
        expect(mapped.status).toBe(400);
        expect(mapped.body.error.code).toBe("INVALID_JSON");
    });

    it("memetakan ZodError langsung menjadi HTTP 400 VALIDATION_ERROR dengan detail field", () => {
        let caught: unknown;
        try {
            parseMoodInput({ text: "" });
        } catch (err) {
            caught = err;
        }

        expect(caught).toBeInstanceOf(ZodError);
        const mapped = mapErrorToApiResponse(caught);
        expect(mapped.status).toBe(400);
        expect(mapped.body.error.code).toBe("VALIDATION_ERROR");
        expect(mapped.body.error.details?.[0]?.field).toBe("text");
    });
});