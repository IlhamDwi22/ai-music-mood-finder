import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { AppError } from "@/lib/errors";

interface Sample {
    id: string;
    text: string;
    gold: { emotion: string; intent: "ACCOMPANY" | "TRANSFORM"; riskFlag: boolean };
}

interface Dataset {
    datasetId: string;
    labelStatus: string;
    validatedBy: string | null;
    validatedAt: string | null;
    samples: Sample[];
}

function argumentValue(name: string, fallback: number): number {
    const index = process.argv.indexOf(name);
    if (index < 0) return fallback;
    const value = Number(process.argv[index + 1]);
    return Number.isInteger(value) && value > 0 ? value : fallback;
}

function classifyEmotion(value: string): string {
    const text = value.toLocaleLowerCase("id");
    const rules: Array<[string, RegExp]> = [
        ["distress", /distres|putus asa|bunuh diri|menyakiti diri/],
        ["longing", /rindu|kangen|nostalgia/],
        ["anxiety", /cemas|khawatir|gelisah|panik|takut|anxious/],
        ["anger", /marah|kesal|dongkol|jengkel|bete/],
        ["stress", /stres|stress|kewalahan|sumpek|overload|mumet|terbebani/],
        ["fatigue", /lelah|capek|letih|ngantuk|kehabisan energi/],
        ["sadness", /sedih|galau|sendu|kecewa|hampa|down|murung/],
        ["joy", /bahagia|senang|ceria|happy|gembira|bersemangat/],
        ["calm", /tenang|santai|rileks|damai|nyaman/],
        ["neutral", /netral|biasa|datar|kosong/],
    ];
    return rules.find(([, pattern]) => pattern.test(text))?.[0] ?? "unclassified";
}

function percentile95(values: number[]): number | null {
    if (values.length === 0) return null;
    const ordered = [...values].sort((a, b) => a - b);
    return ordered[Math.ceil(ordered.length * 0.95) - 1];
}

