import { z } from "zod";
import { AppError } from "@/lib/errors";
import {
    MoodAnalysisSchema,
    SAFETY_NOTICE_FR13,
    hasSevereDistressSignal,
} from "@/lib/mood-analysis-schema";
import { MoodTextSchema } from "@/lib/mood-input-validation";
import { prisma as defaultPrisma } from "@/lib/prisma";
import {
    generatePlaylistExplanation,
    type GeminiClientLike,
} from "@/services/gemini.service";
import { mapMoodToMusicTarget } from "@/services/mapping.service";
import { analyzeMood } from "@/services/mood.service";
import { rankPlaylistCandidates } from "@/services/ranking.service";
import { retrieveSimilarSongs } from "@/services/retrieval.service";
import type {
    GeneratedPlaylistDTO,
    MoodAnalysisResult,
    PlaylistTrackDTO,
    SafetyNoticePayload,
} from "@/types/mood";

const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const GeneratePlaylistRequestSchema = z.object({
    text: MoodTextSchema,
    moodAnalysis: MoodAnalysisSchema.optional(),
    playlistSize: z.number().int().min(1).max(20).optional(),
    language: z.string().trim().min(1).max(30).optional(),
    excludeSongIds: z.array(z.string().uuid()).max(50).optional(),
});

export type ValidatedGeneratePlaylistRequest = z.infer<
    typeof GeneratePlaylistRequestSchema
>;

export interface PlaylistTransactionClient {
    moodSession: Pick<typeof defaultPrisma.moodSession, "create">;
    playlist: Pick<typeof defaultPrisma.playlist, "create">;
    playlistItem: Pick<typeof defaultPrisma.playlistItem, "createMany">;
}

export interface PlaylistDbClient {
    song: typeof defaultPrisma.song;
    playlist: Pick<typeof defaultPrisma.playlist, "findUnique">;
    $transaction: <T>(fn: (tx: PlaylistTransactionClient) => Promise<T>) => Promise<T>;
}

export interface GeneratePlaylistMeta {
    moodSource: "gemini" | "fallback" | "safety_guardrail" | "pre_analyzed";
    explanationSource: "gemini" | "fallback";
    explanationFallbackReason?: string;
    droppedHallucinatedCount: number;
    totalEvaluatedSongs: number;
    candidateCount: number;
    selectedCount: number;
    hasShortfall: boolean;
    latencyMs: number;
}

export interface GeneratePlaylistOutput {
    playlist: GeneratedPlaylistDTO;
    meta: GeneratePlaylistMeta;
}

export interface GeneratePlaylistOptions {
    geminiClient?: GeminiClientLike;
    allowMoodFallback?: boolean;
    allowExplanationFallback?: boolean;
    timeoutMs?: number;
    topK?: number;
    maxSongsPerArtist?: number;
}

export function isValidPlaylistId(id: string): boolean {
    return UUID_RE.test(id.trim());
}

/**
 * Orkestrasi end-to-end Fitur 5:
 * 1. Validasi input & resolusi analisis mood (atau pakai moodAnalysis tervalidasi dari Layar 2)
 * 2. Pemetaan deterministik mood -> target fitur audio
 * 3. Retrieval lagu READY dari PostgreSQL & ranking dengan batas diversitas artis
 * 4. Penjelasan playlist & per-lagu grounded via Gemini (dengan fallback deterministik)
 * 5. Persistensi transaksional atomik (MoodSession, Playlist, PlaylistItem) TANPA raw text
 */
