import { describe, it, expect, vi } from "vitest";
import {
    RawCatalogRowSchema,
    extractReleaseYear,
    parseNullableNumber,
    resolveCatalogStatus,
    roundDurationSeconds,
} from "@/lib/catalog-validation";
import {
    buildEligibleSongWhere,
    getEligibleSongs,
} from "@/services/catalog.service";

const VALID_READY_SONG = {
    id: "11111111-1111-4111-8111-111111111111",
    sourceTrackId: "indo:hindia-evaluasi",
    title: "Evaluasi",
    artist: "Hindia",
    album: "Menari dengan Bayangan",
    durationSeconds: 194,
    releaseYear: 2019,
    energy: 0.68,
    valence: 0.42,
    tempoBpm: 122,
    acousticness: 0.24,
    moodTags: ["reflektif", "semangat-pelan"],
    genreTags: ["indie-pop"],
    language: "id",
    youtubeVideoId: "dQw4w9WgXcQ",
    youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    youtubeVerified: true,
    sourceName: "indonesian_curated_v1",
    sourceUrl: "https://example.org/catalog",
    sourceLicense: "metadata-only",
    attribution: "Curated Team Catalog",
    featureMethod: "essentia_v2_verified",
    featureConfidence: 0.92,
    catalogStatus: "READY",
};

describe("Catalog Validation & Normalization", () => {
    it("membulatkan durationSeconds dengan akurat dari desimal maupun mm:ss", () => {
        expect(roundDurationSeconds("214.6")).toBe(215);
        expect(roundDurationSeconds("3:35")).toBe(215);
        expect(roundDurationSeconds("")).toBeNull();
    });

    it("mengekstrak releaseYear dari tanggal ISO maupun teks tahun", () => {
        expect(extractReleaseYear("2021-08-17")).toBe(2021);
        expect(extractReleaseYear("2019")).toBe(2019);
        expect(extractReleaseYear("unknown")).toBeNull();
    });

    it("TIDAK PERNAH mengubah fitur kosong atau null menjadi 0", () => {
        expect(parseNullableNumber("")).toBeNull();
        expect(parseNullableNumber("null")).toBeNull();
        expect(parseNullableNumber(undefined)).toBeNull();
        expect(parseNullableNumber("0")).toBe(0);
    });

    it("menurunkan status ke NEEDS_REVIEW jika CSV mengaku READY tapi fitur kurang atau YouTube belum verified", () => {
        const parsed = RawCatalogRowSchema.parse({
            title: "Lagu Belum Lengkap",
            artist: "Artis Uji",
            durationSeconds: "200.4",
            releaseYear: "2023-01-01",
            energy: "0.5",
            valence: "", // kosong -> harus null!
            tempoBpm: "110",
            acousticness: "0.4",
            moodTags: "tenang,sore",
            genreTags: "acoustic",
            youtubeVideoId: "dQw4w9WgXcQ",
            youtubeVerified: "true",
            sourceName: "mtg-jamendo",
            featureMethod: "essentia",
            rawStatus: "READY",
        });

        expect(parsed.valence).toBeNull();
        expect(resolveCatalogStatus(parsed)).toBe("NEEDS_REVIEW");
    });
});

describe("Catalog Service Eligibility Guard (Fitur 1)", () => {
    it("mengirim filter ketat READY, youtubeVerified=true, dan fitur non-null ke Prisma", () => {
        const where = buildEligibleSongWhere({ language: "id", moodTag: "Tenang" });

        expect(where.catalogStatus).toBe("READY");
        expect(where.youtubeVerified).toBe(true);
        expect(where.energy).toEqual({ not: null, gte: 0, lte: 1 });
        expect(where.valence).toEqual({ not: null, gte: 0, lte: 1 });
        expect(where.acousticness).toEqual({ not: null, gte: 0, lte: 1 });
        expect(where.tempoBpm).toEqual({ not: null, gt: 0 });
        expect(where.moodTags).toEqual({ has: "tenang" });
    });

    it("memblokir semua lagu CANDIDATE, NEEDS_REVIEW, REJECTED, unverified YouTube, dan fitur null", async () => {
        const dirtyPool = [
            VALID_READY_SONG,
            { ...VALID_READY_SONG, id: "2", catalogStatus: "CANDIDATE" },
            { ...VALID_READY_SONG, id: "3", catalogStatus: "NEEDS_REVIEW" },
            { ...VALID_READY_SONG, id: "4", catalogStatus: "REJECTED" },
            { ...VALID_READY_SONG, id: "5", energy: null },
            { ...VALID_READY_SONG, id: "6", valence: null },
            { ...VALID_READY_SONG, id: "7", tempoBpm: null },
            { ...VALID_READY_SONG, id: "8", acousticness: null },
            { ...VALID_READY_SONG, id: "9", youtubeVerified: false },
            { ...VALID_READY_SONG, id: "10", youtubeVideoId: "invalid_id" },
            { ...VALID_READY_SONG, id: "11", energy: 1.5 }, // out of range
        ];

        const mockDb = {
            song: {
                findMany: vi.fn().mockResolvedValue(dirtyPool),
                count: vi.fn().mockResolvedValue(1),
            },
        };

        const result = await getEligibleSongs({}, mockDb as never);

        expect(result.songs).toHaveLength(1);
        expect(result.songs[0].id).toBe(VALID_READY_SONG.id);
        expect(result.songs[0].catalogStatus).toBe("READY");
        expect(result.filteredOutByGuard).toBe(10);
    });
});