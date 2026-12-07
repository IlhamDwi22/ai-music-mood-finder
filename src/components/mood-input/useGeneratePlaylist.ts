"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export type GenerateStatus = "idle" | "processing" | "safety" | "error";

/**
 * Bentuk respons yang diasumsikan dari POST /api/playlist/generate.
 * SESUAIKAN dengan kontrak di src/types/mood.ts (ganti tipe ini dengan import dari sana).
 */
export interface GenerateResponse {
  playlistId: string;
  riskFlag: boolean;
}

const TIMEOUT_MS = 30_000;
const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK !== "false"; // aman: bukan secret

/** Mock lokal. Ketik "#risiko" atau "#gagal" di cerita untuk menguji state Layar 2. */
async function mockGenerate(text: string, signal: AbortSignal): Promise<GenerateResponse> {
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, 6000);
    signal.addEventListener("abort", () => {
      clearTimeout(t);
      reject(new DOMException("Aborted", "AbortError"));
    });
  });
  if (text.includes("#gagal")) throw new Error("mock-error");
  return { playlistId: "mock-123", riskFlag: text.includes("#risiko") };
}

async function realGenerate(text: string, signal: AbortSignal): Promise<GenerateResponse> {
  const res = await fetch("/api/playlist/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
    signal,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as GenerateResponse;
}

export function useGeneratePlaylist() {
  const router = useRouter();
  const [status, setStatus] = useState<GenerateStatus>("idle");
  const [playlistId, setPlaylistId] = useState<string | null>(null);
  const lastText = useRef("");
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  const submit = useCallback(
    async (text: string) => {
      lastText.current = text;
      controller.current?.abort();
      const ctrl = new AbortController();
      controller.current = ctrl;
      const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);

      setStatus("processing");
      try {
        const data = USE_MOCK
          ? await mockGenerate(text, ctrl.signal)
          : await realGenerate(text, ctrl.signal);
        setPlaylistId(data.playlistId);
        if (data.riskFlag) {
          setStatus("safety"); // FR-13: tampilkan Safety Notice dulu
        } else {
          router.push(`/playlist/${data.playlistId}`);
        }
      } catch {
        setStatus("error"); // FR-14: gagal / timeout
      } finally {
        clearTimeout(timer);
      }
    },
    [router],
  );

  const retry = useCallback(() => submit(lastText.current), [submit]);

  const reset = useCallback(() => {
    controller.current?.abort();
    setStatus("idle");
  }, []);

  const continueToPlaylist = useCallback(() => {
    if (playlistId) router.push(`/playlist/${playlistId}`);
  }, [playlistId, router]);

  return { status, submit, retry, reset, continueToPlaylist };
}