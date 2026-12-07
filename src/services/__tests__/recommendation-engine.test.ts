import { describe, it, expect, vi } from "vitest";
import {
    DEFAULT_RECOMMENDATION_CONFIG,
    validateSimilarityWeights,
} from "@/config/recommendation.config";
import {
    mapMoodToMusicTarget,
    mapMoodToMusicTargetWithTrace,
    normalizeBpm,
} from "@/services/mapping.service";
import {
    calculateWeightedEuclideanSimilarity,
    retrieveSimilarSongs,
    scoreAndSelectTopCandidates,
    type CandidateSongInput,
} from "@/services/retrieval.service";
import {
    normalizeArtistKey,
    rankPlaylistCandidates,
} from "@/services/ranking.service";

function makeSyntheticSong(
    overrides: Partial<CandidateSongInput> & { id: string }
): CandidateSongInput {
    return {
        sourceTrackId: `synth:${overrides.id}`,
        title: `Lagu Uji ${overrides.id}`,
        artist: `Artis ${overrides.id}`,
        album: "Album Sintetis",
        durationSeconds: 210,
        releaseYear: 2024,
        energy: 0.5,
        valence: 0.5,
        tempoBpm: 120,
        acousticness: 0.5,
        moodTags: ["santai"],
        genreTags: ["indie"],
        language: "id",
        youtubeVideoId: "dQw4w9WgXcQ",
        youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        youtubeVerified: true,
        sourceName: "synthetic_test_suite",
        sourceUrl: null,
        sourceLicense: "test",
        attribution: null,
        featureMethod: "verified_synthetic",
        featureConfidence: 1,
        catalogStatus: "READY",
        ...overrides,
    };
}

describe("Fitur 4 — Mood-to-Music Mapping Deterministik", () => {
    it("menghasilkan target fitur audio dan label UI identik untuk input yang sama (100% deterministik)", () => {
        const input = {
            valenceTarget: 0.35,
            arousalTarget: -0.6,
            intent: "TRANSFORM" as const,
        };

        const run1 = mapMoodToMusicTargetWithTrace(input);
        const run2 = mapMoodToMusicTargetWithTrace(input);

        expect(run1).toEqual(run2);
        expect(run1.target.energy).toBeGreaterThanOrEqual(0);
        expect(run1.target.energy).toBeLessThanOrEqual(1);
        expect(run1.target.tempoBpm).toBeGreaterThanOrEqual(50);
        expect(run1.target.tempoBpm).toBeLessThanOrEqual(190);
    });

    it("memetakan label manusiawi UI dengan akurat untuk kuadran kelam-pelan, netral, dan hangat-cepat", () => {
        const calmDark = mapMoodToMusicTarget({
            valenceTarget: -0.8,
            arousalTarget: -0.8,
            intent: "ACCOMPANY",
        });
        expect(calmDark.nuanceLabels).toEqual({
            energy: "Rendah",
            tempo: "Pelan",
            atmosphere: "Kelam",
        });

        const neutral = mapMoodToMusicTarget({
            valenceTarget: 0,
            arousalTarget: 0,
            intent: "ACCOMPANY",
        });
        expect(neutral.nuanceLabels).toEqual({
            energy: "Sedang",
            tempo: "Sedang",
            atmosphere: "Netral",
        });

        const brightEnergetic = mapMoodToMusicTarget({
            valenceTarget: 0.8,
            arousalTarget: 0.8,
            intent: "TRANSFORM",
        });
        expect(brightEnergetic.nuanceLabels).toEqual({
            energy: "Tinggi",
            tempo: "Cepat",
            atmosphere: "Hangat",
        });
    });

    it("membedakan nuansa TRANSFORM vs ACCOMPANY pada arousal rendah", () => {
        const accompany = mapMoodToMusicTarget({
            valenceTarget: 0.2,
            arousalTarget: -0.5,
            intent: "ACCOMPANY",
        });
        const transform = mapMoodToMusicTarget({
            valenceTarget: 0.2,
            arousalTarget: -0.5,
            intent: "TRANSFORM",
        });

        expect(transform.energy).toBeLessThan(accompany.energy);
        expect(transform.acousticness).toBeGreaterThan(accompany.acousticness);
    });

    it("menormalisasi BPM dengan batas [50, 190] dan menolak BPM <= 0 atau NaN", () => {
        expect(normalizeBpm(50)).toBe(0);
        expect(normalizeBpm(120)).toBe(0.5);
        expect(normalizeBpm(190)).toBe(1);
        expect(normalizeBpm(240)).toBe(1); // clamping atas
        expect(normalizeBpm(30)).toBe(0);  // clamping bawah
        expect(() => normalizeBpm(0)).toThrow();
        expect(() => normalizeBpm(Number.NaN)).toThrow();
    });
});

