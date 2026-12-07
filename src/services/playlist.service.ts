import { prisma as defaultPrisma } from "@/lib/prisma";
import { AppError } from "@/lib/errors";
import { EligibleSongSchema, type EligibleSong } from "@/lib/catalog-validation";
import { buildEligibleSongWhere } from "@/services/catalog.service";
import { MOOD_ANALYSIS_SCHEMA_VERSION, MoodAnalysisSchema, SAFETY_NOTICE_FR13 } from "@/lib/mood-analysis-schema";
import { parseMoodInput } from "@/lib/mood-input-validation";
import { APP_CONFIG } from "@/config/app.config";
import { generatePlaylistExplanation } from "@/services/gemini.service";
import { analyzeMood, type AnalyzeMoodOutput } from "@/services/mood.service";
import { mapMoodToMusicTarget } from "@/services/mapping.service";
import { retrieveSimilarSongs } from "@/services/retrieval.service";
import { rankPlaylistCandidates } from "@/services/ranking.service";
import type { GeneratedPlaylistResponseDTO, PlaylistGenerationResponseDTO } from "@/types/mood";

type PlaylistDatabase = typeof defaultPrisma;

export interface PlaylistServiceDependencies {
    db?: PlaylistDatabase;
    analyzeMood?: typeof analyzeMood;
    retrieveSongs?: typeof retrieveSimilarSongs;
    explainPlaylist?: typeof generatePlaylistExplanation;
}
function toTrack(song: EligibleSong, position: number, explanation: string) {
    return {
        position,
        songId: song.id,
        title: song.title,
        artist: song.artist,
        album: song.album ?? null,
        durationSeconds: song.durationSeconds ?? null,
        youtubeVideoId: song.youtubeVideoId,
        youtubeUrl: song.youtubeUrl,
        explanation,
        attribution: song.attribution ?? null,
    };
}

function toSafetyResponse(moodResult: AnalyzeMoodOutput): PlaylistGenerationResponseDTO {
    return {
        playlistId: null,
        riskFlag: true,
        mood: moodResult.analysis,
        safetyNotice: moodResult.safetyNotice ?? SAFETY_NOTICE_FR13,
    };
}

function hasConsistentVerifiedYoutubeUrl(song: EligibleSong): boolean {
    try {
        const url = new URL(song.youtubeUrl);
        if (url.protocol !== "https:") return false;

        const host = url.hostname.toLowerCase();
        let videoId: string | null = null;
        if (["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"].includes(host)) {
            videoId = url.searchParams.get("v");
            if (!videoId) {
                const segments = url.pathname.split("/").filter(Boolean);
                if (["embed", "shorts", "live"].includes(segments[0] ?? "")) {
                    videoId = segments[1] ?? null;
                }
            }
        } else if (host === "youtu.be") {
            videoId = url.pathname.split("/").filter(Boolean)[0] ?? null;
        } else if (["youtube-nocookie.com", "www.youtube-nocookie.com"].includes(host)) {
            const segments = url.pathname.split("/").filter(Boolean);
            if (segments[0] === "embed") videoId = segments[1] ?? null;
        }

        return videoId === song.youtubeVideoId;
    } catch {
        return false;
    }
}

function requireEligibleSelectedSongs(songs: EligibleSong[]): EligibleSong[] {
    return songs.map((song) => {
        const result = EligibleSongSchema.safeParse(song);
        if (!result.success) {
            throw AppError.unprocessable("Katalog lagu belum memiliki cukup data playback yang terverifikasi.");
        }
        if (!hasConsistentVerifiedYoutubeUrl(result.data)) {
            throw AppError.unprocessable("Metadata YouTube katalog belum cocok dengan ID playback terverifikasi.");
        }
        return result.data;
    });
}

