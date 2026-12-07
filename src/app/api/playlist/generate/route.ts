import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { generatePlaylist } from "@/services/playlist.service";

export async function POST(request: NextRequest) {
    try {
        const body: unknown = await request.json();
        const result = await generatePlaylist(body);

        return NextResponse.json(
            {
                ok: true,
                data: result.playlist,
                meta: result.meta,
            },
            { status: 201 }
        );
    } catch (error) {
        return handleApiError(error, "POST /api/playlist/generate");
    }
}
