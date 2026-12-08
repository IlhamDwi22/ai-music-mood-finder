import "dotenv/config";
import fs from "node:fs";
import path from "node:path";

/**
 * Pencarian & verifikasi resmi kandidat video YouTube menggunakan YouTube Data API v3
 * (/youtube/v3/search + batched /youtube/v3/videos).
 *
 * - Memprioritaskan unggahan resmi (- Topic, VEVO, Official Audio/Video)
 * - Memverifikasi status.embeddable === true, privacyStatus === "public",
 *   tidak diblokir di region "ID", kecocokan judul/artis, dan toleransi durasi.
 * - Menyimpan progres secara berkala (resumable) dan menangani quotaExceeded dengan aman.
 * - Tidak pernah mencetak YOUTUBE_API_KEY ke log.
 */

interface CatalogRow {
    source_track_id: string;
    title: string;
    artist: string;
    album: string;
    duration_seconds: string;
    language: string;
    mood_profile: string;
}

interface SearchItem {
    id?: { videoId?: string };
    snippet?: {
        title?: string;
        channelTitle?: string;
    };
}

interface VideoDetail {
    id: string;
    snippet?: {
        title?: string;
        channelTitle?: string;
    };
    contentDetails?: {
        duration?: string;
        regionRestriction?: {
            allowed?: string[];
            blocked?: string[];
        };
    };
    status?: {
        privacyStatus?: string;
        embeddable?: boolean;
        uploadStatus?: string;
    };
}

const SPAM_OR_DERIVATIVE_RE =
    /\b(karaoke|instrumental\s+only|cover|nightcore|sped\s*up|slowed|reverb|8d\s+audio|reaction|tutorial|piano\s+lesson|guitar\s+lesson|bass\s+boosted|1\s*hour|loop\s+version)\b/i;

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

function normalizeText(raw: string): string {
    return raw
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/&amp;/g, "and")
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/[^a-z0-9\s]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function cleanTrackTitleForQuery(title: string): string {
    return title
        .replace(/\s*-\s*(from|story of|original motion picture|remaster|live|radio edit).*$/i, "")
        .replace(/\s*\((feat\.?|ft\.?|with|from|remaster|live|radio edit)[^)]*\)/gi, "")
        .trim();
}

function parseIsoDurationSeconds(iso?: string): number | null {
    if (!iso) return null;
    const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
    if (!match) return null;
    const h = Number(match[1] ?? 0);
    const m = Number(match[2] ?? 0);
    const s = Number(match[3] ?? 0);
    return h * 3600 + m * 60 + s;
}

function tokenOverlapRatio(needle: string, haystack: string): number {
    const needleTokens = needle.split(" ").filter((t) => t.length >= 2);
    if (needleTokens.length === 0) return needle && haystack.includes(needle) ? 1 : 0;
    const haySet = new Set(haystack.split(" "));
    let hits = 0;
    for (const t of needleTokens) {
        if (haySet.has(t) || haystack.includes(t)) hits++;
    }
    return hits / needleTokens.length;
}

function isAllowedInIndonesia(detail: VideoDetail): boolean {
    const rr = detail.contentDetails?.regionRestriction;
    if (!rr) return true;
    if (Array.isArray(rr.blocked) && rr.blocked.includes("ID")) return false;
    if (Array.isArray(rr.allowed) && !rr.allowed.includes("ID")) return false;
    return true;
}

