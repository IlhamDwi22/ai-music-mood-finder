import { describe, expect, it, vi } from "vitest";
import { generatePlaylistExplanation, type GeminiClientLike } from "@/services/gemini.service";
import type { EligibleSong } from "@/lib/catalog-validation";
import type { MoodAnalysisResult } from "@/types/mood";

const mood: MoodAnalysisResult = {
    schemaVersion: "1.0",
    currentEmotion: "lelah",
    targetState: "tenang",
    intent: "TRANSFORM",
    valenceCurrent: -0.3,
    arousalCurrent: 0.5,
    valenceTarget: 0.3,
    arousalTarget: -0.5,
    moodTags: ["tenang", "sore"],
    languageNotes: null,
    riskFlag: false,
};

const song: EligibleSong = {
    id: "11111111-1111-4111-8111-111111111111",
    sourceTrackId: null,
    title: "Judul dari katalog",
    artist: "Artis katalog",
    album: null,
    durationSeconds: null,
    releaseYear: null,
    energy: 0.4,
    valence: 0.6,
    tempoBpm: 100,
    acousticness: 0.7,
    moodTags: ["tenang"],
    genreTags: [],
    language: "id",
    youtubeVideoId: "dQw4w9WgXcQ",
    youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    youtubeVerified: true,
    sourceName: "test-catalog",
    sourceUrl: null,
    sourceLicense: null,
    attribution: null,
    featureMethod: "test",
    featureConfidence: null,
    catalogStatus: "READY",
};

function clientWith(text: string): GeminiClientLike {
    return { models: { generateContent: vi.fn().mockResolvedValue({ text }) } };
}

describe("Gemini playlist explanation", () => {
    it("accepts only exact selected catalog IDs and preserves the grounded explanation", async () => {
        const client = clientWith(JSON.stringify({
            title: "Pelan-pelan sore",
            description: "Pilihan untuk menurunkan energi dengan suasana tenang.",
            explanations: [{ songId: song.id, explanation: "Tag katalog tenang selaras dengan target." }],
        }));

        const result = await generatePlaylistExplanation(mood, [song], { client });

        expect(result.source).toBe("gemini");
        expect(result.explanation.explanations.map((item) => item.songId)).toEqual([song.id]);
    });

    it("uses deterministic fallback if Gemini references a song outside the selected catalog", async () => {
        const client = clientWith(JSON.stringify({
            title: "Playlist palsu",
            description: "Deskripsi valid tetapi ID lagu salah.",
            explanations: [{ songId: "outside-catalog", explanation: "Alasan buatan." }],
        }));

        const result = await generatePlaylistExplanation(mood, [song], { client });

        expect(result.source).toBe("fallback");
        expect(result.attempts).toBe(1);
        expect(result.explanation.explanations.map((item) => item.songId)).toEqual([song.id]);
        expect(result.explanation.explanations[0].explanation).toContain("Tag katalog tenang");
    });

    it("uses deterministic fallback when Gemini returns malformed structured output", async () => {
        const result = await generatePlaylistExplanation(mood, [song], {
            client: clientWith("not-json"),
        });
        expect(result.source).toBe("fallback");
        expect(result.fallbackReason).toBeDefined();
        expect(result.explanation.explanations[0].songId).toBe(song.id);
    });
});
