import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import {
    RawCatalogRowSchema,
    extractYoutubeVideoId,
    parseBooleanStrict,
    resolveCatalogStatus,
    type CatalogStatusType,
} from "../src/lib/catalog-validation";

/**
 * Parser CSV standar RFC-4180 tanpa dependensi eksternal
 * (aman untuk koma di dalam tanda kutip pada judul/artis/tag).
 */
function parseCsv(content: string): Record<string, string>[] {
    const rows: string[][] = [];
    let currentRow: string[] = [];
    let currentField = "";
    let inQuotes = false;

    const clean = content.replace(/^\uFEFF/, ""); // hapus BOM Windows

    for (let i = 0; i < clean.length; i++) {
        const char = clean[i];
        const nextChar = clean[i + 1];

        if (inQuotes) {
            if (char === '"' && nextChar === '"') {
                currentField += '"';
                i++;
            } else if (char === '"') {
                inQuotes = false;
            } else {
                currentField += char;
            }
        } else {
            if (char === '"') {
                inQuotes = true;
            } else if (char === ",") {
                currentRow.push(currentField);
                currentField = "";
            } else if (char === "\r" && nextChar === "\n") {
                currentRow.push(currentField);
                rows.push(currentRow);
                currentRow = [];
                currentField = "";
                i++;
            } else if (char === "\n") {
                currentRow.push(currentField);
                rows.push(currentRow);
                currentRow = [];
                currentField = "";
            } else {
                currentField += char;
            }
        }
    }

    if (currentField.length > 0 || currentRow.length > 0) {
        currentRow.push(currentField);
        rows.push(currentRow);
    }

    if (rows.length < 2) return [];

    const headers = rows[0].map((h) => h.trim());
    return rows
        .slice(1)
        .filter((row) => row.some((cell) => cell.trim() !== ""))
        .map((row) => {
            const record: Record<string, string> = {};
            headers.forEach((header, idx) => {
                record[header] = (row[idx] ?? "").trim();
            });
            return record;
        });
}

function makeLookupKey(title: string, artist: string): string {
    return `${title.trim().toLowerCase()}::${artist.trim().toLowerCase()}`;
}

interface YoutubeVerificationEntry {
    youtubeVideoId: string | null;
    youtubeUrl: string | null;
    youtubeVerified: boolean;
    embeddable: boolean;
}

function loadYoutubeVerificationMap(
    filePath: string
): Map<string, YoutubeVerificationEntry> {
    const map = new Map<string, YoutubeVerificationEntry>();
    if (!fs.existsSync(filePath)) {
        console.warn(`[INFO] File verifikasi YouTube tidak ditemukan di ${filePath}, lanjut tanpa merge.`);
        return map;
    }

    const rows = parseCsv(fs.readFileSync(filePath, "utf-8"));
    for (const row of rows) {
        const videoId = extractYoutubeVideoId(row.youtubeVideoId || row.youtube_video_id || row.youtubeUrl || row.youtube_url);
        const verified = parseBooleanStrict(row.youtubeVerified ?? row.youtube_verified);
        const embeddable =
            row.embeddable === undefined || row.embeddable === ""
                ? true
                : parseBooleanStrict(row.embeddable);

        const entry: YoutubeVerificationEntry = {
            youtubeVideoId: videoId,
            youtubeUrl: videoId ? `https://www.youtube.com/watch?v=${videoId}` : null,
            youtubeVerified: Boolean(verified && embeddable && videoId),
            embeddable,
        };

        const sourceId = row.sourceTrackId || row.source_track_id;
        if (sourceId) {
            map.set(`id::${sourceId}`, entry);
        }
        if (row.title && row.artist) {
            map.set(`ta::${makeLookupKey(row.title, row.artist)}`, entry);
        }
    }

    return map;
}

function getArgValue(prefix: string, fallback: string): string {
    const found = process.argv.find((arg) => arg.startsWith(prefix));
    return found ? found.slice(prefix.length) : fallback;
}

