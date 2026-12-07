import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getEligibleSongs } from "@/services/catalog.service";
import { logOperationalEvent } from "@/lib/logger";

const SongsQuerySchema = z.object({
    limit: z.coerce.number().int().min(1).max(200).optional().default(50),
    offset: z.coerce.number().int().min(0).optional().default(0),
    language: z.string().trim().min(1).max(30).optional(),
    moodTag: z.string().trim().min(1).max(50).optional(),
    search: z.string().trim().min(1).max(100).optional(),
});

export async function GET(request: NextRequest) {
    try {
        const searchParams = request.nextUrl.searchParams;
        const parsedQuery = SongsQuerySchema.safeParse({
            limit: searchParams.get("limit") ?? undefined,
            offset: searchParams.get("offset") ?? undefined,
            language: searchParams.get("language") ?? undefined,
            moodTag: searchParams.get("moodTag") ?? undefined,
            search: searchParams.get("search") ?? undefined,
        });

        if (!parsedQuery.success) {
            return NextResponse.json(
                {
                    error: {
                        code: "INVALID_QUERY_PARAMS",
                        message: "Parameter pencarian katalog tidak valid.",
                        details: parsedQuery.error.issues.map((i) => ({
                            field: i.path.join("."),
                            message: i.message,
                        })),
                    },
                },
                { status: 400 }
            );
        }

        const result = await getEligibleSongs(parsedQuery.data);

        return NextResponse.json(
            {
                data: result.songs,
                meta: {
                    returned: result.songs.length,
                    totalEligible: result.totalEligibleInDb,
                    limit: parsedQuery.data.limit,
                    offset: parsedQuery.data.offset,
                },
            },
            { status: 200 }
        );
    } catch {
        logOperationalEvent("error", "catalog_fetch_failed", {
            route: "/api/songs",
            category: "CATALOG_FETCH_ERROR",
        });
        return NextResponse.json(
            {
                error: {
                    code: "CATALOG_FETCH_ERROR",
                    message: "Gagal memuat katalog lagu saat ini. Silakan coba lagi.",
                },
            },
            { status: 500 }
        );
    }
}