function evaluateCandidate(
    detail: VideoDetail,
    trackTitle: string,
    trackArtist: string,
    expectedDurationSec: number | null,
): { accepted: boolean; score: number; reason: string } {
    if (detail.status?.embeddable !== true) {
        return { accepted: false, score: -1, reason: "embed_disabled" };
    }
    if (detail.status?.privacyStatus !== "public") {
        return { accepted: false, score: -1, reason: "not_public" };
    }
    if (!isAllowedInIndonesia(detail)) {
        return { accepted: false, score: -1, reason: "region_blocked_ID" };
    }

    const ytTitleRaw = detail.snippet?.title ?? "";
    const ytChannelRaw = detail.snippet?.channelTitle ?? "";
    const trackRequestedLive = /\blive\b/i.test(trackTitle);
    const trackRequestedAcoustic = /\bacoustic\b/i.test(trackTitle);

    if (SPAM_OR_DERIVATIVE_RE.test(ytTitleRaw)) {
        // Izinkan jika kata tersebut memang bagian dari judul asli track
        if (!SPAM_OR_DERIVATIVE_RE.test(trackTitle)) {
            return { accepted: false, score: -1, reason: "derivative_or_cover" };
        }
    }

    const ytDur = parseIsoDurationSeconds(detail.contentDetails?.duration);
    if (ytDur !== null && (ytDur < 60 || ytDur > 600)) {
        return { accepted: false, score: -1, reason: `duration_out_of_bounds_${ytDur}s` };
    }

    const durDiff =
        ytDur !== null && expectedDurationSec !== null
            ? Math.abs(ytDur - expectedDurationSec)
            : null;

    const cleanTitle = normalizeText(cleanTrackTitleForQuery(trackTitle));
    const fullTitle = normalizeText(trackTitle);
    const primaryArtist = normalizeText(trackArtist.split(",")[0] ?? trackArtist);
    const ytTitleNorm = normalizeText(ytTitleRaw);
    const ytChannelNorm = normalizeText(ytChannelRaw);

    const titleOverlap = Math.max(
        tokenOverlapRatio(cleanTitle, ytTitleNorm),
        tokenOverlapRatio(fullTitle, ytTitleNorm),
    );
    const artistInTitle =
        primaryArtist.length >= 2 &&
        (ytTitleNorm.includes(primaryArtist) || tokenOverlapRatio(primaryArtist, ytTitleNorm) >= 0.8);
    const artistInChannel =
        primaryArtist.length >= 2 &&
        (ytChannelNorm.includes(primaryArtist) || tokenOverlapRatio(primaryArtist, ytChannelNorm) >= 0.8);

    const isTopicChannel = /\s-\s*topic$/i.test(ytChannelRaw);
    const isVevoOrOfficial =
        /vevo$/i.test(ytChannelRaw) ||
        /\bofficial\b/i.test(ytChannelRaw) ||
        /\bofficial\s+(music\s+video|audio|lyric\s+video|video)\b/i.test(ytTitleRaw);

    if (titleOverlap < 0.7) {
        return { accepted: false, score: -1, reason: `low_title_match_${titleOverlap.toFixed(2)}` };
    }
    if (!artistInTitle && !artistInChannel) {
        return { accepted: false, score: -1, reason: "artist_mismatch" };
    }

    const maxDurTolerance = isVevoOrOfficial || isTopicChannel ? 75 : 40;
    if (durDiff !== null && durDiff > maxDurTolerance) {
        return { accepted: false, score: -1, reason: `duration_diff_${durDiff}s` };
    }

    let score = 0;
    score += titleOverlap * 40;
    if (artistInChannel) score += 25;
    if (artistInTitle) score += 15;
    if (isTopicChannel) score += 30;
    if (isVevoOrOfficial) score += 25;
    if (!trackRequestedLive && /\blive\b/i.test(ytTitleRaw)) score -= 12;
    if (!trackRequestedAcoustic && /\bacoustic\b/i.test(ytTitleRaw)) score -= 8;
    if (durDiff !== null) {
        score += Math.max(0, 20 - durDiff * 0.4);
    }

    const tag = isTopicChannel
        ? "Topic"
        : isVevoOrOfficial
            ? "Official"
            : "Matched";
    return {
        accepted: true,
        score: Math.round(score * 10) / 10,
        reason: `YT API v3 ${tag}: ${ytTitleRaw} (${ytChannelRaw})${durDiff !== null ? ` [durDiff=${durDiff}s]` : ""}`,
    };
}

async function searchYoutubeVideos(
    apiKey: string,
    query: string,
): Promise<{ videoIds: string[]; quotaExceeded: boolean; error?: string }> {
    const url = new URL("https://youtube.googleapis.com/youtube/v3/search");
    url.searchParams.set("part", "snippet");
    url.searchParams.set("type", "video");
    url.searchParams.set("videoEmbeddable", "true");
    url.searchParams.set("videoCategoryId", "10");
    url.searchParams.set("maxResults", "5");
    url.searchParams.set("q", query);
    url.searchParams.set("key", apiKey);

    const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
    if (!res.ok) {
        let reason = `HTTP_${res.status}`;
        let quotaExceeded = false;
        try {
            const errJson = (await res.json()) as {
                error?: { errors?: Array<{ reason?: string }>; message?: string };
            };
            const firstReason = errJson.error?.errors?.[0]?.reason;
            if (firstReason) reason = firstReason;
            if (firstReason === "quotaExceeded" || firstReason === "dailyLimitExceeded") {
                quotaExceeded = true;
            }
        } catch {
            // ignore JSON parse errors
        }
        return { videoIds: [], quotaExceeded, error: reason };
    }

    const data = (await res.json()) as { items?: SearchItem[] };
    const videoIds = (data.items ?? [])
        .map((item) => item.id?.videoId)
        .filter((id): id is string => Boolean(id));
    return { videoIds, quotaExceeded: false };
}

