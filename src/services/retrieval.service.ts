import {
    resolveRecommendationConfig,
    type BpmNormalizationBounds,
    type RecommendationConfig,
    type SimilarityWeights,
} from "@/config/recommendation.config";
import type { EligibleSong } from "@/lib/catalog-validation";
import { prisma as defaultPrisma } from "@/lib/prisma";
import { getEligibleSongs } from "@/services/catalog.service";
import {
    normalizeBpm,
    targetToNormalizedVector,
    type NormalizedAudioVector,
} from "@/services/mapping.service";
import type { MusicFeatureTarget } from "@/types/mood";

export type AudioFeatureKey = keyof NormalizedAudioVector;

export interface FeatureSimilarityTrace {
    songValue: number;
    targetValue: number;
    diff: number;
    weight: number;
    weightedSquaredDiff: number;
}

export interface SimilarityScoreBreakdown {
    distance: number;
    similarityScore: number;
    weightedSquaredSum: number;
    features: Record<AudioFeatureKey, FeatureSimilarityTrace>;
}

export interface ScoredSongCandidate {
    song: EligibleSong;
    normalizedVector: NormalizedAudioVector;
    distance: number;
    similarityScore: number;
    breakdown: SimilarityScoreBreakdown;
}

export interface RetrievalResult {
    candidates: ScoredSongCandidate[];
    totalEvaluated: number;
    totalEligibleScored: number;
    excludedIneligibleCount: number;
    targetVector: NormalizedAudioVector;
    weightsUsed: SimilarityWeights;
}

export interface RetrievalOptions {
    topK?: number;
    weights?: Partial<SimilarityWeights>;
    bpmBounds?: Partial<BpmNormalizationBounds>;
    language?: string;
    excludeSongIds?: string[];
}

/**
 * Bentuk longgar kandidat lagu mentah agar unit test bisa menguji skenario kotor
 * (mis. fitur bernilai null / undefined / status non-READY) tanpa melewati guard.
 */
export type CandidateSongInput = Partial<
    Omit<EligibleSong, "energy" | "valence" | "tempoBpm" | "acousticness" | "catalogStatus" | "youtubeVerified">
> & {
    id: string;
    title: string;
    artist: string;
    energy: number | null | undefined;
    valence: number | null | undefined;
    tempoBpm: number | null | undefined;
    acousticness: number | null | undefined;
    catalogStatus: string;
    youtubeVerified: boolean;
    youtubeVideoId?: string | null;
    youtubeUrl?: string | null;
};

function isFiniteUnitNumber(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
}