export async function generatePlaylist(
    rawInput: unknown,
    options: GeneratePlaylistOptions = {},
    db: PlaylistDbClient = defaultPrisma
): Promise<GeneratePlaylistOutput> {
    const startedAt = Date.now();
    const validated = GeneratePlaylistRequestSchema.parse(rawInput);

    // Tahap 1: Analisis mood + penegakan guardrail keselamatan FR-13
    let mood: MoodAnalysisResult;
    let safetyNotice: SafetyNoticePayload | null;
    let moodSource: GeneratePlaylistMeta["moodSource"];

    if (validated.moodAnalysis) {
        const deterministicDistress = hasSevereDistressSignal(validated.text);
        const enforcedRiskFlag =
            validated.moodAnalysis.riskFlag || deterministicDistress;

        mood = {
            ...validated.moodAnalysis,
            riskFlag: enforcedRiskFlag,
        };
        safetyNotice = enforcedRiskFlag ? SAFETY_NOTICE_FR13 : null;
        moodSource = deterministicDistress && !validated.moodAnalysis.riskFlag
            ? "safety_guardrail"
            : "pre_analyzed";
    } else {
        const moodOutput = await analyzeMood(validated.text, {
            geminiClient: options.geminiClient,
            allowFallback: options.allowMoodFallback ?? true,
            timeoutMs: options.timeoutMs,
        });
        mood = moodOutput.analysis;
        safetyNotice = moodOutput.safetyNotice;
        moodSource = moodOutput.meta.source;
    }

    // Tahap 2: Pemetaan deterministik target mood -> fitur musik
    const musicTarget = mapMoodToMusicTarget({
        valenceTarget: mood.valenceTarget,
        arousalTarget: mood.arousalTarget,
        intent: mood.intent,
    });

    // Tahap 3 & 4: Retrieval kandidat READY dari PostgreSQL & ranking diversitas artis
    const retrieval = await retrieveSimilarSongs(
        musicTarget,
        {
            topK: options.topK,
            language: validated.language,
            excludeSongIds: validated.excludeSongIds,
        },
        db
    );

    const ranked = rankPlaylistCandidates(retrieval.candidates, {
        playlistSize: validated.playlistSize,
        maxSongsPerArtist: options.maxSongsPerArtist,
    });

    if (ranked.selectedTracks.length === 0) {
        throw AppError.unprocessable(
            "Belum ada lagu siap putar (READY) di katalog yang dapat diracik menjadi playlist saat ini."
        );
    }

    // Tahap 5: Penjelasan & penamaan playlist 100% grounded pada lagu terpilih
    const explanationResult = await generatePlaylistExplanation(
        {
            mood,
            musicTarget,
            tracks: ranked.selectedTracks.map((item) => ({
                songId: item.song.id,
                title: item.song.title,
                artist: item.song.artist,
                album: item.song.album ?? null,
                moodTags: item.song.moodTags,
                genreTags: item.song.genreTags,
                energy: item.song.energy,
                valence: item.song.valence,
                tempoBpm: item.song.tempoBpm,
                acousticness: item.song.acousticness,
            })),
        },
        {
            client: options.geminiClient,
            allowFallback: options.allowExplanationFallback ?? true,
            timeoutMs: options.timeoutMs,
        }
    );

    // Tahap 6: Persistensi atomik (MoodSession -> Playlist -> PlaylistItem)
    // PRIVASI: Teks mentah curhatan pengguna TIDAK pernah disimpan ke database.
    const persisted = await db.$transaction(async (tx) => {
        const moodSession = await tx.moodSession.create({
            data: {
                currentEmotion: mood.currentEmotion,
                targetState: mood.targetState,
                intent: mood.intent,
                valenceCurrent: mood.valenceCurrent,
                arousalCurrent: mood.arousalCurrent,
                valenceTarget: mood.valenceTarget,
                arousalTarget: mood.arousalTarget,
                moodTags: mood.moodTags,
                languageNotes: mood.languageNotes,
                riskFlag: mood.riskFlag,
            },
        });

        const playlist = await tx.playlist.create({
            data: {
                moodSessionId: moodSession.id,
                title: explanationResult.title,
                description: explanationResult.description,
            },
        });

        await tx.playlistItem.createMany({
            data: ranked.selectedTracks.map((item) => ({
                playlistId: playlist.id,
                songId: item.song.id,
                position: item.position,
                explanation: explanationResult.explanationsBySongId[item.song.id] ?? null,
            })),
        });

        return {
            moodSessionId: moodSession.id,
            playlistId: playlist.id,
            createdAt: playlist.createdAt,
        };
    });

    const tracks: PlaylistTrackDTO[] = ranked.selectedTracks.map((item) => ({
        position: item.position,
        songId: item.song.id,
        title: item.song.title,
        artist: item.song.artist,
        album: item.song.album ?? null,
        durationSeconds: item.song.durationSeconds ?? null,
        youtubeVideoId: item.song.youtubeVideoId,
        youtubeUrl: item.song.youtubeUrl,
        explanation: explanationResult.explanationsBySongId[item.song.id] ?? "",
        attribution: item.song.attribution ?? null,
    }));

    const playlistDto: GeneratedPlaylistDTO = {
        playlistId: persisted.playlistId,
        moodSessionId: persisted.moodSessionId,
        title: explanationResult.title,
        description: explanationResult.description,
        mood,
        musicTarget,
        tracks,
        safetyNotice,
        createdAt: persisted.createdAt.toISOString(),
    };

    return {
        playlist: playlistDto,
        meta: {
            moodSource,
            explanationSource: explanationResult.source,
            ...(explanationResult.fallbackReason
                ? { explanationFallbackReason: explanationResult.fallbackReason }
                : {}),
            droppedHallucinatedCount: explanationResult.droppedHallucinatedCount,
            totalEvaluatedSongs: retrieval.totalEvaluated,
            candidateCount: retrieval.candidates.length,
            selectedCount: tracks.length,
            hasShortfall: ranked.hasShortfall,
            latencyMs: Date.now() - startedAt,
        },
    };
}

