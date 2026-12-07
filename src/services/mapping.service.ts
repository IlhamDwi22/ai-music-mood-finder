import {
    DEFAULT_RECOMMENDATION_CONFIG,
    type BpmNormalizationBounds,
    type NuanceLabelThresholds,
    type RecommendationConfig,
} from "@/config/recommendation.config";
import type {
    EnergyLevelLabel,
    MoodIntent,
    MusicFeatureTarget,
    TempoLevelLabel,
    ValenceLevelLabel,
} from "@/types/mood";

export interface MoodTargetInput {
    valenceTarget: number; // -1..1
    arousalTarget: number; // -1..1
    intent: MoodIntent;
}

export interface NormalizedAudioVector {
    energy: number;       // 0..1
    valence: number;      // 0..1
    tempo: number;        // 0..1 (hasil normalisasi BPM)
    acousticness: number; // 0..1
}

export interface MappingRuleTrace {
    clampedValenceTarget: number;
    clampedArousalTarget: number;
    intent: MoodIntent;
    intentEnergyAdjustment: number;
    intentAcousticAdjustment: number;
    tempoNormalized: number;
}

export interface DetailedMusicTargetMapping {
    target: MusicFeatureTarget;
    normalizedVector: NormalizedAudioVector;
    trace: MappingRuleTrace;
}

export function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
}

function round4(value: number): number {
    return Math.round(value * 10_000) / 10_000;
}

/**
 * Mengubah skala [-1, 1] menjadi [0, 1] secara deterministik.
 */
export function scaleMinusOneToUnit(value: number): number {
    const clamped = clamp(value, -1, 1);
    return (clamped + 1) / 2;
}

/**
 * Menormalisasi BPM ke skala [0, 1] berdasarkan rentang [minBpm, maxBpm].
 * GUARDRAIL: Tidak pernah menerima null/undefined/NaN atau nilai <= 0.
 */
export function normalizeBpm(
    bpm: number,
    bounds: BpmNormalizationBounds = DEFAULT_RECOMMENDATION_CONFIG.bpmBounds
): number {
    if (!Number.isFinite(bpm) || bpm <= 0) {
        throw new Error("Nilai BPM harus berupa angka positif yang valid.");
    }
    const normalized = (bpm - bounds.minBpm) / (bounds.maxBpm - bounds.minBpm);
    return round4(clamp(normalized, 0, 1));
}

/**
 * Mengembalikan nilai tempo ternormalisasi [0, 1] menjadi angka BPM bulat.
 */
export function denormalizeBpm(
    normalizedTempo: number,
    bounds: BpmNormalizationBounds = DEFAULT_RECOMMENDATION_CONFIG.bpmBounds
): number {
    const clamped = clamp(normalizedTempo, 0, 1);
    return Math.round(bounds.minBpm + clamped * (bounds.maxBpm - bounds.minBpm));
}

export function deriveNuanceLabels(
    energy: number,
    tempoBpm: number,
    valence: number,
    thresholds: NuanceLabelThresholds = DEFAULT_RECOMMENDATION_CONFIG.nuanceThresholds
): MusicFeatureTarget["nuanceLabels"] {
    const energyLabel: EnergyLevelLabel =
        energy < thresholds.energy.lowMax
            ? "Rendah"
            : energy < thresholds.energy.mediumMax
                ? "Sedang"
                : "Tinggi";

    const tempoLabel: TempoLevelLabel =
        tempoBpm < thresholds.tempoBpm.slowMax
            ? "Pelan"
            : tempoBpm < thresholds.tempoBpm.mediumMax
                ? "Sedang"
                : "Cepat";

    const atmosphereLabel: ValenceLevelLabel =
        valence < thresholds.atmosphere.darkMax
            ? "Kelam"
            : valence < thresholds.atmosphere.neutralMax
                ? "Netral"
                : "Hangat";

    return {
        energy: energyLabel,
        tempo: tempoLabel,
        atmosphere: atmosphereLabel,
    };
}

/**
 * Memetakan (valenceTarget, arousalTarget, intent) menjadi target fitur audio + jejak aturan lengkap.
 */
