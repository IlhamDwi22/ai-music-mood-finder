import { describe, expect, it } from "vitest";
import { APP_CONFIG } from "@/config/app.config";

describe("Sprint 0 foundation smoke test", () => {
  it("resolves @/* path alias to src/ and exposes MVP limits", () => {
    expect(APP_CONFIG.moodInputMaxLength).toBe(500);
    expect(APP_CONFIG.maxTracksPerArtist).toBe(2);
    expect(APP_CONFIG.playlistTargetSize).toBeGreaterThan(0);
  });
});
