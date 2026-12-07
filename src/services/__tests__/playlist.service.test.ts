import { describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/errors";
import { mapMoodToMusicTarget } from "@/services/mapping.service";
import { scoreAndSelectTopCandidates } from "@/services/retrieval.service";
import { generatePlaylist, getPlaylistById } from "@/services/playlist.service";
import type { MoodAnalysisResult } from "@/types/mood";
import type { EligibleSong } from "@/lib/catalog-validation";
import type { PlaylistExplanationResult } from "@/services/gemini.service";

const rawText = "Aku capek habis kerja, ingin tenang sore ini.";
const mood: MoodAnalysisResult = {
    schemaVersion: "1.0",
    currentEmotion: "lelah",
    targetState: "tenang",
    intent: "TRANSFORM",
    valenceCurrent: -0.3,
    arousalCurrent: 0.5,
    valenceTarget: 0.3,
    arousalTarget: -0.5,
    moodTags: ["tenang", "sore"],
    languageNotes: null,
    riskFlag: false,
};

const song: EligibleSong = {
    id: "11111111-1111-4111-8111-111111111111",
    sourceTrackId: "fixture-1",
    title: "Track katalog",
    artist: "Artis A",
    album: "Album A",
    durationSeconds: 200,
    releaseYear: 2020,
    energy: 0.4,
    valence: 0.6,
    tempoBpm: 100,
    acousticness: 0.7,
    moodTags: ["tenang"],
    genreTags: ["indie"],
    language: "id",
    youtubeVideoId: "dQw4w9WgXcQ",
    youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    youtubeVerified: true,
    sourceName: "fixture-catalog",
    sourceUrl: null,
    sourceLicense: null,
    attribution: "Catalog Team",
    featureMethod: "fixture",
    featureConfidence: 0.9,
    catalogStatus: "READY",
};

const otherSong: EligibleSong = {
    ...song,
    id: "22222222-2222-4222-8222-222222222222",
    title: "Track kedua",
    artist: "Artis B",
    youtubeVideoId: "M7lc1UVf-VE",
    youtubeUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
};

// In-memory Prisma mock. It records writes only when the mocked callback resolves;
// it does not exercise PostgreSQL or prove real database transaction semantics.
function createDb(options: { failItems?: boolean; songs?: EligibleSong[] } = {}) {
    const committed: {
        sessions: Record<string, unknown>[];
        playlists: Record<string, unknown>[];
        items: Array<{ position: number; songId: string }>;
    } = { sessions: [], playlists: [], items: [] };
    const tx = {
        song: { findMany: vi.fn().mockResolvedValue(options.songs ?? [song, otherSong]) },
        moodSession: { create: vi.fn(async ({ data }) => ({ id: "session-1", ...data })) },
        playlist: {
            create: vi.fn(async ({ data }) => ({ id: "playlist-1", createdAt: new Date("2026-12-07T00:00:00.000Z"), ...data })),
            findUnique: vi.fn(),
        },
        playlistItem: {
            createMany: vi.fn(async ({ data }) => {
                if (options.failItems) throw new Error("injected transaction failure");
                return { count: data.length };
            }),
        },
    };
    const $transaction = vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) => {
        const result = await callback(tx);
        committed.sessions.push(...(tx.moodSession.create.mock.calls.map((call) => call[0].data)));
        committed.playlists.push(...(tx.playlist.create.mock.calls.map((call) => call[0].data)));
        committed.items.push(...(tx.playlistItem.createMany.mock.calls.flatMap((call) => call[0].data)));
        return result;
    });
    return { db: { $transaction, playlist: tx.playlist } as never, tx, committed, $transaction };
}

const analyze = vi.fn(async () => ({ analysis: mood, safetyNotice: null, meta: { source: "gemini" } as never }));