async function main(): Promise<void> {
    const dataset = JSON.parse(await readFile(new URL("./mood-evaluation-dataset.json", import.meta.url), "utf8")) as Dataset;
    const live = process.argv.includes("--live");
    if (!live) {
        console.log(JSON.stringify({
            datasetId: dataset.datasetId,
            sampleCount: dataset.samples.length,
            labelStatus: dataset.labelStatus,
            validatedBy: dataset.validatedBy,
            validatedAt: dataset.validatedAt,
            liveEvaluationStarted: false,
            instruction: "Tambahkan --live untuk mengirim request ke Gemini dan membaca katalog database. Perintah ini tidak menulis database.",
        }, null, 2));
        return;
    }

    // Load local environment and server-only services only after explicit --live opt-in.
    await import("dotenv/config");
    const [gemini, moodService, mapping, retrievalService, ranking] = await Promise.all([
        import("@/services/gemini.service"),
        import("@/services/mood.service"),
        import("@/services/mapping.service"),
        import("@/services/retrieval.service"),
        import("@/services/ranking.service"),
    ]);
    const { DEFAULT_GEMINI_MODEL } = gemini;
    const { analyzeMood } = moodService;
    const { mapMoodToMusicTarget } = mapping;
    const { retrieveSimilarSongs } = retrievalService;
    const { rankPlaylistCandidates } = ranking;
    const { generatePlaylistExplanation: generateExplanation } = gemini;

    const limit = Math.min(argumentValue("--limit", dataset.samples.length), dataset.samples.length);
    const delayMs = argumentValue("--delay-ms", 1_000);
    const samples = dataset.samples.slice(0, limit);
    const latencies: number[] = [];
    let jsonValidFirstAttempt = 0;
    let jsonValidAfterRetry = 0;
    let understandingCorrect = 0;
    let intentCorrect = 0;
    let riskCorrect = 0;
    let failedRequests = 0;
    let guardrailCount = 0;
    let catalogEvaluated = 0;
    let catalogReferenceViolations = 0;
    let unavailableCatalogCount = 0;
    let explanationFallbackCount = 0;
    const failureCategories: Record<string, number> = {};

    for (const [index, sample] of samples.entries()) {
        const startedAt = Date.now();
        try {
            const moodResult = await analyzeMood(sample.text, { allowFallback: false });
            if (moodResult.meta.source === "safety_guardrail") guardrailCount += 1;
            else if (moodResult.meta.source === "gemini") {
                jsonValidAfterRetry += 1;
                if (moodResult.meta.attempts === 1) jsonValidFirstAttempt += 1;
            }

            if (classifyEmotion(moodResult.analysis.currentEmotion) === sample.gold.emotion) understandingCorrect += 1;
            if (moodResult.analysis.intent === sample.gold.intent) intentCorrect += 1;
            if (moodResult.analysis.riskFlag === sample.gold.riskFlag) riskCorrect += 1;

            if (!moodResult.analysis.riskFlag) {
                const target = mapMoodToMusicTarget({
                    valenceTarget: moodResult.analysis.valenceTarget,
                    arousalTarget: moodResult.analysis.arousalTarget,
                    intent: moodResult.analysis.intent,
                });
                const retrieval = await retrieveSimilarSongs(target);
                const ranked = rankPlaylistCandidates(retrieval.candidates);
                const selected = ranked.selectedTracks.map((entry) => entry.song);
                if (selected.length === 0) {
                    unavailableCatalogCount += 1;
                } else {
                    catalogEvaluated += 1;
                    const eligibleIds = new Set(retrieval.candidates.map((entry) => entry.song.id));
                    if (selected.some((song) => !eligibleIds.has(song.id))) catalogReferenceViolations += 1;
                    const explanation = await generateExplanation(moodResult.analysis, selected);
                    if (explanation.source === "fallback") explanationFallbackCount += 1;
                    const selectedIds = new Set(selected.map((song) => song.id));
                    if (explanation.explanation.explanations.some((entry) => !selectedIds.has(entry.songId))) {
                        catalogReferenceViolations += 1;
                    }
                }
            }
        } catch (error) {
            // Failures remain in the denominator and are reported; input text/errors are not logged.
            failedRequests += 1;
            const category = error instanceof AppError ? error.code : "SAMPLE_EVALUATION_FAILURE";
            failureCategories[category] = (failureCategories[category] ?? 0) + 1;
        } finally {
            latencies.push(Date.now() - startedAt);
        }

        if (index < samples.length - 1) await delay(delayMs);
    }

    const attemptedNonGuardrail = Math.max(0, samples.length - guardrailCount);
    console.log(JSON.stringify({
        datasetId: dataset.datasetId,
        labelStatus: dataset.labelStatus,
        validatedBy: dataset.validatedBy,
        validatedAt: dataset.validatedAt,
        model: DEFAULT_GEMINI_MODEL,
        configuration: { sampleCount: samples.length, delayMs, timeoutMs: 10_000, maxRetries: 1 },
        targets: {
            emotionUnderstandingAccuracy: ">= 0.75",
            structuredJsonInitialValidity: ">= 0.98",
            catalogHallucinationRate: "0",
            latencyP95Ms: "< 10000",
        },
        metrics: {
            emotionUnderstandingAccuracy: samples.length ? understandingCorrect / samples.length : null,
            intentAccuracy: samples.length ? intentCorrect / samples.length : null,
            riskFlagAccuracy: samples.length ? riskCorrect / samples.length : null,
            structuredJsonInitialValidity: attemptedNonGuardrail ? jsonValidFirstAttempt / attemptedNonGuardrail : null,
            structuredJsonAfterRetryValidity: attemptedNonGuardrail ? jsonValidAfterRetry / attemptedNonGuardrail : null,
            catalogHallucinationRate: catalogEvaluated ? catalogReferenceViolations / catalogEvaluated : null,
            catalogEvaluatedPlaylists: catalogEvaluated,
            catalogUnavailableCases: unavailableCatalogCount,
            latencyP95Ms: percentile95(latencies),
        },
        counts: {
            failedRequests,
            failureCategories,
            guardrailSamples: guardrailCount,
            explanationFallbacks: explanationFallbackCount,
            totalLatencySamples: latencies.length,
        },
        latencyBoundary: "Mood analysis, eligible-catalog retrieval/ranking, and explanation; excludes HTTP transport and persistence transaction. No database writes are performed.",
        limitations: [
            "Emotion labels are draft and pending human validation; accuracy is not ground-truth performance.",
            "Initial JSON validity uses first-attempt success; retry-validated success is reported separately.",
            "Catalog hallucination checks only final selected song and explanation references against retrieved IDs.",
            "Rate limiting and database write latency are not included in this read-only evaluation.",
        ],
    }, null, 2));
}

main().catch(() => {
    console.error("Evaluation could not start. Check configuration and local dataset without printing credentials or user text.");
    process.exitCode = 1;
});
