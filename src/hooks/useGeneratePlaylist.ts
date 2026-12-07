"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { MoodTextSchema } from "@/lib/mood-input-validation";
import { unwrapGeneratePlaylistResponse } from "@/lib/playlist-mapper";
import { mockGenerate } from "@/mock/generate-playlist";
import type {
  GenerateResponse,
  GenerateStatus,
  MoodAnalysisResult,
  SafetyNoticePayload,
} from "@/types/mood";

const TIMEOUT_MS = 30_000;
const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK !== "false";

async function safeParseJson(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

async function realGenerate(
  text: string,
  signal: AbortSignal,
): Promise<GenerateResponse> {
  // Panggil langsung POST /api/playlist/generate (menghindari pemanggilan ganda Gemini & rate-limit)
  const generateRes = await fetch("/api/playlist/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
    signal,
  });

  const generateJson = await safeParseJson(generateRes);
  const generated = unwrapGeneratePlaylistResponse(generateJson);

  if (!generateRes.ok || !generated.ok) {
    throw new Error(
      generated.ok
        ? `Gagal membuat playlist (HTTP ${generateRes.status}).`
        : generated.errorMessage,
    );
  }

  return generated.data;
}

export function useGeneratePlaylist() {
  const router = useRouter();

  const [status, setStatus] = useState<GenerateStatus>("idle");
  const [playlistId, setPlaylistId] = useState<string | null>(null);
  const [detectedMood, setDetectedMood] = useState<MoodAnalysisResult | null>(
    null,
  );
  const [safetyNotice, setSafetyNotice] = useState<SafetyNoticePayload | null>(
    null,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const lastText = useRef("");
  const controller = useRef<AbortController | null>(null);
  const navigatedAway = useRef(false);

  useEffect(() => {
    let frameId: number | undefined;

    if (navigatedAway.current) {
      frameId = requestAnimationFrame(() => {
        navigatedAway.current = false;
        setStatus("idle");
      });
    }

    return () => {
      if (frameId !== undefined) cancelAnimationFrame(frameId);
      controller.current?.abort();
    };
  }, []);

  const submit = useCallback(
    async (rawText: string) => {
      const parsed = MoodTextSchema.safeParse(rawText);
      if (!parsed.success) {
        setErrorMessage(
          parsed.error.issues[0]?.message ??
            "Cerita perasaan belum valid. Silakan periksa kembali.",
        );
        setStatus("error");
        return;
      }

      const text = parsed.data;
      lastText.current = text;

      controller.current?.abort();

      const ctrl = new AbortController();
      controller.current = ctrl;

      const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);

      setPlaylistId(null);
      setDetectedMood(null);
      setSafetyNotice(null);
      setErrorMessage(null);
      setStatus("processing");

      try {
        const data = USE_MOCK
          ? await mockGenerate(text, ctrl.signal)
          : await realGenerate(text, ctrl.signal);

        setPlaylistId(data.playlistId);
        if (data.moodAnalysis) {
          setDetectedMood(data.moodAnalysis);
        }
        if (data.safetyNotice) {
          setSafetyNotice(data.safetyNotice);
        }

        if (data.riskFlag) {
          setStatus("safety");
        } else if (data.playlistId) {
          navigatedAway.current = true;
          router.push(`/playlist/${data.playlistId}`);
        } else {
          setErrorMessage("Playlist belum berhasil dibuat. Silakan coba lagi.");
          setStatus("error");
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          setErrorMessage(
            "Permintaan terlalu lama atau dibatalkan. Silakan coba lagi.",
          );
        } else if (err instanceof Error && err.message.trim()) {
          setErrorMessage(err.message);
        } else {
          setErrorMessage(null);
        }
        setStatus("error");
      } finally {
        clearTimeout(timer);
      }
    },
    [router],
  );

  const retry = useCallback(() => submit(lastText.current), [submit]);

  const reset = useCallback(() => {
    controller.current?.abort();
    setPlaylistId(null);
    setDetectedMood(null);
    setSafetyNotice(null);
    setErrorMessage(null);
    setStatus("idle");
  }, []);

  const continueToPlaylist = useCallback(() => {
    if (playlistId) {
      navigatedAway.current = true;
      router.push(`/playlist/${playlistId}`);
    }
  }, [playlistId, router]);

  return {
    status,
    detectedMood,
    safetyNotice,
    errorMessage,
    canContinueToPlaylist: Boolean(playlistId),
    submit,
    retry,
    reset,
    continueToPlaylist,
  };
}