/**
 * Mengambil detail playlist tersimpan beserta mood session, nuansa musik target,
 * dan daftar lagu terurut berdasarkan posisi.
 */
export async function getPlaylistById(
    id: string,
    db: Pick<PlaylistDbClient, "playlist"> = defaultPrisma
): Promise<GeneratedPlaylistDTO | null> {
    const normalizedId = id.trim();
    if (!isValidPlaylistId(normalizedId)) {
        return null;
    }

    const record = await db.playlist.findUnique({
        where: { id: normalizedId },
        include: {
            moodSession: true,
            items: {
                orderBy: { position: "asc" },
                include: { song: true },
            },
        },
    });

    if (!record) {
        return null;
    }

    const mood: MoodAnalysisResult = {
        schemaVersion: "1.0",
        currentEmotion: record.moodSession.currentEmotion,
        targetState: record.moodSession.targetState,
        intent: record.moodSession.intent,
        valenceCurrent: record.moodSession.valenceCurrent,
        arousalCurrent: record.moodSession.arousalCurrent,
        valenceTarget: record.moodSession.valenceTarget,
        arousalTarget: record.moodSession.arousalTarget,
        moodTags: record.moodSession.moodTags,
        languageNotes: record.moodSession.languageNotes,
        riskFlag: record.moodSession.riskFlag,
    };

    const musicTarget = mapMoodToMusicTarget({
        valenceTarget: mood.valenceTarget,
        arousalTarget: mood.arousalTarget,
        intent: mood.intent,
    });

    const tracks: PlaylistTrackDTO[] = record.items.map((item) => ({
        position: item.position,
        songId: item.song.id,
        title: item.song.title,
        artist: item.song.artist,
        album: item.song.album,
        durationSeconds: item.song.durationSeconds,
        youtubeVideoId: item.song.youtubeVideoId ?? "",
        youtubeUrl: item.song.youtubeUrl ?? "",
        explanation: item.explanation ?? "",
        attribution: item.song.attribution,
    }));

    return {
        playlistId: record.id,
        moodSessionId: record.moodSessionId,
        title: record.title,
        description: record.description ?? "",
        mood,
        musicTarget,
        tracks,
        safetyNotice: mood.riskFlag ? SAFETY_NOTICE_FR13 : null,
        createdAt: record.createdAt.toISOString(),
    };
}
