export type MoodIntent = "ACCOMPANY" | "TRANSFORM";

export type EnergyLevelLabel = "Rendah" | "Sedang" | "Tinggi";
export type TempoLevelLabel = "Pelan" | "Sedang" | "Cepat";
export type ValenceLevelLabel = "Kelam" | "Netral" | "Hangat";

/**
 * Payload input dari Layar 1 — Temukan Mood (maks. 500 karakter).
 */
export interface MoodInputPayload {
    text: string;
}

/**
 * Representasi mood terstruktur hasil analisis Gemini (Tahap 1 Pipeline).
 * Sesuai PRD Bagian 8.3 & tabel MoodSession di Prisma.
 */
export interface MoodAnalysisResult {
    schemaVersion: "1.0";
    currentEmotion: string;
    targetState: string;
    intent: MoodIntent;
    valenceCurrent: number; // -1..1
    arousalCurrent: number; // -1..1
    valenceTarget: number;  // -1..1
    arousalTarget: number;  // -1..1
    moodTags: string[];     // 2..4 tag singkat untuk UI
    languageNotes: string | null;
    riskFlag: boolean;      // pemicu FR-13 (pesan empatik & saran dukungan)
}

/**
 * Target fitur musik deterministik (Tahap 2 Pipeline) + label manusiawi untuk panel UI.
 */
export interface MusicFeatureTarget {
    energy: number;       // 0..1
    valence: number;      // 0..1
    tempoBpm: number;     // BPM target (mis. 60..180)
    acousticness: number; // 0..1
    nuanceLabels: {
        energy: EnergyLevelLabel;
        tempo: TempoLevelLabel;
        atmosphere: ValenceLevelLabel;
    };
}

/**
 * Pesan keselamatan non-medis untuk FR-13 apabila riskFlag === true.
 */
export interface SafetyNoticePayload {
    triggered: true;
    title: string;
    message: string;
    supportNote: string;
}

/**
 * Item lagu dalam playlist hasil racikan (terjamin berasal dari katalog READY).
 */
export interface PlaylistTrackDTO {
    position: number;
    songId: string;
    title: string;
    artist: string;
    album: string | null;
    durationSeconds: number | null;
    youtubeVideoId: string;
    youtubeUrl: string;
    explanation: string;
    attribution: string | null;
}

/**
 * Respons utama untuk Layar 3 — Hasil Playlist.
 */
export interface GeneratedPlaylistDTO {
    playlistId: string;
    moodSessionId: string;
    title: string;
    description: string;
    mood: MoodAnalysisResult;
    musicTarget: MusicFeatureTarget;
    tracks: PlaylistTrackDTO[];
    createdAt: string;
}

/**
 * Response POST playlist. Field playlistId/riskFlag stays at the root to match
 * the frontend's existing generate hook while keeping all shared DTO fields.
 */
export interface GeneratedPlaylistResponseDTO extends GeneratedPlaylistDTO {
    riskFlag: boolean;
    safetyNotice: SafetyNoticePayload | null;
}

/** Risk guardrail response: no playlist or tracks are created for severe distress. */
export interface PlaylistSafetyResponseDTO {
    playlistId: null;
    riskFlag: true;
    mood: MoodAnalysisResult;
    safetyNotice: SafetyNoticePayload;
}

export type PlaylistGenerationResponseDTO =
    | GeneratedPlaylistResponseDTO
    | PlaylistSafetyResponseDTO;