describe("Fitur 4 — Weighted Euclidean Retrieval & Anti-Null Guardrail", () => {
    it("menghitung d(s, t) dan skor 1 / (1 + d) secara akurat dan dapat ditelusuri per fitur", () => {
        const equalWeights = {
            energy: 0.25,
            valence: 0.25,
            tempo: 0.25,
            acousticness: 0.25,
        };

        const targetVec = { energy: 0.5, valence: 0.5, tempo: 0.5, acousticness: 0.5 };

        // 1. Kecocokan sempurna -> d = 0, skor = 1.0
        const perfect = calculateWeightedEuclideanSimilarity(
            targetVec,
            targetVec,
            equalWeights
        );
        expect(perfect.distance).toBe(0);
        expect(perfect.similarityScore).toBe(1);

        // 2. Selisih 0.2 di setiap dimensi -> weightedSquaredSum = 4 * 0.25 * 0.04 = 0.04 -> d = 0.2 -> skor = 1 / 1.2
        const shifted = calculateWeightedEuclideanSimilarity(
            { energy: 0.7, valence: 0.7, tempo: 0.7, acousticness: 0.7 },
            targetVec,
            equalWeights
        );
        expect(shifted.distance).toBeCloseTo(0.2, 6);
        expect(shifted.similarityScore).toBeCloseTo(1 / 1.2, 6);

        // Verifikasi jejak rincian per fitur menjumlah tepat ke d^2
        const sumFromBreakdown =
            shifted.features.energy.weightedSquaredDiff +
            shifted.features.valence.weightedSquaredDiff +
            shifted.features.tempo.weightedSquaredDiff +
            shifted.features.acousticness.weightedSquaredDiff;
        expect(sumFromBreakdown).toBeCloseTo(shifted.distance ** 2, 10);
    });

    it("TIDAK PERNAH mengubah fitur null/undefined menjadi 0 meskipun target berada di titik 0", () => {
        const zeroTarget = {
            energy: 0,
            valence: 0,
            tempoBpm: 50, // tempo ternormalisasi = 0
            acousticness: 0,
            nuanceLabels: {
                energy: "Rendah" as const,
                tempo: "Pelan" as const,
                atmosphere: "Kelam" as const,
            },
        };

        const pool: CandidateSongInput[] = [
            // Lagu valid yang agak jauh dari 0 (tetap harus menang karena valid!)
            makeSyntheticSong({
                id: "valid-ready",
                energy: 0.4,
                valence: 0.4,
                tempoBpm: 100,
                acousticness: 0.4,
            }),
            // Jebakan: jika null diubah jadi 0, lagu-lagu ini akan mendapat skor mendekati 1.0!
            makeSyntheticSong({ id: "null-energy", energy: null }),
            makeSyntheticSong({ id: "null-valence", valence: null }),
            makeSyntheticSong({ id: "null-tempo", tempoBpm: null }),
            makeSyntheticSong({ id: "null-acoustic", acousticness: undefined }),
            makeSyntheticSong({ id: "status-candidate", catalogStatus: "CANDIDATE" }),
            makeSyntheticSong({ id: "yt-unverified", youtubeVerified: false }),
        ];

        const result = scoreAndSelectTopCandidates(pool, zeroTarget);

        expect(result.candidates).toHaveLength(1);
        expect(result.candidates[0].song.id).toBe("valid-ready");
        expect(result.excludedIneligibleCount).toBe(6);
    });

    it("mendukung bobot tunable yang mengubah urutan ranking secara deterministik", () => {
        const target = {
            energy: 0.8,
            valence: 0.2,
            tempoBpm: 120,
            acousticness: 0.5,
            nuanceLabels: {
                energy: "Tinggi" as const,
                tempo: "Sedang" as const,
                atmosphere: "Kelam" as const,
            },
        };

        const songCloseOnEnergy = makeSyntheticSong({
            id: "song-energy",
            energy: 0.8, // persis target
            valence: 0.8, // jauh dari target
        });
        const songCloseOnValence = makeSyntheticSong({
            id: "song-valence",
            energy: 0.2, // jauh dari target
            valence: 0.2, // persis target
        });

        const prioritizeEnergy = scoreAndSelectTopCandidates(
            [songCloseOnEnergy, songCloseOnValence],
            target,
            { weights: { energy: 0.85, valence: 0.05, tempo: 0.05, acousticness: 0.05 } }
        );
        expect(prioritizeEnergy.candidates[0].song.id).toBe("song-energy");

        const prioritizeValence = scoreAndSelectTopCandidates(
            [songCloseOnEnergy, songCloseOnValence],
            target,
            { weights: { energy: 0.05, valence: 0.85, tempo: 0.05, acousticness: 0.05 } }
        );
        expect(prioritizeValence.candidates[0].song.id).toBe("song-valence");

        expect(() =>
            validateSimilarityWeights({
                energy: 0,
                valence: 0,
                tempo: 0,
                acousticness: 0,
            })
        ).toThrow();
    });

    it("mengambil kandidat READY dari PostgreSQL lewat mock Prisma dan memotong ke Top-30", async () => {
        const mockSongs = Array.from({ length: 40 }, (_, idx) =>
            makeSyntheticSong({
                id: `song-${String(idx + 1).padStart(2, "0")}`,
                energy: Number(((idx % 10) / 10).toFixed(2)),
                valence: 0.5,
                tempoBpm: 110 + (idx % 15),
                acousticness: 0.4,
            })
        );

        const mockDb = {
            song: {
                findMany: vi.fn().mockResolvedValue(mockSongs),
                count: vi.fn().mockResolvedValue(mockSongs.length),
            },
        };

        const target = mapMoodToMusicTarget({
            valenceTarget: 0.1,
            arousalTarget: 0.1,
            intent: "ACCOMPANY",
        });

        const retrieved = await retrieveSimilarSongs(target, {}, mockDb as never);

        expect(retrieved.totalEvaluated).toBe(40);
        expect(retrieved.candidates).toHaveLength(
            DEFAULT_RECOMMENDATION_CONFIG.retrieval.topKCandidates
        );
        // Pastikan urutan skor selalu menurun (monotonic non-increasing)
        for (let i = 1; i < retrieved.candidates.length; i++) {
            expect(retrieved.candidates[i - 1].similarityScore).toBeGreaterThanOrEqual(
                retrieved.candidates[i].similarityScore
            );
        }
    });
});