function rankedCandidates(songs: EligibleSong[]) {
    const target = mapMoodToMusicTarget({ valenceTarget: mood.valenceTarget, arousalTarget: mood.arousalTarget, intent: mood.intent });
    return scoreAndSelectTopCandidates(songs, target).candidates;
}

function makeExplanation(songs: EligibleSong[]): PlaylistExplanationResult {
    return {
        explanation: {
            title: "Playlist tenang",
            description: "Pilihan musik dengan nuansa tenang.",
            explanations: songs.map((track) => ({ songId: track.id, explanation: "Tag katalog tenang sesuai target." })),
        },
        source: "fallback",
        attempts: 0,
        latencyMs: 0,
    };
}

describe("Playlist orchestration and persistence (mocked Prisma)", () => {
    it("calls one mocked Prisma transaction for mood, playlist, and ordered tracks without raw text", async () => {
        const selected = [song, otherSong];
        const { db, tx, committed, $transaction } = createDb({ songs: selected });
        const potentiallyEchoedMood = { ...mood, languageNotes: rawText };
        const response = await generatePlaylist({ text: rawText }, {
            db,
            analyzeMood: vi.fn(async () => ({ analysis: potentiallyEchoedMood, safetyNotice: null, meta: { source: "gemini" } as never })) as never,
            retrieveSongs: vi.fn(async () => ({ candidates: rankedCandidates(selected) })) as never,
            explainPlaylist: vi.fn(async (_mood, songs) => makeExplanation(songs)) as never,
        });

        if (!("tracks" in response)) throw new Error("Expected a generated playlist response.");
        expect($transaction).toHaveBeenCalledTimes(1);
        expect(tx.moodSession.create).toHaveBeenCalledTimes(1);
        expect(tx.playlist.create).toHaveBeenCalledTimes(1);
        expect(tx.playlistItem.createMany).toHaveBeenCalledTimes(1);
        expect(response.tracks.map((track) => track.position)).toEqual([1, 2]);
        expect(response.tracks.map((track) => track.songId)).toEqual(selected.map((track) => track.id));
        expect(response.tracks.every((track) => track.youtubeVideoId && track.youtubeUrl)).toBe(true);
        expect(response.tracks[0].attribution).toBe("Catalog Team");
        expect(response.mood.languageNotes).toBeNull();
        expect(committed.sessions[0].languageNotes).toBeNull();
        expect(JSON.stringify(committed.sessions)).not.toContain(rawText);
        expect(committed.items.map((item) => item.position)).toEqual([1, 2]);
    });

    it("models rollback in the mocked transaction when playlist item creation fails", async () => {
        const { db, committed, $transaction } = createDb({ failItems: true, songs: [song] });
        await expect(generatePlaylist({ text: rawText }, {
            db,
            analyzeMood: analyze as never,
            retrieveSongs: vi.fn(async () => ({ candidates: rankedCandidates([song]) })) as never,
            explainPlaylist: vi.fn(async (_mood, songs) => makeExplanation(songs)) as never,
        })).rejects.toThrow("injected transaction failure");
        expect($transaction).toHaveBeenCalledTimes(1);
        expect(committed).toEqual({ sessions: [], playlists: [], items: [] });
    });

    it("returns the safety notice without invoking catalog or persistence for severe distress", async () => {
        const { db, $transaction } = createDb();
        const safetyAnalysis = { ...mood, riskFlag: true };
        const result = await generatePlaylist({ text: rawText }, {
            db,
            analyzeMood: vi.fn(async () => ({
                analysis: safetyAnalysis,
                safetyNotice: { triggered: true, title: "Dukungan", message: "Hubungi orang tepercaya.", supportNote: "Cari dukungan profesional." },
                meta: { source: "safety_guardrail" } as never,
            })) as never,
            retrieveSongs: vi.fn() as never,
        });
        expect(result.riskFlag).toBe(true);
        expect(result.playlistId).toBeNull();
        expect($transaction).not.toHaveBeenCalled();
    });

    it("returns 422 if no eligible catalog songs are available", async () => {
        const { db, $transaction } = createDb();
        await expect(generatePlaylist({ text: rawText }, {
            db,
            analyzeMood: analyze as never,
            retrieveSongs: vi.fn(async () => ({ candidates: [] })) as never,
        })).rejects.toMatchObject({ statusCode: 422 });
        expect($transaction).not.toHaveBeenCalled();
    });

    it("rejects playback URLs that do not match the verified YouTube video ID", async () => {
        const { db, $transaction } = createDb({ songs: [song] });
        const mismatchedSong = { ...song, youtubeUrl: "https://example.org/watch?v=dQw4w9WgXcQ" };
        await expect(generatePlaylist({ text: rawText }, {
            db,
            analyzeMood: analyze as never,
            retrieveSongs: vi.fn(async () => ({ candidates: rankedCandidates([mismatchedSong]) })) as never,
            explainPlaylist: vi.fn(async (_mood, songs) => makeExplanation(songs)) as never,
        })).rejects.toMatchObject({ statusCode: 422 });
        expect($transaction).not.toHaveBeenCalled();
    });

    it("models aborting the mocked transaction if a selected song is no longer eligible", async () => {
        const { db, committed } = createDb({ songs: [] });
        await expect(generatePlaylist({ text: rawText }, {
            db,
            analyzeMood: analyze as never,
            retrieveSongs: vi.fn(async () => ({ candidates: rankedCandidates([song]) })) as never,
            explainPlaylist: vi.fn(async (_mood, songs) => makeExplanation(songs)) as never,
        })).rejects.toMatchObject({ statusCode: 422 });
        expect(committed).toEqual({ sessions: [], playlists: [], items: [] });
    });

    it("loads a playlist from mocked Prisma with verified playback fields in the DTO shape", async () => {
        const { db, tx } = createDb();
        tx.playlist.findUnique.mockResolvedValue({
            id: "playlist-1",
            moodSessionId: "session-1",
            title: "Playlist tenang",
            description: "Pilihan musik dengan nuansa tenang.",
            createdAt: new Date("2026-12-07T00:00:00.000Z"),
            moodSession: {
                ...mood,
                schemaVersion: undefined,
                id: "session-1",
                createdAt: new Date(),
            },
            items: [{ position: 1, explanation: "Tag katalog tenang sesuai target.", song }],
        });
        const result = await getPlaylistById("playlist-1", db);
        expect(result.playlistId).toBe("playlist-1");
        expect(result.tracks[0]).toMatchObject({
            songId: song.id,
            youtubeVideoId: song.youtubeVideoId,
            youtubeUrl: song.youtubeUrl,
            attribution: song.attribution,
        });
    });

    it("returns 404 when a playlist does not exist", async () => {
        const { db, tx } = createDb();
        tx.playlist.findUnique.mockResolvedValue(null);
        await expect(getPlaylistById("missing", db)).rejects.toBeInstanceOf(AppError);
        await expect(getPlaylistById("missing", db)).rejects.toMatchObject({ statusCode: 404 });
    });

    it("does not return a retrieved song with mismatched YouTube URL metadata", async () => {
        const { db, tx } = createDb();
        tx.playlist.findUnique.mockResolvedValue({
            id: "playlist-1",
            moodSessionId: "session-1",
            title: "Playlist tenang",
            description: "Pilihan musik dengan nuansa tenang.",
            createdAt: new Date("2026-12-07T00:00:00.000Z"),
            moodSession: { ...mood, id: "session-1", createdAt: new Date() },
            items: [{ position: 1, explanation: "Alasan katalog.", song: { ...song, youtubeUrl: "https://example.org/watch?v=dQw4w9WgXcQ" } }],
        });
        await expect(getPlaylistById("playlist-1", db)).rejects.toMatchObject({ statusCode: 422 });
    });
});
