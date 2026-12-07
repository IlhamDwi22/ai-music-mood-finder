import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const OfflineMoodDraftSchema = z.object({
    moodTags: z
        .array(z.string().min(2).max(30))
        .min(2)
        .max(5)
        .describe("2-5 tag suasana singkat berbahasa Indonesia atau Inggris (huruf kecil)"),
    language: z
        .enum(["id", "en", "mixed", "instrumental", "other"])
        .describe("Bahasa utama lagu berdasarkan metadata yang diberikan"),
    confidence: z
        .number()
        .min(0)
        .max(1)
        .describe("Tingkat keyakinan anotasi 0..1; rendahkan jika lagu kurang dikenal"),
    needsHumanReviewReason: z
        .string()
        .describe("Catatan singkat mengapa sampel ini perlu verifikasi manual"),
});

type OfflineMoodDraft = z.infer<typeof OfflineMoodDraftSchema>;

const SYSTEM_INSTRUCTION = `
Kamu adalah asisten kurasi metadata musik offline untuk AI Music Mood Finder.
ATURAN KERAS:
1. Kamu HANYA boleh menyarankan moodTags, language, confidence, dan catatan tinjauan manusia berdasarkan metadata lagu yang diberikan.
2. DILARANG mengarang judul lagu baru, dilarang menebak link YouTube, dan dilarang mengarang fitur audio numerik (BPM, energy, valence, acousticness).
3. Jika kamu tidak yakin mengenal lagu tersebut, turunkan nilai confidence (< 0.5) dan jelaskan secara jujur pada needsHumanReviewReason.
4. Keluarkan HANYA JSON valid sesuai skema.
`.trim();

function sleep(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateMoodDraft(
    ai: GoogleGenAI,
    song: { title: string; artist: string; album: string | null; genreTags: string[] }
): Promise<OfflineMoodDraft> {
    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";

    const userPayload = JSON.stringify({
        title: song.title,
        artist: song.artist,
        album: song.album,
        existingGenreTags: song.genreTags,
    });

    const response = await ai.models.generateContent({
        model,
        contents: `Beri draf anotasi tag mood untuk metadata lagu berikut:\n${userPayload}`,
        config: {
            systemInstruction: SYSTEM_INSTRUCTION,
            temperature: 0.2,
            responseMimeType: "application/json",
            responseJsonSchema: z.toJSONSchema(OfflineMoodDraftSchema),
        },
    });

    const rawText = response.text;
    if (!rawText) {
        throw new Error("Respons teks Gemini kosong");
    }

    return OfflineMoodDraftSchema.parse(JSON.parse(rawText));
}

async function main() {
    const apiKey = process.env.GEMINI_API_KEY;
    const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;

    if (!apiKey) throw new Error("GEMINI_API_KEY wajib diisi di .env");
    if (!connectionString) throw new Error("DIRECT_URL/DATABASE_URL wajib diisi di .env");

    const limitArg = process.argv.find((a) => a.startsWith("--limit="));
    const limit = limitArg ? Number(limitArg.slice("--limit=".length)) : 10;

    const ai = new GoogleGenAI({ apiKey });
    const prisma = new PrismaClient({
        adapter: new PrismaPg({ connectionString }),
    });

    const outPath = path.resolve("data/ai_mood_tag_drafts.csv");
    const lines: string[] = [
        "songId,title,artist,suggestedMoodTags,suggestedLanguage,confidence,humanValidated,reviewNote",
    ];

    try {
        // Ambil lagu yang belum punya moodTags dan bukan REJECTED
        const candidates = await prisma.song.findMany({
            where: {
                catalogStatus: { in: ["CANDIDATE", "NEEDS_REVIEW"] },
                moodTags: { isEmpty: true },
            },
            take: limit,
            select: {
                id: true,
                title: true,
                artist: true,
                album: true,
                genreTags: true,
            },
        });

        console.log(`🤖 Memproses ${candidates.length} lagu untuk draf tag mood offline...`);

        for (const song of candidates) {
            try {
                const draft = await generateMoodDraft(ai, song);
                const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;

                lines.push(
                    [
                        esc(song.id),
                        esc(song.title),
                        esc(song.artist),
                        esc(draft.moodTags.join(";")),
                        esc(draft.language),
                        draft.confidence.toFixed(2),
                        "false",
                        esc(draft.needsHumanReviewReason),
                    ].join(",")
                );

                console.log(`  ✅ ${song.artist} - ${song.title} -> [${draft.moodTags.join(", ")}]`);
            } catch (err) {
                console.warn(
                    `  ⚠️ Gagal anotasi "${song.title}":`,
                    err instanceof Error ? err.message : err
                );
            }

            // Jeda aman agar ramah rate-limit paket gratis Gemini
            await sleep(1200);
        }

        fs.mkdirSync(path.dirname(outPath), { recursive: true });
        fs.writeFileSync(outPath, lines.join("\n"), "utf-8");
        console.log(`\n📄 Draf tersimpan di ${outPath}.`);
        console.log("🛡️ WAJIB: Validasi manual minimal 10-20% sampel sebelum diimpor ke database!");
    } finally {
        await prisma.$disconnect();
    }
}

main().catch((err) => {
    console.error("❌ Enrich AI gagal:", err instanceof Error ? err.message : err);
    process.exit(1);
});