export async function generatePlaylist(
    input: unknown,
    dependencies: PlaylistServiceDependencies = {},
): Promise<PlaylistGenerationResponseDTO> {
    const { text } = parseMoodInput(input);
    const db = dependencies.db ?? defaultPrisma;
    const analyze = dependencies.analyzeMood ?? analyzeMood;
    const retrieve = dependencies.retrieveSongs ?? retrieveSimilarSongs;
    const explain = dependencies.explainPlaylist ?? generatePlaylistExplanation;

    const moodResult = await analyze(text);
    if (moodResult.analysis.riskFlag) {
        return toSafetyResponse(moodResult);
    }

    const musicTarget = mapMoodToMusicTarget({
        valenceTarget: moodResult.analysis.valenceTarget,
        arousalTarget: moodResult.analysis.arousalTarget,
        intent: moodResult.analysis.intent,
    });
    const retrieval = await retrieve(musicTarget, {}, db);
    const ranked = rankPlaylistCandidates(retrieval.candidates, {
        playlistSize: APP_CONFIG.playlistTargetSize,
        maxSongsPerArtist: APP_CONFIG.maxTracksPerArtist,
    });

    if (ranked.selectedTracks.length === 0) {
        throw AppError.unprocessable("Katalog lagu yang memenuhi syarat belum tersedia.");
    }

    const selectedSongs = requireEligibleSelectedSongs(ranked.selectedTracks.map((item) => item.song));
    const explanationResult = await explain(moodResult.analysis, selectedSongs);
    // languageNotes is free-form model output and could echo user text; keep it out of storage.
    const persistedMood = { ...moodResult.analysis, languageNotes: null };
    const explanationBySongId = new Map(
        explanationResult.explanation.explanations.map((entry) => [entry.songId, entry.explanation]),
    );
    // Defend the persistence boundary as well as the Gemini boundary.
    if (selectedSongs.some((song) => !explanationBySongId.has(song.id))) {
        throw AppError.internal("Penjelasan playlist tidak lengkap.");
    }

    const persisted = await db.$transaction(async (tx) => {
        // Re-check eligibility inside the write transaction to close the gap between retrieval and persist.
        const verifiedRows = await tx.song.findMany({
            where: {
                ...buildEligibleSongWhere(),
                id: { in: selectedSongs.map((song) => song.id) },
            } as never,
        });
        const verifiedById = new Map<string, EligibleSong>();
        for (const row of verifiedRows) {
            const parsed = EligibleSongSchema.safeParse(row);
            if (parsed.success && hasConsistentVerifiedYoutubeUrl(parsed.data)) {
                verifiedById.set(parsed.data.id, parsed.data);
            }
        }
        const verifiedSongs = selectedSongs.map((song) => verifiedById.get(song.id));
        if (verifiedSongs.some((song) => !song)) {
            throw AppError.unprocessable("Sebagian lagu tidak lagi memenuhi syarat katalog.");
        }

        const moodSession = await tx.moodSession.create({
            data: {
                currentEmotion: moodResult.analysis.currentEmotion,
                targetState: moodResult.analysis.targetState,
                intent: moodResult.analysis.intent,
                valenceCurrent: moodResult.analysis.valenceCurrent,
                arousalCurrent: moodResult.analysis.arousalCurrent,
                valenceTarget: moodResult.analysis.valenceTarget,
                arousalTarget: moodResult.analysis.arousalTarget,
                moodTags: moodResult.analysis.moodTags,
                languageNotes: persistedMood.languageNotes,
                riskFlag: moodResult.analysis.riskFlag,
            },
        });

        const playlist = await tx.playlist.create({
            data: {
                moodSessionId: moodSession.id,
                title: explanationResult.explanation.title,
                description: explanationResult.explanation.description,
            },
        });

        await tx.playlistItem.createMany({
            data: ranked.selectedTracks.map((item) => ({
                playlistId: playlist.id,
                songId: item.song.id,
                position: item.position,
                explanation: explanationBySongId.get(item.song.id)!,
            })),
        });

        return { moodSession, playlist, verifiedSongs: verifiedSongs as EligibleSong[] };
    });

    const response: GeneratedPlaylistResponseDTO = {
        playlistId: persisted.playlist.id,
        moodSessionId: persisted.moodSession.id,
        title: explanationResult.explanation.title,
        description: explanationResult.explanation.description,
        mood: persistedMood,
        musicTarget,
        tracks: persisted.verifiedSongs.map((song, index) =>
            toTrack(song, ranked.selectedTracks[index].position, explanationBySongId.get(song.id)!),
        ),
        createdAt: persisted.playlist.createdAt.toISOString(),
        riskFlag: false,
        safetyNotice: null,
    };
    return response;
}

export async function getPlaylistById(
    id: string,
    db: PlaylistDatabase = defaultPrisma,
): Promise<GeneratedPlaylistResponseDTO> {
    const playlist = await db.playlist.findUnique({
        where: { id },
        include: {
            moodSession: true,
            items: { orderBy: { position: "asc" }, include: { song: true } },
        },
    });

    if (!playlist) throw AppError.notFound("Playlist tidak ditemukan.");

    const mood = MoodAnalysisSchema.parse({
        schemaVersion: MOOD_ANALYSIS_SCHEMA_VERSION,
        currentEmotion: playlist.moodSession.currentEmotion,
        targetState: playlist.moodSession.targetState,
        intent: playlist.moodSession.intent,
        valenceCurrent: playlist.moodSession.valenceCurrent,
        arousalCurrent: playlist.moodSession.arousalCurrent,
        valenceTarget: playlist.moodSession.valenceTarget,
        arousalTarget: playlist.moodSession.arousalTarget,
        moodTags: playlist.moodSession.moodTags,
        languageNotes: playlist.moodSession.languageNotes,
        riskFlag: playlist.moodSession.riskFlag,
    });
    const tracks = playlist.items.map((item) => {
        const eligible = EligibleSongSchema.safeParse(item.song);
        if (!eligible.success || !hasConsistentVerifiedYoutubeUrl(eligible.data)) {
            throw AppError.unprocessable("Sebagian lagu playlist tidak lagi memenuhi syarat playback.");
        }
        return toTrack(eligible.data, item.position, item.explanation ?? "Dipilih karena fitur audio katalog mendekati target musik playlist.");
    });

    return {
        playlistId: playlist.id,
        moodSessionId: playlist.moodSessionId,
        title: playlist.title,
        description: playlist.description ?? "",
        mood,
        musicTarget: mapMoodToMusicTarget({
            valenceTarget: mood.valenceTarget,
            arousalTarget: mood.arousalTarget,
            intent: mood.intent,
        }),
        tracks,
        createdAt: playlist.createdAt.toISOString(),
        riskFlag: mood.riskFlag,
        safetyNotice: mood.riskFlag ? SAFETY_NOTICE_FR13 : null,
    };
}
