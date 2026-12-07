import {
    resolveRecommendationConfig,
    type RecommendationConfig,
} from "@/config/recommendation.config";
import type { ScoredSongCandidate } from "@/services/retrieval.service";

export interface RankedTrackCandidate extends ScoredSongCandidate {
    position: number; // Urutan 1-based untuk PlaylistItem
}

export interface SkippedDiversityEntry {
    songId: string;
    artist: string;
    title: string;
    similarityScore: number;
    reason: "MAX_SONGS_PER_ARTIST_REACHED" | "DUPLICATE_SONG_ID";
}

export interface RankedPlaylistResult {
    selectedTracks: RankedTrackCandidate[];
    skippedByDiversity: SkippedDiversityEntry[];
    artistCounts: Record<string, number>;
    requestedSize: number;
    maxSongsPerArtist: number;
    hasShortfall: boolean;
}

export interface RankingOptions {
    playlistSize?: number;
    maxSongsPerArtist?: number;
}

/**
 * Menormalisasi nama artis untuk penghitungan batas diversitas
 * agar "Hindia", "hindia", dan "  Hindia  " dihitung sebagai artis yang sama.
 */
export function normalizeArtistKey(artist: string): string {
    return artist.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Memilih maksimal `playlistSize` (default 12) lagu dari daftar kandidat terurut
 * (mis. Top-30) dengan aturan keras maksimal `maxSongsPerArtist` (default 2) lagu per artis.
 */
export function rankPlaylistCandidates(
    candidates: ScoredSongCandidate[],
    options: RankingOptions = {}
): RankedPlaylistResult {
    const config: RecommendationConfig = resolveRecommendationConfig({
        playlistSize: options.playlistSize,
        maxSongsPerArtist: options.maxSongsPerArtist,
    });

    const playlistSize = Math.max(config.ranking.playlistSize, 1);
    const maxSongsPerArtist = Math.max(config.ranking.maxSongsPerArtist, 1);

    // Pastikan urutan deterministik tetap terjaga meski pemanggil mengirim array belum terurut
    const orderedCandidates = [...candidates].sort((a, b) => {
        if (b.similarityScore !== a.similarityScore) {
            return b.similarityScore - a.similarityScore;
        }
        if (a.distance !== b.distance) {
            return a.distance - b.distance;
        }
        return a.song.id.localeCompare(b.song.id);
    });

    const selectedTracks: RankedTrackCandidate[] = [];
    const skippedByDiversity: SkippedDiversityEntry[] = [];
    const seenSongIds = new Set<string>();
    const artistCounts: Record<string, number> = {};

    for (const candidate of orderedCandidates) {
        if (selectedTracks.length >= playlistSize) {
            break;
        }

        if (seenSongIds.has(candidate.song.id)) {
            skippedByDiversity.push({
                songId: candidate.song.id,
                artist: candidate.song.artist,
                title: candidate.song.title,
                similarityScore: candidate.similarityScore,
                reason: "DUPLICATE_SONG_ID",
            });
            continue;
        }

        const artistKey = normalizeArtistKey(candidate.song.artist);
        const currentArtistCount = artistCounts[artistKey] ?? 0;

        if (currentArtistCount >= maxSongsPerArtist) {
            skippedByDiversity.push({
                songId: candidate.song.id,
                artist: candidate.song.artist,
                title: candidate.song.title,
                similarityScore: candidate.similarityScore,
                reason: "MAX_SONGS_PER_ARTIST_REACHED",
            });
            continue;
        }

        seenSongIds.add(candidate.song.id);
        artistCounts[artistKey] = currentArtistCount + 1;

        selectedTracks.push({
            ...candidate,
            position: selectedTracks.length + 1,
        });
    }

    return {
        selectedTracks,
        skippedByDiversity,
        artistCounts,
        requestedSize: playlistSize,
        maxSongsPerArtist,
        hasShortfall: selectedTracks.length < playlistSize,
    };
}