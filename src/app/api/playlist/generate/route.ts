import { NextResponse } from "next/server";
import { handleApiError, mapErrorToApiResponse } from "@/lib/errors";
import { logOperationalEvent } from "@/lib/logger";
import { enforceIpRateLimit } from "@/lib/rate-limit";
import { generatePlaylist } from "@/services/playlist.service";

export async function POST(request: Request) {
    const startedAt = Date.now();
    try {
        enforceIpRateLimit(request, "playlistGenerate");
        const body: unknown = await request.json();
        const response = await generatePlaylist(body);
        logOperationalEvent("info", "playlist_generate_completed", {
            route: "/api/playlist/generate",
            latencyMs: Date.now() - startedAt,
            source: "backend",
        });
        return NextResponse.json(response, { status: 200 });
    } catch (error) {
        const mapped = mapErrorToApiResponse(error);
        logOperationalEvent(
            mapped.status >= 500 ? "error" : "warn",
            "playlist_generate_failed",
            {
                route: "/api/playlist/generate",
                latencyMs: Date.now() - startedAt,
                status: mapped.status,
                code: mapped.body.error.code,
                category: "request_failed",
            }
        );
        return handleApiError(error, "POST /api/playlist/generate");
    }
}
