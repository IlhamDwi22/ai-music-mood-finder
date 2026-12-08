import fs from "node:fs";
import path from "node:path";
import { extractYoutubeVideoId } from "../src/lib/catalog-validation";

/**
 * Verifikasi resmi ketersediaan & status embeddable video YouTube
 * menggunakan endpoint resmi YouTube oEmbed (BUKAN scraping).
 *
 * Cara pakai:
 *   npx tsx scripts/verify-youtube-oembed.ts
 *   npx tsx scripts/verify-youtube-oembed.ts --file=data/youtube_verification.csv
 */

function parseCsvRows(content: string): { headers: string[]; rows: Record<string, string>[] } {
    const matrix: string[][] = [];
    let currentRow: string[] = [];
    let currentField = "";
    let inQuotes = false;
    const clean = content.replace(/^\uFEFF/, "");

    for (let i = 0; i < clean.length; i++) {
        const ch = clean[i];
        const next = clean[i + 1];

        if (inQuotes) {
            if (ch === '"' && next === '"') {
                currentField += '"';
                i++;
            } else if (ch === '"') {
                inQuotes = false;
            } else {
                currentField += ch;
            }
        } else {
            if (ch === '"') {
                inQuotes = true;
            } else if (ch === ",") {
                currentRow.push(currentField);
                currentField = "";
            } else if (ch === "\r" && next === "\n") {
                currentRow.push(currentField);
                matrix.push(currentRow);
                currentRow = [];
                currentField = "";
                i++;
            } else if (ch === "\n") {
                currentRow.push(currentField);
                matrix.push(currentRow);
                currentRow = [];
                currentField = "";
            } else {
                currentField += ch;
            }
        }
    }

    if (currentField.length > 0 || currentRow.length > 0) {
        currentRow.push(currentField);
        matrix.push(currentRow);
    }

    if (matrix.length === 0) return { headers: [], rows: [] };
    const headers = matrix[0].map((h) => h.trim());
    const rows = matrix
        .slice(1)
        .filter((r) => r.some((cell) => cell.trim() !== ""))
        .map((r) => {
            const obj: Record<string, string> = {};
            headers.forEach((h, idx) => {
                obj[h] = (r[idx] ?? "").trim();
            });
            return obj;
        });

    return { headers, rows };
}

function escapeCsvCell(value: string): string {
    if (/[",\r\n]/.test(value)) {
        return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
}

function serializeCsv(headers: string[], rows: Record<string, string>[]): string {
    const lines = [headers.map(escapeCsvCell).join(",")];
    for (const row of rows) {
        lines.push(headers.map((h) => escapeCsvCell(row[h] ?? "")).join(","));
    }
    return lines.join("\n") + "\n";
}

async function verifyVideoOembed(videoId: string): Promise<{
    ok: boolean;
    embeddable: boolean;
    note: string;
}> {
    const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`;

    try {
        const res = await fetch(oembedUrl, {
            method: "GET",
            headers: { Accept: "application/json" },
            signal: AbortSignal.timeout(10_000),
        });

        if (res.status === 200) {
            const payload = (await res.json()) as {
                title?: string;
                author_name?: string;
                html?: string;
            };
            const hasIframe =
                typeof payload.html === "string" && payload.html.includes("<iframe");
            if (!hasIframe) {
                return {
                    ok: false,
                    embeddable: false,
                    note: "oEmbed response missing iframe HTML",
                };
            }
            const title = (payload.title ?? "").trim();
            const author = (payload.author_name ?? "").trim();
            return {
                ok: true,
                embeddable: true,
                note: `oEmbed OK: ${title}${author ? ` (${author})` : ""}`,
            };
        }

        if (res.status === 401 || res.status === 403) {
            return {
                ok: false,
                embeddable: false,
                note: `Embedding disabled by owner (HTTP ${res.status})`,
            };
        }

        return {
            ok: false,
            embeddable: false,
            note: `Video unavailable or invalid (HTTP ${res.status})`,
        };
    } catch (error) {
        const msg = error instanceof Error ? error.message : "Network error";
        return {
            ok: false,
            embeddable: false,
            note: `Verification failed: ${msg}`,
        };
    }
}

async function main() {
    const fileArg = process.argv.find((a) => a.startsWith("--file="));
    const filePath = path.resolve(
        fileArg ? fileArg.slice("--file=".length) : "data/youtube_verification.csv"
    );

    if (!fs.existsSync(filePath)) {
        throw new Error(`File tidak ditemukan: ${filePath}`);
    }

    const { headers, rows } = parseCsvRows(fs.readFileSync(filePath, "utf-8"));
    const ensureHeaders = [...headers];
    for (const col of ["youtube_video_id", "youtube_url", "youtube_verified", "embeddable", "verification_notes"]) {
        if (!ensureHeaders.includes(col)) ensureHeaders.push(col);
    }

    let verified = 0;
    let failed = 0;
    let pendingBlank = 0;

    for (const row of rows) {
        const rawCandidate = row.youtube_video_id || row.youtube_url || "";
        if (!rawCandidate.trim()) {
            row.youtube_verified = "false";
            pendingBlank++;
            continue;
        }

        const videoId = extractYoutubeVideoId(rawCandidate);
        if (!videoId) {
            row.youtube_verified = "false";
            row.embeddable = "false";
            row.verification_notes = "Format YouTube ID/URL tidak valid";
            failed++;
            continue;
        }

        const check = await verifyVideoOembed(videoId);
        row.youtube_video_id = videoId;
        row.youtube_url = `https://www.youtube.com/watch?v=${videoId}`;
        row.youtube_verified = check.ok ? "true" : "false";
        row.embeddable = check.embeddable ? "true" : "false";
        row.verification_notes = check.note;

        if (check.ok) {
            verified++;
        } else {
            failed++;
        }
    }

    fs.writeFileSync(filePath, serializeCsv(ensureHeaders, rows), "utf-8");

    console.log("==========================================");
    console.log("  YOUTUBE OEMBED VERIFICATION SUMMARY");
    console.log("==========================================");
    console.log(`File          : ${filePath}`);
    console.log(`Total Rows    : ${rows.length}`);
    console.log(`Verified OK   : ${verified}`);
    console.log(`Failed/Blocked: ${failed}`);
    console.log(`Pending Blank : ${pendingBlank}`);
    console.log("==========================================");
}

main().catch((err) => {
    console.error("[verify-youtube-oembed] Error:", err instanceof Error ? err.message : err);
    process.exit(1);
});
