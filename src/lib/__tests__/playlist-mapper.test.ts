import { describe, expect, it } from "vitest";
import {
  extractApiErrorMessage,
  mapGeneratedPlaylistToResult,
  mapMusicTargetToNuance,
  unwrapGeneratePlaylistResponse,
  unwrapMoodAnalyzeResponse,
} from "@/lib/playlist-mapper";
import { mapMoodToMusicTarget } from "@/services/mapping.service";
import type { GeneratedPlaylistDTO } from "@/types/mood";

describe("Playlist Mapper & Backend-Frontend Contract Sync", () => {
  it("memetakan MusicFeatureTarget dari mapping.service ke view-model MusicNuance", () => {
    const target = mapMoodToMusicTarget({
      valenceTarget: 0.5,
      arousalTarget: -0.6,
      intent: "TRANSFORM",
    });

    const nuance = mapMusicTargetToNuance(target);

    expect(nuance.energyLabel).toBe(target.nuanceLabels.energy);
    expect(nuance.tempoLabel).toBe(target.nuanceLabels.tempo);
    expect(nuance.moodLabel).toContain(target.nuanceLabels.atmosphere);
    expect(nuance.energyValue).toBe(target.energy);
    expect(nuance.valenceValue).toBe(target.valence);
    expect(nuance.tempoBpm).toBe(target.tempoBpm);
  });

  it("memetakan GeneratedPlaylistDTO backend menjadi PlaylistResult untuk Layar 3", () => {
    const dto: GeneratedPlaylistDTO = {
      playlistId: "pl-1",
      moodSessionId: "ms-1",
      title: "Sore yang Pelan",
      description: "Lagu lembut untuk menenangkan kepala.",
      mood: {
        schemaVersion: "1.0",
        currentEmotion: "ramai",
        targetState: "tenang",
        intent: "TRANSFORM",
        valenceCurrent: -0.2,
        arousalCurrent: 0.7,
        valenceTarget: 0.4,
        arousalTarget: -0.6,
        moodTags: ["tenang", "sore"],
        languageNotes: null,
        riskFlag: false,
      },
      musicTarget: mapMoodToMusicTarget({
        valenceTarget: 0.4,
        arousalTarget: -0.6,
        intent: "TRANSFORM",
      }),
      tracks: [
        {
          position: 1,
          songId: "song-uuid-1",
          title: "Judul Nyata",
          artist: "Artis Nyata",
          album: "Album",
          durationSeconds: 210,
          youtubeVideoId: "dQw4w9WgXcQ",
          youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
          explanation: "Tempo pelan sesuai target.",
          attribution: "MTG-Jamendo",
        },
      ],
      createdAt: "2026-12-07T12:00:00.000Z",
    };

    const result = mapGeneratedPlaylistToResult(dto);

    expect(result.id).toBe("pl-1");
    expect(result.tracks[0].id).toBe("song-uuid-1");
    expect(result.nuance.tempoBpm).toBe(dto.musicTarget.tempoBpm);
  });

  it("membuka amplop ApiSuccessResponse dan ApiErrorResponse dengan aman", () => {
    const analyzeOk = unwrapMoodAnalyzeResponse({
      ok: true,
      data: {
        analysis: {
          schemaVersion: "1.0",
          currentEmotion: "lelah",
          targetState: "tenang",
          intent: "TRANSFORM",
          valenceCurrent: -0.2,
          arousalCurrent: 0.3,
          valenceTarget: 0.3,
          arousalTarget: -0.4,
          moodTags: ["lelah", "tenang"],
          languageNotes: null,
          riskFlag: false,
        },
        safetyNotice: null,
      },
    });
    expect(analyzeOk.ok).toBe(true);

    const errMsg = extractApiErrorMessage(
      {
        ok: false,
        error: {
          code: "RATE_LIMIT_EXCEEDED",
          message: "Batas permintaan AI tercapai.",
          retryable: true,
        },
      },
      "Fallback",
    );
    expect(errMsg).toBe("Batas permintaan AI tercapai.");

    const genWrapped = unwrapGeneratePlaylistResponse({
      ok: true,
      data: {
        playlistId: "uuid-99",
        mood: { riskFlag: true },
        safetyNotice: {
          triggered: true,
          title: "Judul",
          message: "Pesan",
          supportNote: "Dukungan",
        },
      },
    });
    expect(genWrapped.ok).toBe(true);
    if (genWrapped.ok) {
      expect(genWrapped.data.playlistId).toBe("uuid-99");
      expect(genWrapped.data.riskFlag).toBe(true);
      expect(genWrapped.data.safetyNotice?.triggered).toBe(true);
    }

    // Kontrak root JSON PlaylistSafetyResponseDTO (playlistId: null, riskFlag: true)
    const safetyOnly = unwrapGeneratePlaylistResponse({
      playlistId: null,
      riskFlag: true,
      mood: {
        schemaVersion: "1.0",
        currentEmotion: "berat",
        targetState: "dukungan",
        intent: "TRANSFORM",
        valenceCurrent: -0.9,
        arousalCurrent: 0.2,
        valenceTarget: 0.1,
        arousalTarget: -0.5,
        moodTags: ["dukungan", "tenang"],
        languageNotes: null,
        riskFlag: true,
      },
      safetyNotice: {
        triggered: true,
        title: "Kamu tidak sendirian",
        message: "Pesan empatik",
        supportNote: "Hubungi dukungan profesional",
      },
    });
    expect(safetyOnly.ok).toBe(true);
    if (safetyOnly.ok) {
      expect(safetyOnly.data.playlistId).toBeNull();
      expect(safetyOnly.data.riskFlag).toBe(true);
      expect(safetyOnly.data.safetyNotice?.triggered).toBe(true);
    }
  });
});
