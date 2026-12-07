import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/errors";

const { generatePlaylist, getPlaylistById, enforceIpRateLimit } = vi.hoisted(() => ({
    generatePlaylist: vi.fn(),
    getPlaylistById: vi.fn(),
    enforceIpRateLimit: vi.fn(),
}));

vi.mock("@/services/playlist.service", () => ({ generatePlaylist, getPlaylistById }));
vi.mock("@/lib/rate-limit", () => ({ enforceIpRateLimit }));

import { POST } from "@/app/api/playlist/generate/route";
import { GET } from "@/app/api/playlist/[id]/route";

beforeEach(() => {
    vi.clearAllMocks();
});

describe("playlist API routes", () => {
    it("passes {text} to generation and returns the shared response directly", async () => {
        generatePlaylist.mockResolvedValue({ playlistId: "playlist-1", riskFlag: false, tracks: [] });
        const request = new Request("http://localhost/api/playlist/generate", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ text: "lagi santai" }),
        });
        const response = await POST(request);
        expect(enforceIpRateLimit).toHaveBeenCalledWith(request, "playlistGenerate");
        expect(generatePlaylist).toHaveBeenCalledWith({ text: "lagi santai" });
        expect(response.status).toBe(200);
        await expect(response.json()).resolves.toMatchObject({ playlistId: "playlist-1", riskFlag: false });
    });

    it("returns 404 through the shared error format for a missing playlist", async () => {
        getPlaylistById.mockRejectedValue(AppError.notFound("Playlist tidak ditemukan."));
        const response = await GET(new Request("http://localhost/api/playlist/11111111-1111-4111-8111-111111111111"), {
            params: Promise.resolve({ id: "11111111-1111-4111-8111-111111111111" }),
        });
        expect(response.status).toBe(404);
        await expect(response.json()).resolves.toMatchObject({
            ok: false,
            error: { code: "NOT_FOUND" },
        });
    });

    it("returns 429 and Retry-After when the request IP exceeds the limiter", async () => {
        enforceIpRateLimit.mockImplementationOnce(() => {
            throw AppError.tooManyRequests("Terlalu banyak request.", 19);
        });
        const response = await POST(new Request("http://localhost/api/playlist/generate", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ text: "santai" }),
        }));
        expect(response.status).toBe(429);
        expect(response.headers.get("Retry-After")).toBe("19");
        expect(generatePlaylist).not.toHaveBeenCalled();
    });

    it("returns 400 for malformed playlist IDs", async () => {
        const response = await GET(new Request("http://localhost/api/playlist/not-a-uuid"), {
            params: Promise.resolve({ id: "not-a-uuid" }),
        });
        expect(response.status).toBe(400);
        expect(getPlaylistById).not.toHaveBeenCalled();
    });
});
