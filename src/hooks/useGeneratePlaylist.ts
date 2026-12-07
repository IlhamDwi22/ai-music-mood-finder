"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { MoodTextSchema } from "@/lib/mood-input-validation";
import {
  unwrapGeneratePlaylistResponse,
  unwrapMoodAnalyzeResponse,
} from "@/lib/playlist-mapper";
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
  onMoodAnalyzed: (
    mood: MoodAnalysisResult,
    safety: SafetyNoticePayload | null,
  ) => void,
): Promise<GenerateResponse> {
  // Tahap 1: Analisis mood via POST /api/mood/analyze (sudah tersedia di backend)
  const analyzeRes = await fetch("/api/mood/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
    signal,
  });

  const analyzeJson = await safeParseJson(analyzeRes);
  const analyzed = unwrapMoodAnalyzeResponse(analyzeJson);

  if (!analyzeRes.ok || !analyzed.ok) {
    throw new Error(
      analyzed.ok
        ? `Gagal menganalisis mood (HTTP ${analyzeRes.status}).`
        : analyzed.errorMessage,
    );
  }

  onMoodAnalyzed(analyzed.data.analysis, analyzed.data.safetyNotice);

  // Tahap 2: Generate & simpan playlist via POST /api/playlist/generate
  const generateRes = await fetch("/api/playlist/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text,
      moodAnalysis: analyzed.data.analysis,
    }),
    signal,
  });

  const generateJson = await safeParseJson(generateRes);
  const generated = unwrapGeneratePlaylistResponse(
    generateJson,
    analyzed.data.analysis,
    analyzed.data.safetyNotice,
  );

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

      setDetectedMood(null);
      setSafetyNotice(null);
      setErrorMessage(null);
      setStatus("processing");

      try {
        const data = USE_MOCK
          ? await mockGenerate(text, ctrl.signal)
          : await realGenerate(text, ctrl.signal, (mood, safety) => {
              setDetectedMood(mood);
              setSafetyNotice(safety);
            });

        setPlaylistId(data.playlistId);
        if (data.safetyNotice) {
          setSafetyNotice(data.safetyNotice);
        }

        if (data.riskFlag) {
          setStatus("safety");
        } else {
          navigatedAway.current = true;
          router.push(`/playlist/${data.playlistId}`);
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
    submit,
    retry,
    reset,
    continueToPlaylist,
  };
}
