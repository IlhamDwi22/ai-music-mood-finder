import type { GenerateResponse } from "@/types/mood";

export async function mockGenerate(
  text: string,
  signal: AbortSignal,
): Promise<GenerateResponse> {
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, 6000);

    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(t);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });

  if (text.includes("#gagal")) {
    throw new Error("mock-error");
  }

  return {
    playlistId: "mock-123",
    riskFlag: text.includes("#risiko"),
  };
}