async function fetchVideoDetailsBatch(
    apiKey: string,
    videoIds: string[],
): Promise<Map<string, VideoDetail>> {
    const result = new Map<string, VideoDetail>();
    const unique = Array.from(new Set(videoIds));

    for (let i = 0; i < unique.length; i += 50) {
        const chunk = unique.slice(i, i + 50);
        const url = new URL("https://youtube.googleapis.com/youtube/v3/videos");
        url.searchParams.set("part", "snippet,contentDetails,status");
        url.searchParams.set("id", chunk.join(","));
        url.searchParams.set("key", apiKey);

        const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
        if (!res.ok) {
            throw new Error(`YouTube videos.list failed with HTTP ${res.status}`);
        }
        const data = (await res.json()) as { items?: VideoDetail[] };
        for (const item of data.items ?? []) {
            if (item.id) result.set(item.id, item);
        }
    }

    return result;
}

async function main() {
    const apiKey = process.env.YOUTUBE_API_KEY?.trim();
    if (!apiKey) {
        throw new Error("YOUTUBE_API_KEY belum diisi di .env");
    }

    const limitArg = process.argv.find((a) => a.startsWith("--limit="));
    const maxQueries = limitArg ? Number(limitArg.slice("--limit=".length)) : 90;
    if (!Number.isFinite(maxQueries) || maxQueries < 1) {
        throw new Error("--limit harus angka positif");
    }

    const catalogPath = path.resolve("data/catalog_master.csv");
    const ytPath = path.resolve("data/youtube_verification.csv");

    const catalogParsed = parseCsvRows(fs.readFileSync(catalogPath, "utf-8"));
    const ytParsed = parseCsvRows(fs.readFileSync(ytPath, "utf-8"));

    const catalogById = new Map<string, CatalogRow>();
    for (const r of catalogParsed.rows) {
        catalogById.set(r.source_track_id, r as unknown as CatalogRow);
    }

    const ensureHeaders = [...ytParsed.headers];
    for (const col of [
        "youtube_video_id",
        "youtube_url",
        "youtube_verified",
        "embeddable",
        "verification_notes",
    ]) {
        if (!ensureHeaders.includes(col)) ensureHeaders.push(col);
    }

    // Track already-used video IDs to prevent duplicate video IDs across distinct songs
    const usedVideoIds = new Set<string>();
    for (const r of ytParsed.rows) {
        if (r.youtube_video_id && r.youtube_verified === "true") {
            usedVideoIds.add(r.youtube_video_id);
        }
    }

    // Order pending rows round-robin across mood_profile buckets (prioritizing Indonesian tracks first!)
    const buckets = [
        "calm_warm",
        "melancholic_sad",
        "positive_happy",
        "energetic_intense",
        "focus_chill",
    ];
    const pendingByBucket = new Map<string, Record<string, string>[]>();
    for (const b of buckets) pendingByBucket.set(b, []);
    const otherPending: Record<string, string>[] = [];

    for (const row of ytParsed.rows) {
        if (row.youtube_verified === "true" && row.youtube_video_id) {
            continue;
        }
        const b = row.mood_profile || "";
        if (pendingByBucket.has(b)) {
            pendingByBucket.get(b)!.push(row);
        } else {
            otherPending.push(row);
        }
    }

    // Prioritize language === "id" inside each bucket
    for (const list of pendingByBucket.values()) {
        list.sort((a, b) => (a.language === "id" ? 0 : 1) - (b.language === "id" ? 0 : 1));
    }

    const orderedPending: Record<string, string>[] = [];
    let progressed = true;
    while (progressed) {
        progressed = false;
        for (const b of buckets) {
            const list = pendingByBucket.get(b)!;
            if (list.length > 0) {
                orderedPending.push(list.shift()!);
                progressed = true;
            }
        }
    }
    orderedPending.push(...otherPending);

    const toProcess = orderedPending.slice(0, maxQueries);
    console.log(
        `🔎 Memproses ${toProcess.length} lagu (pending total: ${orderedPending.length}, sudah verified: ${usedVideoIds.size}) via YouTube Data API v3...`
    );

    let searchCalls = 0;
    let matchedCount = 0;
    let unmatchedCount = 0;
    let quotaStopped = false;

    const batchSize = 10;
    for (let start = 0; start < toProcess.length; start += batchSize) {
        const batch = toProcess.slice(start, start + batchSize);
        const searchMap = new Map<string, string[]>();
        const batchCandidateIds: string[] = [];

        for (const row of batch) {
            const primaryArtist = (row.artist.split(",")[0] ?? row.artist).trim();
            const cleanTitle = cleanTrackTitleForQuery(row.title);
            const query = `${primaryArtist} ${cleanTitle} official audio`;

            searchCalls++;
            const searchRes = await searchYoutubeVideos(apiKey, query);
            if (searchRes.quotaExceeded) {
                console.warn(`⚠️ Kuota YouTube Data API v3 tercapai setelah ${searchCalls} pencarian. Menyimpan progres...`);
                quotaStopped = true;
                break;
            }
            if (searchRes.error) {
                row.verification_notes = `Search API error: ${searchRes.error}`;
                unmatchedCount++;
                continue;
            }

            searchMap.set(row.source_track_id, searchRes.videoIds);
            batchCandidateIds.push(...searchRes.videoIds);
        }

        if (batchCandidateIds.length > 0) {
            const detailsMap = await fetchVideoDetailsBatch(apiKey, batchCandidateIds);

            for (const row of batch) {
                const candidateIds = searchMap.get(row.source_track_id);
                if (!candidateIds) continue;

                const cat = catalogById.get(row.source_track_id);
                const expectedDur = cat ? Number(cat.duration_seconds) : null;
                const validExpectedDur =
                    expectedDur !== null && Number.isFinite(expectedDur) ? expectedDur : null;

                let best: { videoId: string; score: number; reason: string } | null = null;
                const rejectionReasons: string[] = [];

                for (const vid of candidateIds) {
                    if (usedVideoIds.has(vid)) {
                        rejectionReasons.push("duplicate_video_id");
                        continue;
                    }
                    const detail = detailsMap.get(vid);
                    if (!detail) continue;

                    const evalRes = evaluateCandidate(
                        detail,
                        row.title,
                        row.artist,
                        validExpectedDur,
                    );
                    if (evalRes.accepted) {
                        if (!best || evalRes.score > best.score) {
                            best = { videoId: vid, score: evalRes.score, reason: evalRes.reason };
                        }
                    } else {
                        rejectionReasons.push(evalRes.reason);
                    }
                }

                if (best) {
                    usedVideoIds.add(best.videoId);
                    row.youtube_video_id = best.videoId;
                    row.youtube_url = `https://www.youtube.com/watch?v=${best.videoId}`;
                    row.youtube_verified = "true";
                    row.embeddable = "true";
                    row.verification_notes = best.reason;
                    matchedCount++;
                } else {
                    row.youtube_verified = "false";
                    row.embeddable = "false";
                    row.verification_notes = `No verified match (${Array.from(new Set(rejectionReasons)).slice(0, 3).join("; ") || "no_results"})`;
                    unmatchedCount++;
                }
            }
        }

        // Save progress after each batch
        fs.writeFileSync(ytPath, serializeCsv(ensureHeaders, ytParsed.rows), "utf-8");
        console.log(
            `   [batch ${Math.min(start + batchSize, toProcess.length)}/${toProcess.length}] verified=${matchedCount}, unmatched=${unmatchedCount}`
        );

        if (quotaStopped) break;
    }

    const totalVerifiedNow = ytParsed.rows.filter(
        (r) => r.youtube_verified === "true" && r.youtube_video_id
    ).length;

    console.log("\n==========================================");
    console.log("  YOUTUBE DATA API v3 SUMMARY");
    console.log("==========================================");
    console.log(`Search Calls      : ${searchCalls} (~${searchCalls * 100} quota units)`);
    console.log(`Matched This Run  : ${matchedCount}`);
    console.log(`Unmatched This Run: ${unmatchedCount}`);
    console.log(`Total Verified CSV: ${totalVerifiedNow} / ${ytParsed.rows.length}`);
    console.log(`Quota Stopped     : ${quotaStopped}`);
    console.log("==========================================");
}

main().catch((err) => {
    console.error("[find-youtube-api] Error:", err instanceof Error ? err.message : err);
    process.exit(1);
});