async function main() {
    const isDryRun = process.argv.includes("--dry-run");
    const catalogPath = path.resolve(
        getArgValue("--catalog=", "data/catalog_master.csv")
    );
    const youtubePath = path.resolve(
        getArgValue("--youtube=", "data/youtube_verification.csv")
    );
    const indoPath = path.resolve(
        getArgValue("--indo=", "data/indonesia_supplement.csv")
    );

    const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
    if (!isDryRun && !connectionString) {
        throw new Error("DIRECT_URL atau DATABASE_URL belum dikonfigurasi di .env");
    }

    const inputFiles = [catalogPath, indoPath].filter((p) => fs.existsSync(p));
    if (inputFiles.length === 0) {
        throw new Error(
            `Tidak ada file CSV katalog yang ditemukan. Cek ${catalogPath} atau ${indoPath}`
        );
    }

    const youtubeMap = loadYoutubeVerificationMap(youtubePath);

    const prisma = isDryRun
        ? null
        : new PrismaClient({
            adapter: new PrismaPg({ connectionString: connectionString! }),
        });

    const summary = {
        totalProcessed: 0,
        upserted: 0,
        skippedInvalid: 0,
        duplicatesInBatch: 0,
        byStatus: {
            READY: 0,
            NEEDS_REVIEW: 0,
            CANDIDATE: 0,
            REJECTED: 0,
        } as Record<CatalogStatusType, number>,
    };

    const seenTrackKeys = new Set<string>();
    const rejectedLogs: string[] = [];

    try {
        for (const filePath of inputFiles) {
            const fileName = path.basename(filePath);
            const rawRows = parseCsv(fs.readFileSync(filePath, "utf-8"));
            console.log(`\n📂 Membaca ${rawRows.length} baris dari ${fileName}...`);

            for (let i = 0; i < rawRows.length; i++) {
                summary.totalProcessed++;
                const raw = rawRows[i];
                const lineNo = i + 2;

                const sourceTrackId = raw.sourceTrackId || raw.source_track_id || undefined;
                const ytOverride =
                    (sourceTrackId ? youtubeMap.get(`id::${sourceTrackId}`) : undefined) ??
                    (raw.title && raw.artist
                        ? youtubeMap.get(`ta::${makeLookupKey(raw.title, raw.artist)}`)
                        : undefined);

                const mergedCandidate = {
                    sourceTrackId,
                    title: raw.title,
                    artist: raw.artist,
                    album: raw.album || null,
                    durationSeconds: raw.durationSeconds ?? raw.duration_seconds ?? raw.duration,
                    releaseYear:
                        raw.releaseYear ??
                        raw.release_year ??
                        raw.releaseDate ??
                        raw.release_date,
                    energy: raw.energy,
                    valence: raw.valence,
                    tempoBpm: raw.tempoBpm ?? raw.tempo_bpm ?? raw.tempo,
                    acousticness: raw.acousticness,
                    moodTags: raw.moodTags ?? raw.mood_tags ?? "",
                    genreTags: raw.genreTags ?? raw.genre_tags ?? "",
                    language: raw.language || null,
                    youtubeVideoId:
                        ytOverride?.youtubeVideoId ??
                        raw.youtubeVideoId ??
                        raw.youtube_video_id ??
                        raw.youtubeUrl ??
                        raw.youtube_url,
                    youtubeUrl:
                        ytOverride?.youtubeUrl ?? (raw.youtubeUrl || raw.youtube_url || null),
                    youtubeVerified:
                        ytOverride?.youtubeVerified ??
                        (raw.youtubeVerified ?? raw.youtube_verified ?? false),
                    sourceName: raw.sourceName || raw.source_name,
                    sourceUrl: raw.sourceUrl || raw.source_url || null,
                    sourceLicense: raw.sourceLicense || raw.source_license || null,
                    attribution: raw.attribution || null,
                    featureMethod: raw.featureMethod || raw.feature_method || null,
                    featureConfidence: raw.featureConfidence ?? raw.feature_confidence,
                    rawStatus: raw.catalogStatus || raw.catalog_status || null,
                };

                const parsed = RawCatalogRowSchema.safeParse(mergedCandidate);
                if (!parsed.success) {
                    summary.skippedInvalid++;
                    const issues = parsed.error.issues
                        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
                        .join("; ");
                    rejectedLogs.push(`[${fileName}:${lineNo}] Invalid -> ${issues}`);
                    continue;
                }

                const data = parsed.data;
                const dedupKey = data.sourceTrackId
                    ? `id::${data.sourceTrackId}`
                    : `ta::${makeLookupKey(data.title, data.artist)}`;

                if (seenTrackKeys.has(dedupKey)) {
                    summary.duplicatesInBatch++;
                    continue;
                }
                seenTrackKeys.add(dedupKey);

                const catalogStatus = resolveCatalogStatus(data);
                const canonicalYoutubeUrl = data.youtubeVideoId
                    ? `https://www.youtube.com/watch?v=${data.youtubeVideoId}`
                    : null;

                // Kunci idempoten: buat sourceTrackId deterministik jika belum ada di CSV
                const deterministicSourceId =
                    data.sourceTrackId ??
                    `${data.sourceName.toLowerCase().replace(/\s+/g, "_")}:${makeLookupKey(
                        data.title,
                        data.artist
                    )}`;

                const payload = {
                    sourceTrackId: deterministicSourceId,
                    title: data.title,
                    artist: data.artist,
                    album: data.album ?? null,
                    durationSeconds: data.durationSeconds,
                    releaseYear: data.releaseYear,
                    energy: data.energy,
                    valence: data.valence,
                    tempoBpm: data.tempoBpm,
                    acousticness: data.acousticness,
                    moodTags: data.moodTags,
                    genreTags: data.genreTags,
                    language: data.language ?? null,
                    youtubeVideoId: data.youtubeVideoId,
                    youtubeUrl: canonicalYoutubeUrl,
                    youtubeVerified: data.youtubeVerified && data.youtubeVideoId !== null,
                    sourceName: data.sourceName,
                    sourceUrl: data.sourceUrl ?? null,
                    sourceLicense: data.sourceLicense ?? null,
                    attribution: data.attribution ?? null,
                    featureMethod: data.featureMethod ?? null,
                    featureConfidence: data.featureConfidence,
                    catalogStatus,
                };

                summary.byStatus[catalogStatus]++;

                if (!isDryRun && prisma) {
                    await prisma.song.upsert({
                        where: { sourceTrackId: deterministicSourceId },
                        update: payload,
                        create: payload,
                    });
                    summary.upserted++;
                }
            }
        }

        console.log("\n==========================================");
        console.log(isDryRun ? "🧪 RINGKASAN DRY-RUN (BELUM TULIS KE DB)" : "✅ RINGKASAN IMPORT KATALOG");
        console.log("==========================================");
        console.table({
            "Total Baris Dibaca": summary.totalProcessed,
            "Berhasil Upsert ke DB": summary.upserted,
            "Duplikat Dalam Batch": summary.duplicatesInBatch,
            "Ditolak Validasi Zod": summary.skippedInvalid,
            "Status READY": summary.byStatus.READY,
            "Status NEEDS_REVIEW": summary.byStatus.NEEDS_REVIEW,
            "Status CANDIDATE": summary.byStatus.CANDIDATE,
            "Status REJECTED": summary.byStatus.REJECTED,
        });

        if (rejectedLogs.length > 0) {
            console.log("\n⚠️ Detail Baris Bermasalah (maks. 20 pertama):");
            rejectedLogs.slice(0, 20).forEach((line) => console.log("  -", line));
        }
    } finally {
        if (prisma) {
            await prisma.$disconnect();
        }
    }
}

main().catch((err) => {
    console.error("❌ Import gagal:", err instanceof Error ? err.message : err);
    process.exit(1);
});