import { NextRequest, NextResponse } from "next/server";
import { handleApiError, mapErrorToApiResponse } from "@/lib/errors";
import { logOperationalEvent } from "@/lib/logger";
import { parseMoodInput } from "@/lib/mood-input-validation";
import { enforceIpRateLimit } from "@/lib/rate-limit";
import { analyzeMood } from "@/services/mood.service";

export async function POST(request: NextRequest) {
    const startedAt = Date.now();
    try {
        enforceIpRateLimit(request, "moodAnalyze");
        const body: unknown = await request.json();
        const validatedInput = parseMoodInput(body);

        const result = await analyzeMood(validatedInput.text);
        logOperationalEvent("info", "mood_analyze_completed", {
            route: "POST /api/mood/analyze",
            latencyMs: result.meta.latencyMs,
            source: result.meta.source,
            fallback: result.meta.source === "fallback",
        });

        return NextResponse.json(
            {
                ok: true,
                data: {
                    analysis: result.analysis,
                    safetyNotice: result.safetyNotice,
                },
                meta: result.meta,
            },
            { status: 200 }
        );
    } catch (error) {
        const mapped = mapErrorToApiResponse(error);
        logOperationalEvent(
            mapped.status >= 500 ? "error" : "warn",
            "mood_analyze_failed",
            {
                route: "POST /api/mood/analyze",
                latencyMs: Date.now() - startedAt,
                status: mapped.status,
                code: mapped.body.error.code,
                category: "request_failed",
            }
        );
        return handleApiError(error, "POST /api/mood/analyze");
    }
}
