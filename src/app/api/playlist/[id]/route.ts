import { NextRequest, NextResponse } from "next/server";
import { AppError, handleApiError } from "@/lib/errors";
import { getPlaylistById } from "@/services/playlist.service";

interface RouteContext {
    params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
    try {
        const { id } = await context.params;
        const playlist = await getPlaylistById(id);

        if (!playlist) {
            throw AppError.notFound("Playlist yang kamu cari tidak ditemukan.");
        }

        return NextResponse.json(
            {
                ok: true,
                data: playlist,
            },
            { status: 200 }
        );
    } catch (error) {
        return handleApiError(error, "GET /api/playlist/[id]");
    }
}
