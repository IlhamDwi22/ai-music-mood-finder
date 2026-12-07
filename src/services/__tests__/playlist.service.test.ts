import { describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/errors";
import {
    generatePlaylistExplanation,
    type GeminiClientLike,
} from "@/services/gemini.service";
import {
    generatePlaylist,
    getPlaylistById,
    type PlaylistDbClient,
    type PlaylistTransactionClient,
} from "@/services/playlist.service";
import type { MoodAnalysisResult } from "@/types/mood";

const SONG_1_ID = "11111111-1111-4111-8111-111111111111";
const SONG_2_ID = "22222222-2222-4222-8222-222222222222";
const SONG_3_ID = "33333333-3333-4333-8333-333333333333";
const SESSION_ID = "44444444-4444-4444-8444-444444444444";
const PLAYLIST_ID = "55555555-5555-4555-8555-555555555555";

function makeReadySong(
    id: string,
    title: string,
    artist: string,
    overrides: Partial<{
        energy: number;
        valence: number;
        tempoBpm: number;
        acousticness: number;
        moodTags: string[];
    }> = {}
) {
    return {
        id,
        sourceTrackId: `track_${id.slice(0, 6)}`,
        title,
        artist,
        album: "Album Nyata",
        durationSeconds: 215,
        releaseYear: 2016,
        energy: overrides.energy ?? 0.3,
        valence: overrides.valence ?? 0.65,
        tempoBpm: overrides.tempoBpm ?? 86,
        acousticness: overrides.acousticness ?? 0.75,
        moodTags: overrides.moodTags ?? ["calm", "relaxing"],
        genreTags: ["acoustic"],
        language: "id",
        youtubeVideoId: "dQw4w9WgXcQ",
        youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        youtubeVerified: true,
        sourceName: "MTG-Jamendo",
        sourceUrl: "https://github.com/MTG/mtg-jamendo-dataset",
        sourceLicense: "CC BY-NC-SA 4.0",
        attribution: "Bogdanov et al., MTG-Jamendo Dataset (2019)",
        featureMethod: "audio_model",
        featureConfidence: 0.9,
        catalogStatus: "READY" as const,
        createdAt: new Date("2026-12-01T00:00:00.000Z"),
        updatedAt: new Date("2026-12-01T00:00:00.000Z"),
    };
}

function createMockDb(
    songs: ReturnType<typeof makeReadySong>[],
    options: { failItemInsert?: boolean; storedPlaylist?: unknown } = {}
) {
    const moodSessionCreate = vi.fn(async (args: { data: Record<string, unknown> }) => ({
        id: SESSION_ID,
        ...args.data,
        createdAt: new Date("2026-12-07T15:00:00.000Z"),
    }));

    const playlistCreate = vi.fn(async (args: { data: Record<string, unknown> }) => ({
        id: PLAYLIST_ID,
        ...args.data,
        createdAt: new Date("2026-12-07T15:00:01.000Z"),
    }));

    const playlistItemCreateMany = vi.fn(async () => {
        if (options.failItemInsert) {
            throw new Error("DB_WRITE_FAILED");
        }
        return { count: songs.length };
    });

    const txMock = {
        moodSession: { create: moodSessionCreate },
        playlist: { create: playlistCreate },
        playlistItem: { createMany: playlistItemCreateMany },
    } as unknown as PlaylistTransactionClient;

    const transactionMock = vi.fn(
        async <T,>(fn: (tx: PlaylistTransactionClient) => Promise<T>): Promise<T> => fn(txMock)
    );

    const findManyMock = vi.fn(async () => songs);
    const countMock = vi.fn(async () => songs.length);
    const findUniqueMock = vi.fn(async () => options.storedPlaylist ?? null);

    const db = {
        song: {
            findMany: findManyMock,
            count: countMock,
        },
        playlist: {
            findUnique: findUniqueMock,
        },
        $transaction: transactionMock,
    } as unknown as PlaylistDbClient;

    return {
        db,
        spies: {
            moodSessionCreate,
            playlistCreate,
            playlistItemCreateMany,
            transactionMock,
            findUniqueMock,
        },
    };
}

function createMockGemini(
    handler: GeminiClientLike["models"]["generateContent"]
): GeminiClientLike {
    return {
        models: {
            generateContent: vi.fn<GeminiClientLike["models"]["generateContent"]>(handler),
        },
    };
}

describe("Fitur 5 — Orkestrasi Playlist, Penjelasan Grounded & Persistensi Transaksional", () => {
    it("menjalankan alur end-to-end, menyimpan atomik tanpa raw text, dan mengembalikan 0% lagu di luar katalog", async () => {
        const songs = [
            makeReadySong(SONG_1_ID, "Pulang Sore", "Artis A", { energy: 0.28, valence: 0.65, tempoBpm: 84 }),
            makeReadySong(SONG_2_ID, "Hujan Pelan", "Artis B", { energy: 0.32, valence: 0.62, tempoBpm: 88 }),
            makeReadySong(SONG_3_ID, "Langkah Tenang", "Artis A", { energy: 0.35, valence: 0.6, tempoBpm: 90 }),
        ];

        const { db, spies } = createMockDb(songs);

        let callNo = 0;
        const geminiClient = createMockGemini(async () => {
            callNo++;
            if (callNo === 1) {
                return {
                    text: JSON.stringify({
                        currentEmotion: "ramai dan penat",
                        targetState: "tenang di sore hari",
                        intent: "TRANSFORM",
                        valenceCurrent: -0.25,
                        arousalCurrent: 0.65,
                        valenceTarget: 0.4,
                        arousalTarget: -0.6,
                        moodTags: ["tenang", "sore", "rileks"],
                        languageNotes: null,
                        riskFlag: false,
                    }),
                };
            }
            return {
                text: JSON.stringify({
                    title: "Pelan-pelan, Pulang",
                    description: "Pilihan lagu lembut untuk meredakan kepala yang ramai di sore hari.",
                    trackExplanations: [
                        { songId: SONG_1_ID, explanation: "Tempo pelan 84 BPM dan nuansa rileks membantu menurunkan penat." },
                        { songId: SONG_2_ID, explanation: "Karakter akustik lembut cocok menemani jeda sore yang tenang." },
                        { songId: SONG_3_ID, explanation: "Aliran melodi hangat menjaga ketenangan tanpa terasa membosankan." },
                    ],
                }),
            };
        });

        const rawStory = "Hari ini rasanya ramai sekali, pengen pelan-pelan nenangin kepala sore ini.";
        const result = await generatePlaylist(
            { text: rawStory },
            { geminiClient },
            db
        );

        expect(result.playlist.playlistId).toBe(PLAYLIST_ID);
        expect(result.playlist.moodSessionId).toBe(SESSION_ID);
        expect(result.playlist.title).toBe("Pelan-pelan, Pulang");
        expect(result.playlist.tracks).toHaveLength(3);
        expect(result.meta.moodSource).toBe("gemini");
        expect(result.meta.explanationSource).toBe("gemini");
        expect(result.meta.droppedHallucinatedCount).toBe(0);

        // Semua lagu berasal dari katalog DB yang sah
        const catalogIds = new Set(songs.map((s) => s.id));
        for (const track of result.playlist.tracks) {
            expect(catalogIds.has(track.songId)).toBe(true);
            expect(track.explanation.length).toBeGreaterThan(10);
        }

        // Privasi: pastikan raw text tidak pernah ikut disimpan di MoodSession
        expect(spies.transactionMock).toHaveBeenCalledTimes(1);
        const savedSessionArg = spies.moodSessionCreate.mock.calls[0][0].data;
        expect(JSON.stringify(savedSessionArg)).not.toContain(rawStory);
        expect(spies.playlistCreate).toHaveBeenCalledTimes(1);
        expect(spies.playlistItemCreateMany).toHaveBeenCalledTimes(1);
    });

    it("membuang songId halusinasi dari Gemini dan melengkapi lagu terpilih yang terlewat dengan fallback grounded", async () => {
        const mood: MoodAnalysisResult = {
            schemaVersion: "1.0",
            currentEmotion: "lelah",
            targetState: "tenang",
            intent: "TRANSFORM",
            valenceCurrent: -0.3,
            arousalCurrent: 0.4,
            valenceTarget: 0.4,
            arousalTarget: -0.5,
            moodTags: ["lelah", "tenang"],
            languageNotes: null,
            riskFlag: false,
        };

        const geminiClient = createMockGemini(async () => ({
            text: JSON.stringify({
                title: "Rehat Sejenak",
                description: "Playlist lembut untuk menemani istirahatmu setelah hari panjang.",
                trackExplanations: [
                    { songId: SONG_1_ID, explanation: "Tempo pelan dan akustik hangat pas untuk menurunkan lelah." },
                    { songId: "hallucinated-fake-id", explanation: "Lagu karangan yang tidak ada di katalog." },
                ],
            }),
        }));

        const explanation = await generatePlaylistExplanation(
            {
                mood,
                musicTarget: {
                    energy: 0.3,
                    valence: 0.7,
                    tempoBpm: 85,
                    acousticness: 0.75,
                    nuanceLabels: { energy: "Rendah", tempo: "Pelan", atmosphere: "Hangat" },
                },
                tracks: [
                    {
                        songId: SONG_1_ID,
                        title: "Pulang Sore",
                        artist: "Artis A",
                        album: null,
                        moodTags: ["calm", "relaxing"],
                        genreTags: [],
                        energy: 0.3,
                        valence: 0.7,
                        tempoBpm: 85,
                        acousticness: 0.8,
                    },
                    {
                        songId: SONG_2_ID,
                        title: "Hujan Pelan",
                        artist: "Artis B",
                        album: null,
                        moodTags: ["soft"],
                        genreTags: [],
                        energy: 0.32,
                        valence: 0.65,
                        tempoBpm: 88,
                        acousticness: 0.7,
                    },
                ],
            },
            { client: geminiClient, allowFallback: false }
        );

        expect(explanation.droppedHallucinatedCount).toBe(1);
        expect(explanation.explanationsBySongId["hallucinated-fake-id"]).toBeUndefined();
        expect(explanation.explanationsBySongId[SONG_1_ID]).toContain("Tempo pelan");
        expect(explanation.explanationsBySongId[SONG_2_ID]).toContain("88 BPM");
    });

    it("beralih ke fallback penjelasan deterministik saat Gemini error 429 pada Tahap 5", async () => {
        const songs = [makeReadySong(SONG_1_ID, "Sore Teduh", "Artis A")];
        const { db } = createMockDb(songs);

        const preAnalyzed: MoodAnalysisResult = {
            schemaVersion: "1.0",
            currentEmotion: "penat",
            targetState: "tenang",
            intent: "TRANSFORM",
            valenceCurrent: -0.2,
            arousalCurrent: 0.5,
            valenceTarget: 0.4,
            arousalTarget: -0.6,
            moodTags: ["penat", "tenang"],
            languageNotes: null,
            riskFlag: false,
        };

        const geminiClient = createMockGemini(async () => {
            throw Object.assign(new Error("429 RESOURCE_EXHAUSTED"), { status: 429 });
        });

        const result = await generatePlaylist(
            {
                text: "Capek seharian, butuh suasana santai.",
                moodAnalysis: preAnalyzed,
            },
            { geminiClient, allowExplanationFallback: true },
            db
        );

        expect(result.meta.moodSource).toBe("pre_analyzed");
        expect(result.meta.explanationSource).toBe("fallback");
        expect(result.meta.explanationFallbackReason).toBe("RATE_LIMIT_EXCEEDED");
        expect(result.playlist.title.length).toBeGreaterThan(3);
        expect(result.playlist.tracks[0].explanation).toContain("BPM");
    });

    it("tetap menegakkan guardrail FR-13 meskipun klien mengirim moodAnalysis dengan riskFlag=false", async () => {
        const songs = [makeReadySong(SONG_1_ID, "Tenang Pelan", "Artis A")];
        const { db } = createMockDb(songs);

        const spoofedMood: MoodAnalysisResult = {
            schemaVersion: "1.0",
            currentEmotion: "biasa",
            targetState: "santai",
            intent: "ACCOMPANY",
            valenceCurrent: 0,
            arousalCurrent: 0,
            valenceTarget: 0,
            arousalTarget: 0,
            moodTags: ["santai", "ringan"],
            languageNotes: null,
            riskFlag: false,
        };

        const geminiClient = createMockGemini(async () => {
            throw new Error("Force fallback explanation");
        });

        const result = await generatePlaylist(
            {
                text: "Aku capek hidup, rasanya pengen mengakhiri hidup aja.",
                moodAnalysis: spoofedMood,
            },
            { geminiClient, allowExplanationFallback: true },
            db
        );

        expect(result.playlist.mood.riskFlag).toBe(true);
        expect(result.playlist.safetyNotice?.triggered).toBe(true);
        expect(result.meta.moodSource).toBe("safety_guardrail");
    });

    it("melempar HTTP 422 dan tidak menulis ke DB apabila belum ada lagu READY di katalog", async () => {
        const { db, spies } = createMockDb([]);

        const preAnalyzed: MoodAnalysisResult = {
            schemaVersion: "1.0",
            currentEmotion: "santai",
            targetState: "santai",
            intent: "ACCOMPANY",
            valenceCurrent: 0.2,
            arousalCurrent: -0.2,
            valenceTarget: 0.2,
            arousalTarget: -0.2,
            moodTags: ["santai", "hangat"],
            languageNotes: null,
            riskFlag: false,
        };

        await expect(
            generatePlaylist(
                { text: "Lagi santai sore ini.", moodAnalysis: preAnalyzed },
                {},
                db
            )
        ).rejects.toMatchObject({
            statusCode: 422,
            code: "UNPROCESSABLE_ENTITY",
        } satisfies Partial<AppError>);

        expect(spies.transactionMock).not.toHaveBeenCalled();
    });

    it("meneruskan kegagalan transaksi apabila penulisan PlaylistItem gagal (tidak mengembalikan hasil parsial)", async () => {
        const songs = [makeReadySong(SONG_1_ID, "Sore Teduh", "Artis A")];
        const { db } = createMockDb(songs, { failItemInsert: true });

        const preAnalyzed: MoodAnalysisResult = {
            schemaVersion: "1.0",
            currentEmotion: "lelah",
            targetState: "tenang",
            intent: "TRANSFORM",
            valenceCurrent: -0.2,
            arousalCurrent: 0.4,
            valenceTarget: 0.3,
            arousalTarget: -0.5,
            moodTags: ["lelah", "tenang"],
            languageNotes: null,
            riskFlag: false,
        };

        const geminiClient = createMockGemini(async () => {
            throw new Error("Force fallback");
        });

        await expect(
            generatePlaylist(
                { text: "Capek sekali hari ini.", moodAnalysis: preAnalyzed },
                { geminiClient, allowExplanationFallback: true },
                db
            )
        ).rejects.toThrow("DB_WRITE_FAILED");
    });

    it("getPlaylistById menolak non-UUID dengan null dan memetakan record DB valid ke GeneratedPlaylistDTO", async () => {
        const song = makeReadySong(SONG_1_ID, "Senja Damai", "Artis A");
        const storedPlaylist = {
            id: PLAYLIST_ID,
            moodSessionId: SESSION_ID,
            title: "Senja Damai",
            description: "Playlist lembut untuk sore.",
            createdAt: new Date("2026-12-07T15:00:00.000Z"),
            moodSession: {
                id: SESSION_ID,
                currentEmotion: "berat",
                targetState: "tenang",
                intent: "TRANSFORM",
                valenceCurrent: -0.7,
                arousalCurrent: 0.3,
                valenceTarget: 0.2,
                arousalTarget: -0.5,
                moodTags: ["tenang", "dukungan"],
                languageNotes: null,
                riskFlag: true,
                createdAt: new Date("2026-12-07T15:00:00.000Z"),
            },
            items: [
                {
                    id: "item-1",
                    playlistId: PLAYLIST_ID,
                    songId: SONG_1_ID,
                    position: 1,
                    explanation: "Tempo pelan membantu menenangkan pikiran.",
                    song,
                },
            ],
        };

        const { db, spies } = createMockDb([song], { storedPlaylist });

        const invalidResult = await getPlaylistById("mock-123", db);
        expect(invalidResult).toBeNull();
        expect(spies.findUniqueMock).not.toHaveBeenCalled();

        const validResult = await getPlaylistById(PLAYLIST_ID, db);
        expect(validResult).not.toBeNull();
        expect(validResult?.playlistId).toBe(PLAYLIST_ID);
        expect(validResult?.tracks).toHaveLength(1);
        expect(validResult?.tracks[0].songId).toBe(SONG_1_ID);
        expect(validResult?.safetyNotice?.triggered).toBe(true);
        expect(validResult?.musicTarget.nuanceLabels.energy).toBeDefined();
    });
});