function isFinitePositiveNumber(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/**
 * GUARDRAIL ANTI-NULL:
 * Memastikan lagu benar-benar READY, youtubeVerified=true, dan seluruh fitur numerik valid.
 * Jika ADA SATU SAJA fitur bernilai null/undefined/NaN/di luar rentang, fungsi mengembalikan null
 * sehingga lagu dikeluarkan (TIDAK PERNAH mengubah null menjadi 0).
 */
export function extractVerifiedAudioVector(
    song: CandidateSongInput,
    bounds: BpmNormalizationBounds
): NormalizedAudioVector | null {
    if (song.catalogStatus !== "READY") return null;
    if (song.youtubeVerified !== true) return null;
    if (!song.youtubeVideoId || !song.youtubeUrl) return null;

    if (
        !isFiniteUnitNumber(song.energy) ||
        !isFiniteUnitNumber(song.valence) ||
        !isFiniteUnitNumber(song.acousticness) ||
        !isFinitePositiveNumber(song.tempoBpm)
    ) {
        return null;
    }

    return {
        energy: song.energy,
        valence: song.valence,
        tempo: normalizeBpm(song.tempoBpm, bounds),
        acousticness: song.acousticness,
    };
}

/**
 * Menghitung weighted Euclidean distance d(s, t) dan skor kemiripan 1 / (1 + d)
 * lengkap dengan rincian per fitur agar hasil rekomendasi 100% dapat ditelusuri.
 */
export function calculateWeightedEuclideanSimilarity(
    songVector: NormalizedAudioVector,
    targetVector: NormalizedAudioVector,
    weights: SimilarityWeights
): SimilarityScoreBreakdown {
    const keys: AudioFeatureKey[] = ["energy", "valence", "tempo", "acousticness"];

    let weightedSquaredSum = 0;
    const features = {} as Record<AudioFeatureKey, FeatureSimilarityTrace>;

    for (const key of keys) {
        const songValue = songVector[key];
        const targetValue = targetVector[key];
        const weight = weights[key];
        const diff = songValue - targetValue;
        const weightedSquaredDiff = weight * diff * diff;

        weightedSquaredSum += weightedSquaredDiff;
        features[key] = {
            songValue,
            targetValue,
            diff,
            weight,
            weightedSquaredDiff,
        };
    }

    const distance = Math.sqrt(weightedSquaredSum);
    const similarityScore = 1 / (1 + distance);

    return {
        distance,
        similarityScore,
        weightedSquaredSum,
        features,
    };
}

/**
 * Mesin scoring deterministik murni (tanpa I/O database) untuk dipakai produksi maupun unit test.
 */
export function scoreAndSelectTopCandidates(
    songs: CandidateSongInput[],
    target: MusicFeatureTarget,
    options: RetrievalOptions = {}
): RetrievalResult {
    const config: RecommendationConfig = resolveRecommendationConfig({
        weights: options.weights,
        bpmBounds: options.bpmBounds,
        topKCandidates: options.topK,
    });

    const targetVector = targetToNormalizedVector(target, config.bpmBounds);
    const excludeSet = new Set(options.excludeSongIds ?? []);

    const scored: ScoredSongCandidate[] = [];
    let excludedIneligibleCount = 0;

    for (const song of songs) {
        if (excludeSet.has(song.id)) {
            continue;
        }

        const vector = extractVerifiedAudioVector(song, config.bpmBounds);
        if (!vector) {
            excludedIneligibleCount++;
            continue;
        }

        const breakdown = calculateWeightedEuclideanSimilarity(
            vector,
            targetVector,
            config.weights
        );

        scored.push({
            song: song as EligibleSong,
            normalizedVector: vector,
            distance: breakdown.distance,
            similarityScore: breakdown.similarityScore,
            breakdown,
        });
    }

    // Urutkan deterministik: skor tertinggi -> jarak terkecil -> ID menaik (tie-breaker stabil)
    scored.sort((a, b) => {
        if (b.similarityScore !== a.similarityScore) {
            return b.similarityScore - a.similarityScore;
        }
        if (a.distance !== b.distance) {
            return a.distance - b.distance;
        }
        return a.song.id.localeCompare(b.song.id);
    });

    const topK = Math.max(config.retrieval.topKCandidates, 1);

    return {
        candidates: scored.slice(0, topK),
        totalEvaluated: songs.length,
        totalEligibleScored: scored.length,
        excludedIneligibleCount,
        targetVector,
        weightsUsed: config.weights,
    };
}

type PrismaLikeClient = Pick<typeof defaultPrisma, "song">;

/**
 * Mengambil seluruh kandidat lagu READY dari PostgreSQL (via catalog.service.ts),
 * lalu menghitung skor kemiripan dan mengembalikan Top-K kandidat teratas (default Top-30).
 */
export async function retrieveSimilarSongs(
    target: MusicFeatureTarget,
    options: RetrievalOptions = {},
    db: PrismaLikeClient = defaultPrisma
): Promise<RetrievalResult> {
    const config = resolveRecommendationConfig({
        weights: options.weights,
        bpmBounds: options.bpmBounds,
        topKCandidates: options.topK,
    });

    const batchSize = config.retrieval.catalogBatchSize;
    const maxScan = config.retrieval.maxCatalogScan;

    const eligiblePool: EligibleSong[] = [];
    let offset = 0;

    while (offset < maxScan) {
        const page = await getEligibleSongs(
            {
                limit: batchSize,
                offset,
                language: options.language,
            },
            db
        );

        eligiblePool.push(...page.songs);

        if (
            page.songs.length < batchSize ||
            eligiblePool.length >= page.totalEligibleInDb
        ) {
            break;
        }

        offset += batchSize;
    }

    return scoreAndSelectTopCandidates(eligiblePool, target, options);
}