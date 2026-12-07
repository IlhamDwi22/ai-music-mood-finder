export type MoodIntent = "ACCOMPANY" | "TRANSFORM";
export type PlaylistIntent = MoodIntent;
export type GenerateStatus = "idle" | "processing" | "safety" | "error";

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
 * Bentuk mood untuk komponen UI (kompatibel penuh dengan MoodAnalysisResult maupun mock).
 */
export interface MoodAnalysis {
    schemaVersion?: "1.0";
    currentEmotion: string;
    targetState: string;
    intent: PlaylistIntent;
    valenceCurrent: number;
    arousalCurrent: number;
    valenceTarget: number;
    arousalTarget: number;
    moodTags: string[];
    languageNotes?: string | null;
    riskFlag: boolean;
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
 * View-model panel "Nuansa Musik Pilihan" di Layar 3.
 */
export interface MusicNuance {
    energyLabel: string;
    tempoLabel: string;
    moodLabel: string;
    energyValue: number;
    valenceValue: number;
    tempoBpm: number;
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
 * Respons endpoint POST /api/mood/analyze (data payload di dalam ApiSuccessResponse).
 */
export interface MoodAnalyzeData {
    analysis: MoodAnalysisResult;
    safetyNotice: SafetyNoticePayload | null;
}

/**
 * Item lagu dalam playlist hasil racikan dari backend (terjamin berasal dari katalog READY).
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
 * View-model item lagu di komponen Frontend (TrackList & Music Player).
 */
export interface PlaylistTrack {
    id: string;
    position: number;
    title: string;
    artist: string;
    album?: string | null;
    durationSeconds?: number | null;
    explanation?: string | null;
    youtubeVideoId: string;
    youtubeUrl: string;
    attribution?: string | null;
}

/**
 * Respons utama backend untuk Layar 3 — Hasil Playlist.
 */
export interface GeneratedPlaylistDTO {
    playlistId: string;
    moodSessionId: string;
    title: string;
    description: string;
    mood: MoodAnalysisResult;
    musicTarget: MusicFeatureTarget;
    tracks: PlaylistTrackDTO[];
    safetyNotice?: SafetyNoticePayload | null;
    createdAt: string;
}

/**
 * Response POST /api/playlist/generate & GET /api/playlist/[id].
 * Field playlistId/riskFlag berada di root JSON sesuai kontrak docs/API_CONTRACTS.md.
 */
export interface GeneratedPlaylistResponseDTO extends GeneratedPlaylistDTO {
    riskFlag: boolean;
    safetyNotice: SafetyNoticePayload | null;
}

/**
 * Respons guardrail keselamatan (FR-13): tidak membuat record playlist/lagu saat distres berat.
 */
export interface PlaylistSafetyResponseDTO {
    playlistId: null;
    riskFlag: true;
    mood: MoodAnalysisResult;
    safetyNotice: SafetyNoticePayload;
}

export type PlaylistGenerationResponseDTO =
    | GeneratedPlaylistResponseDTO
    | PlaylistSafetyResponseDTO;

/**
 * View-model playlist di halaman Layar 3 (/playlist/[id]).
 */
export interface PlaylistResult {
    id: string;
    moodSessionId?: string;
    title: string;
    description?: string | null;
    mood: MoodAnalysis;
    nuance: MusicNuance;
    tracks: PlaylistTrack[];
    createdAt: string;
}

/**
 * Ringkasan respons generate playlist untuk flow Layar 1 -> Layar 2 -> Layar 3.
 */
export interface GenerateResponse {
    playlistId: string | null;
    riskFlag: boolean;
    safetyNotice?: SafetyNoticePayload | null;
    moodAnalysis?: MoodAnalysisResult | null;
}
