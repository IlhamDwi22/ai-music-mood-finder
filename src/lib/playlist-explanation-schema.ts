import { z } from "zod";
import type { MoodAnalysisResult } from "@/types/mood";
import type { EligibleSong } from "@/lib/catalog-validation";

export const PlaylistExplanationSchema = z.object({
    title: z.string().trim().min(2).max(80),
    description: z.string().trim().min(5).max(240),
    explanations: z.array(z.object({
        songId: z.string().min(1),
        explanation: z.string().trim().min(5).max(240),
    })).min(1).max(12),
});

export type PlaylistExplanation = z.infer<typeof PlaylistExplanationSchema>;

export function createGroundedPlaylistExplanationSchema(songs: EligibleSong[]) {
    const selectedIds = new Set(songs.map((song) => song.id));

    return PlaylistExplanationSchema.superRefine((value, ctx) => {
        const seen = new Set<string>();
        for (const [index, item] of value.explanations.entries()) {
            if (!selectedIds.has(item.songId)) {
                ctx.addIssue({
                    code: "custom",
                    path: ["explanations", index, "songId"],
                    message: "Penjelasan merujuk lagu di luar katalog terpilih.",
                });
            }
            if (seen.has(item.songId)) {
                ctx.addIssue({
                    code: "custom",
                    path: ["explanations", index, "songId"],
                    message: "Setiap lagu hanya boleh memiliki satu penjelasan.",
                });
            }
            seen.add(item.songId);
        }

        for (const song of songs) {
            if (!seen.has(song.id)) {
                ctx.addIssue({
                    code: "custom",
                    path: ["explanations"],
                    message: `Penjelasan untuk lagu ${song.id} belum tersedia.`,
                });
            }
        }
    });
}

export function buildFallbackPlaylistExplanation(
    mood: MoodAnalysisResult,
    songs: EligibleSong[],
): PlaylistExplanation {
    const tags = new Set(mood.moodTags.map((tag) => tag.toLocaleLowerCase("id")));

    return {
        title: `Musik untuk ${mood.targetState}`.slice(0, 80),
        description: `Pilihan musik untuk menemani suasana ${mood.targetState}.`,
        explanations: songs.map((song) => {
            const matchingTags = song.moodTags.filter((tag) => tags.has(tag.toLocaleLowerCase("id")));
            const reason = matchingTags.length > 0
                ? `Tag katalog ${matchingTags.slice(0, 2).join(" dan ")} selaras dengan suasana yang kamu cari.`
                : `Fitur audio katalog lagu ini mendekati target musik untuk suasana ${mood.targetState}.`;

            return { songId: song.id, explanation: reason };
        }),
    };
}
