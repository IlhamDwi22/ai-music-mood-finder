import { prisma as defaultPrisma } from "@/lib/prisma";
import {
    EligibleSongSchema,
    type EligibleSong,
} from "@/lib/catalog-validation";

export interface CatalogQueryOptions {
    limit?: number;
    offset?: number;
    language?: string;
    moodTag?: string;
    search?: string;
}

export interface EligibleCatalogResult {
    songs: EligibleSong[];
    totalEligibleInDb: number;
    filteredOutByGuard: number;
}

type PrismaLikeClient = Pick<typeof defaultPrisma, "song">;

/**
 * Filter WHERE kanonik untuk pool lagu yang sah masuk rekomendasi.
 */
export function buildEligibleSongWhere(options: CatalogQueryOptions = {}) {
    const where: Record<string, unknown> = {
        catalogStatus: "READY",
        youtubeVerified: true,
        youtubeVideoId: { not: null },
        youtubeUrl: { not: null },
        energy: { not: null, gte: 0, lte: 1 },
        valence: { not: null, gte: 0, lte: 1 },
        acousticness: { not: null, gte: 0, lte: 1 },
        tempoBpm: { not: null, gt: 0 },
    };

    if (options.language) {
        where.language = {
            equals: options.language.trim(),
            mode: "insensitive",
        };
    }

    if (options.moodTag) {
        where.moodTags = {
            has: options.moodTag.trim().toLowerCase(),
        };
    }

    if (options.search) {
        const q = options.search.trim();
        where.OR = [
            { title: { contains: q, mode: "insensitive" } },
            { artist: { contains: q, mode: "insensitive" } },
            { album: { contains: q, mode: "insensitive" } },
        ];
    }

    return where;
}

/**
 * Mengambil kandidat lagu eligible dari PostgreSQL dengan verifikasi runtime Zod.
 * Dependency injection `db` memudahkan unit test tanpa menyentuh DB production.
 */
export async function getEligibleSongs(
    options: CatalogQueryOptions = {},
    db: PrismaLikeClient = defaultPrisma
): Promise<EligibleCatalogResult> {
    const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);
    const offset = Math.max(options.offset ?? 0, 0);
    const where = buildEligibleSongWhere(options);

    const [rows, totalEligibleInDb] = await Promise.all([
        db.song.findMany({
            where: where as never,
            take: limit,
            skip: offset,
            orderBy: [{ artist: "asc" }, { title: "asc" }],
        }),
        db.song.count({ where: where as never }),
    ]);

    const validSongs: EligibleSong[] = [];
    let filteredOutByGuard = 0;

    for (const row of rows) {
        const validated = EligibleSongSchema.safeParse(row);
        if (validated.success) {
            validSongs.push(validated.data);
        } else {
            filteredOutByGuard++;
        }
    }

    return {
        songs: validSongs,
        totalEligibleInDb,
        filteredOutByGuard,
    };
}