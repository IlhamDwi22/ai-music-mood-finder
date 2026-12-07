import type { ApiErrorResponse, ApiResponse } from "@/types/api";
import type {
    GenerateResponse,
    GeneratedPlaylistDTO,
    MoodAnalysisResult,
    MoodAnalyzeData,
    MusicFeatureTarget,
    MusicNuance,
    PlaylistResult,
    PlaylistTrack,
    PlaylistTrackDTO,
    SafetyNoticePayload,
    ValenceLevelLabel,
} from "@/types/mood";

const ATMOSPHERE_DESCRIPTIONS: Record<ValenceLevelLabel, string> = {
    Kelam: "Kelam dan reflektif",
    Netral: "Netral dan seimbang",
    Hangat: "Hangat dan menenangkan",
};

/**
 * Mengonversi target fitur musik deterministik dari mapping.service.ts
 * menjadi view-model MusicNuance untuk panel "Nuansa Musik Pilihan".
 */
export function mapMusicTargetToNuance(target: MusicFeatureTarget): MusicNuance {
    return {
        energyLabel: target.nuanceLabels.energy,
        tempoLabel: target.nuanceLabels.tempo,
        moodLabel: ATMOSPHERE_DESCRIPTIONS[target.nuanceLabels.atmosphere],
        energyValue: target.energy,
        valenceValue: target.valence,
        tempoBpm: target.tempoBpm,
    };
}

/**
 * Mengonversi DTO track backend (songId) menjadi view-model TrackList & PlayerContext (id).
 */
export function mapTrackDtoToTrack(track: PlaylistTrackDTO): PlaylistTrack {
    return {
        id: track.songId,
        position: track.position,
        title: track.title,
        artist: track.artist,
        album: track.album,
        durationSeconds: track.durationSeconds,
        explanation: track.explanation,
        youtubeVideoId: track.youtubeVideoId,
        youtubeUrl: track.youtubeUrl,
        attribution: track.attribution,
    };
}

/**
 * Mengonversi payload GeneratedPlaylistDTO dari backend menjadi PlaylistResult untuk Layar 3.
 */
export function mapGeneratedPlaylistToResult(dto: GeneratedPlaylistDTO): PlaylistResult {
    return {
        id: dto.playlistId,
        moodSessionId: dto.moodSessionId,
        title: dto.title,
        description: dto.description,
        mood: dto.mood,
        nuance: mapMusicTargetToNuance(dto.musicTarget),
        tracks: dto.tracks.map(mapTrackDtoToTrack),
        createdAt: dto.createdAt,
    };
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

/**
 * Mengekstrak pesan error yang aman untuk pengguna dari ApiErrorResponse backend.
 */
export function extractApiErrorMessage(payload: unknown, fallback: string): string {
    if (!isRecord(payload)) return fallback;

    if (payload.ok === false && isRecord(payload.error)) {
        const msg = (payload as unknown as ApiErrorResponse).error.message;
        if (typeof msg === "string" && msg.trim().length > 0) {
            return msg.trim();
        }
    }

    if (isRecord(payload.error) && typeof payload.error.message === "string") {
        const msg = payload.error.message.trim();
        if (msg.length > 0) return msg;
    }

    return fallback;
}

/**
 * Membuka amplop ApiResponse<MoodAnalyzeData> dari POST /api/mood/analyze.
 */
export function unwrapMoodAnalyzeResponse(
    payload: unknown
): { ok: true; data: MoodAnalyzeData } | { ok: false; errorMessage: string } {
    if (isRecord(payload) && payload.ok === true && isRecord(payload.data)) {
        const data = payload.data as unknown as MoodAnalyzeData;
        if (isRecord(data.analysis)) {
            return { ok: true, data };
        }
    }

    return {
        ok: false,
        errorMessage: extractApiErrorMessage(
            payload,
            "Gagal menganalisis suasana hatimu. Silakan coba lagi."
        ),
    };
}

/**
 * Menormalkan respons POST /api/playlist/generate baik dalam bentuk root JSON
 * (PlaylistGenerationResponseDTO: GeneratedPlaylistResponseDTO | PlaylistSafetyResponseDTO)
 * maupun amplop ApiResponse<GeneratedPlaylistDTO>.
 */
export function unwrapGeneratePlaylistResponse(
    payload: unknown,
    analyzedMoodFallback?: MoodAnalysisResult | null,
    analyzedSafetyFallback?: SafetyNoticePayload | null
): { ok: true; data: GenerateResponse } | { ok: false; errorMessage: string } {
    if (!isRecord(payload)) {
        return {
            ok: false,
            errorMessage: "Respons server tidak valid. Silakan coba lagi.",
        };
    }

    if (payload.ok === false) {
        return {
            ok: false,
            errorMessage: extractApiErrorMessage(
                payload,
                "Playlist belum berhasil dibuat. Silakan coba lagi."
            ),
        };
    }

    const inner =
        payload.ok === true && isRecord(payload.data)
            ? payload.data
            : (payload as ApiResponse<unknown> & Record<string, unknown>);

    if (!isRecord(inner)) {
        return {
            ok: false,
            errorMessage: extractApiErrorMessage(
                payload,
                "Playlist belum berhasil dibuat. Silakan coba lagi."
            ),
        };
    }

    const mood = isRecord(inner.mood)
        ? (inner.mood as unknown as MoodAnalysisResult)
        : (analyzedMoodFallback ?? null);
    const riskFlag =
        typeof inner.riskFlag === "boolean"
            ? inner.riskFlag
            : Boolean(mood?.riskFlag);
    const safetyNotice = isRecord(inner.safetyNotice)
        ? (inner.safetyNotice as unknown as SafetyNoticePayload)
        : (analyzedSafetyFallback ?? null);

    // Kasus guardrail keselamatan (PlaylistSafetyResponseDTO): playlistId === null, riskFlag === true
    if (riskFlag && inner.playlistId === null) {
        return {
            ok: true,
            data: {
                playlistId: null,
                riskFlag: true,
                safetyNotice,
                moodAnalysis: mood,
            },
        };
    }

    if (typeof inner.playlistId === "string" && inner.playlistId.trim()) {
        return {
            ok: true,
            data: {
                playlistId: inner.playlistId,
                riskFlag,
                safetyNotice: riskFlag ? safetyNotice : null,
                moodAnalysis: mood,
            },
        };
    }

    return {
        ok: false,
        errorMessage: extractApiErrorMessage(
            payload,
            "Playlist belum berhasil dibuat. Silakan coba lagi."
        ),
    };
}