export function mapMoodToMusicTargetWithTrace(
    input: MoodTargetInput,
    config: RecommendationConfig = DEFAULT_RECOMMENDATION_CONFIG
): DetailedMusicTargetMapping {
    if (
        !Number.isFinite(input.valenceTarget) ||
        !Number.isFinite(input.arousalTarget)
    ) {
        throw new Error(
            "valenceTarget dan arousalTarget harus berupa angka finit yang valid."
        );
    }

    const clampedValence = clamp(input.valenceTarget, -1, 1);
    const clampedArousal = clamp(input.arousalTarget, -1, 1);

    const v01 = scaleMinusOneToUnit(clampedValence);
    const a01 = scaleMinusOneToUnit(clampedArousal);

    // Penyesuaian halus dan deterministik berdasarkan arah intent
    let intentEnergyAdjustment = 0;
    let intentAcousticAdjustment = 0;

    if (input.intent === "TRANSFORM") {
        if (clampedArousal < -0.15) {
            // Ingin menenangkan diri: redam sedikit energi dan tambah kehangatan akustik
            intentEnergyAdjustment = -0.04;
            intentAcousticAdjustment = 0.06;
        } else if (clampedArousal > 0.15) {
            // Ingin bangkit/semangat: tambah sedikit dorongan energi dan kurangi akustik pelan
            intentEnergyAdjustment = 0.04;
            intentAcousticAdjustment = -0.04;
        }
    } else {
        // ACCOMPANY: pada suasana tenang/sendu, beri sentuhan organik akustik yang intim
        if (clampedArousal < -0.15) {
            intentAcousticAdjustment = 0.04;
        }
    }

    const valence = round4(clamp(v01, 0, 1));
    const energy = round4(clamp(0.85 * a01 + 0.15 * v01 + intentEnergyAdjustment, 0, 1));
    const tempoNormalized = round4(clamp(0.8 * a01 + 0.2 * energy, 0, 1));
    const tempoBpm = denormalizeBpm(tempoNormalized, config.bpmBounds);
    const acousticness = round4(
        clamp(1 - (0.75 * a01 + 0.25 * energy) + intentAcousticAdjustment, 0, 1)
    );

    // Pastikan vektor tempo yang dipakai retrieval selaras dengan tempoBpm target
    const canonicalTempoNorm = normalizeBpm(tempoBpm, config.bpmBounds);

    const target: MusicFeatureTarget = {
        energy,
        valence,
        tempoBpm,
        acousticness,
        nuanceLabels: deriveNuanceLabels(
            energy,
            tempoBpm,
            valence,
            config.nuanceThresholds
        ),
    };

    return {
        target,
        normalizedVector: {
            energy,
            valence,
            tempo: canonicalTempoNorm,
            acousticness,
        },
        trace: {
            clampedValenceTarget: clampedValence,
            clampedArousalTarget: clampedArousal,
            intent: input.intent,
            intentEnergyAdjustment,
            intentAcousticAdjustment,
            tempoNormalized: canonicalTempoNorm,
        },
    };
}

/**
 * Fungsi ringkas yang mengembalikan objek MusicFeatureTarget sesuai kontrak API (src/types/mood.ts).
 */
export function mapMoodToMusicTarget(
    input: MoodTargetInput,
    config: RecommendationConfig = DEFAULT_RECOMMENDATION_CONFIG
): MusicFeatureTarget {
    return mapMoodToMusicTargetWithTrace(input, config).target;
}

/**
 * Mengonversi objek MusicFeatureTarget menjadi vektor ternormalisasi [0, 1] untuk mesin retrieval.
 */
export function targetToNormalizedVector(
    target: MusicFeatureTarget,
    bounds: BpmNormalizationBounds = DEFAULT_RECOMMENDATION_CONFIG.bpmBounds
): NormalizedAudioVector {
    return {
        energy: round4(clamp(target.energy, 0, 1)),
        valence: round4(clamp(target.valence, 0, 1)),
        tempo: normalizeBpm(target.tempoBpm, bounds),
        acousticness: round4(clamp(target.acousticness, 0, 1)),
    };
}