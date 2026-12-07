import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { getPlaylistById } from "@/services/playlist.service";

const PlaylistIdSchema = z.string().uuid();

export async function GET(
    _request: Request,
    context: { params: Promise<{ id: string }> },
) {
    try {
        const { id } = await context.params;
        const playlistId = PlaylistIdSchema.parse(id);
        const response = await getPlaylistById(playlistId);
        return NextResponse.json(response, { status: 200 });
    } catch (error) {
        return handleApiError(error, "GET /api/playlist/[id]");
    }
}
