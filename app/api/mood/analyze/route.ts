import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { parseMoodInput } from "@/lib/mood-input-validation";
import { analyzeMood } from "@/services/mood.service";

export async function POST(request: NextRequest) {
    try {
        const body: unknown = await request.json();
        const validatedInput = parseMoodInput(body);

        const result = await analyzeMood(validatedInput.text);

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
        return handleApiError(error, "POST /api/mood/analyze");
    }
}