describe("Fitur 4 — Ranking & Diversitas Artis (Top-30 -> 12 Lagu, Maks. 2/Artis)", () => {
    it("memilih tepat 12 lagu dari 30 kandidat dan menegakkan maksimal 2 lagu per artis (case-insensitive)", () => {
        const target = {
            energy: 0.5,
            valence: 0.5,
            tempoBpm: 120,
            acousticness: 0.5,
            nuanceLabels: {
                energy: "Sedang" as const,
                tempo: "Sedang" as const,
                atmosphere: "Netral" as const,
            },
        };

        // Buat 30 kandidat sintetis: 6 lagu pertama didominasi variasi penulisan "Hindia",
        // 5 lagu berikutnya oleh "Tulus", sisanya artis beragam.
        const rawPool: CandidateSongInput[] = Array.from({ length: 30 }, (_, idx) => {
            let artist = `Artis Independen ${idx}`;
            if (idx < 6) {
                artist = idx % 2 === 0 ? "Hindia" : "  hindia ";
            } else if (idx < 11) {
                artist = idx % 2 === 0 ? "Tulus" : "TULUS";
            }

            // Semakin kecil idx, semakin dekat ke target (skor lebih tinggi)
            const delta = idx * 0.01;
            return makeSyntheticSong({
                id: `track-${String(idx + 1).padStart(2, "0")}`,
                artist,
                energy: Math.min(0.5 + delta, 1),
                valence: 0.5,
                tempoBpm: 120,
                acousticness: 0.5,
            });
        });

        const retrieved = scoreAndSelectTopCandidates(rawPool, target, { topK: 30 });
        const ranked = rankPlaylistCandidates(retrieved.candidates, {
            playlistSize: 12,
            maxSongsPerArtist: 2,
        });

        expect(ranked.selectedTracks).toHaveLength(12);
        expect(ranked.hasShortfall).toBe(false);

        // Pastikan setiap posisi berurut 1..12
        expect(ranked.selectedTracks.map((t) => t.position)).toEqual([
            1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
        ]);

        // Pastikan TIDAK ADA artis yang muncul lebih dari 2 kali
        for (const count of Object.values(ranked.artistCounts)) {
            expect(count).toBeLessThanOrEqual(2);
        }
        expect(ranked.artistCounts[normalizeArtistKey("Hindia")]).toBe(2);
        expect(ranked.artistCounts[normalizeArtistKey("Tulus")]).toBe(2);

        // 4 lagu Hindia + 3 lagu Tulus yang melampaui kuota harus tercatat di skippedByDiversity
        expect(ranked.skippedByDiversity.length).toBeGreaterThanOrEqual(7);
    });

    it("menandai hasShortfall = true jika katalog eligible belum cukup mencapai 12 lagu", () => {
        const target = {
            energy: 0.5,
            valence: 0.5,
            tempoBpm: 120,
            acousticness: 0.5,
            nuanceLabels: {
                energy: "Sedang" as const,
                tempo: "Sedang" as const,
                atmosphere: "Netral" as const,
            },
        };

        const smallPool = [
            makeSyntheticSong({ id: "s1", artist: "Artis A" }),
            makeSyntheticSong({ id: "s2", artist: "Artis A" }),
            makeSyntheticSong({ id: "s3", artist: "Artis A" }), // harus ditolak (ke-3)
            makeSyntheticSong({ id: "s4", artist: "Artis B" }),
        ];

        const retrieved = scoreAndSelectTopCandidates(smallPool, target);
        const ranked = rankPlaylistCandidates(retrieved.candidates, {
            playlistSize: 12,
            maxSongsPerArtist: 2,
        });

        expect(ranked.selectedTracks).toHaveLength(3);
        expect(ranked.hasShortfall).toBe(true);
    });
});