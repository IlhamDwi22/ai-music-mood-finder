export const RATE_LIMIT_CONFIG = {
    windowMs: 60_000,
    endpoints: {
        playlistGenerate: { limit: 8, path: "/api/playlist/generate" },
        moodAnalyze: { limit: 15, path: "/api/mood/analyze" },
    },
} as const;
