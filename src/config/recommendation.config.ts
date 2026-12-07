export interface SimilarityWeights {
    energy: number;
    valence: number;
    tempo: number;
    acousticness: number;
}

export interface BpmNormalizationBounds {
    minBpm: number;
    maxBpm: number;
}

export interface NuanceLabelThresholds {
    energy: {
        lowMax: number;    // < 0.38 -> "Rendah"
        mediumMax: number; // < 0.68 -> "Sedang", >= 0.68 -> "Tinggi"
    };
    tempoBpm: {
        slowMax: number;   // < 95 -> "Pelan"
        mediumMax: number; // < 125 -> "Sedang", >= 125 -> "Cepat"
    };
    atmosphere: {
        darkMax: number;    // < 0.38 -> "Kelam"
        neutralMax: number; // < 0.65 -> "Netral", >= 0.65 -> "Hangat"
    };
}

export interface RecommendationConfig {
    weights: SimilarityWeights;
    bpmBounds: BpmNormalizationBounds;
    nuanceThresholds: NuanceLabelThresholds;
    retrieval: {
        topKCandidates: number;    // Top-30 kandidat teratas sesuai PRD
        catalogBatchSize: number;  // Ukuran halaman kueri catalog.service.ts (maks 200)
        maxCatalogScan: number;    // Batas aman pindai pool READY di MVP
    };
    ranking: {
        playlistSize: number;      // 12 lagu per playlist sesuai PRD
        maxSongsPerArtist: number; // Maksimal 2 lagu per artis
    };
}

/**
 * Konfigurasi bawaan Recommendation Engine (MVP).
 * Bobot default menekankan valence & energy karena paling terasa secara emosional,
 * sementara tempo dan acousticness menjaga tekstur musikal tetap selaras.
 */
export const DEFAULT_RECOMMENDATION_CONFIG: RecommendationConfig = {
    weights: {
        energy: 0.3,
        valence: 0.35,
        tempo: 0.2,
        acousticness: 0.15,
    },
    bpmBounds: {
        minBpm: 50,
        maxBpm: 190,
    },
    nuanceThresholds: {
        energy: {
            lowMax: 0.38,
            mediumMax: 0.68,
        },
        tempoBpm: {
            slowMax: 95,
            mediumMax: 125,
        },
        atmosphere: {
            darkMax: 0.38,
            neutralMax: 0.65,
        },
    },
    retrieval: {
        topKCandidates: 30,
        catalogBatchSize: 200,
        maxCatalogScan: 1000,
    },
    ranking: {
        playlistSize: 12,
        maxSongsPerArtist: 2,
    },
};

/**
 * Memvalidasi bobot tunable agar tidak pernah bernilai negatif, NaN, atau berjumlah nol.
 */
export function validateSimilarityWeights(weights: SimilarityWeights): SimilarityWeights {
    const entries = Object.entries(weights) as Array<[keyof SimilarityWeights, number]>;
    let total = 0;

    for (const [key, val] of entries) {
        if (!Number.isFinite(val) || val < 0) {
            throw new Error(`Bobot similarity "${key}" harus berupa angka finit >= 0.`);
        }
        total += val;
    }

    if (total <= 0) {
        throw new Error("Total bobot similarity harus lebih besar dari 0.");
    }

    return weights;
}

/**
 * Menggabungkan override parsial dengan konfigurasi bawaan secara aman.
 */
export function resolveRecommendationConfig(
    overrides?: {
        weights?: Partial<SimilarityWeights>;
        bpmBounds?: Partial<BpmNormalizationBounds>;
        topKCandidates?: number;
        playlistSize?: number;
        maxSongsPerArtist?: number;
    }
): RecommendationConfig {
    const mergedWeights = validateSimilarityWeights({
        ...DEFAULT_RECOMMENDATION_CONFIG.weights,
        ...(overrides?.weights ?? {}),
    });

    const minBpm = overrides?.bpmBounds?.minBpm ?? DEFAULT_RECOMMENDATION_CONFIG.bpmBounds.minBpm;
    const maxBpm = overrides?.bpmBounds?.maxBpm ?? DEFAULT_RECOMMENDATION_CONFIG.bpmBounds.maxBpm;

    if (!Number.isFinite(minBpm) || !Number.isFinite(maxBpm) || maxBpm <= minBpm || minBpm <= 0) {
        throw new Error("Batas normalisasi BPM tidak valid: pastikan 0 < minBpm < maxBpm.");
    }

    return {
        weights: mergedWeights,
        bpmBounds: { minBpm, maxBpm },
        nuanceThresholds: DEFAULT_RECOMMENDATION_CONFIG.nuanceThresholds,
        retrieval: {
            ...DEFAULT_RECOMMENDATION_CONFIG.retrieval,
            topKCandidates:
                overrides?.topKCandidates ?? DEFAULT_RECOMMENDATION_CONFIG.retrieval.topKCandidates,
        },
        ranking: {
            playlistSize:
                overrides?.playlistSize ?? DEFAULT_RECOMMENDATION_CONFIG.ranking.playlistSize,
            maxSongsPerArtist:
                overrides?.maxSongsPerArtist ?? DEFAULT_RECOMMENDATION_CONFIG.ranking.maxSongsPerArtist,
        },
    };
}