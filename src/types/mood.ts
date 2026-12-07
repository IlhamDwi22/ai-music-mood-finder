export type PlaylistIntent = "ACCOMPANY" | "TRANSFORM";
export type GenerateStatus = "idle" | "processing" | "safety" | "error";

export interface MoodAnalysis {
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

export interface MusicNuance {
    energyLabel: string;
    tempoLabel: string;
    moodLabel: string;
    energyValue: number;
    valenceValue: number;
    tempoBpm: number;
}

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
}

export interface PlaylistResult {
    id: string;
    title: string;
    description?: string | null;
    mood: MoodAnalysis;
    nuance: MusicNuance;
    tracks: PlaylistTrack[];
    createdAt: string;
}

export interface GenerateResponse {
  playlistId: string;
  riskFlag: boolean;
}