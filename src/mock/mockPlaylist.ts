
import type { PlaylistResult } from "@/types/mood";

// Data sementara untuk pengembangan UI.
// Akan digantikan dengan respons API backend.
export const mockPlaylist: PlaylistResult = {
  id: "mock-123",
  title: "Ruang untuk Bernapas",
  description:
    "Kumpulan melodi lembut untuk menemani hari yang melelahkan dan membantumu menemukan ketenangan.",

  mood: {
    currentEmotion: "Lelah dan sedikit kewalahan",
    targetState: "Lebih tenang dan rileks",
    intent: "TRANSFORM",
    valenceCurrent: 0.3,
    arousalCurrent: 0.6,
    valenceTarget: 0.7,
    arousalTarget: 0.3,
    moodTags: ["Tenang", "Reflektif", "Hangat"],
    languageNotes: null,
    riskFlag: false,
  },

  nuance: {
    energyLabel: "Rendah",
    tempoLabel: "Lambat",
    moodLabel: "Hangat dan menenangkan",
    energyValue: 0.3,
    valenceValue: 0.7,
    tempoBpm: 75,
  },

  tracks: [
    {
      id: "demo-track-1",
      position: 1,
      title: "Banana Pancakes",
      artist: "Jack Johnson",
      album: "In Between Dreams",
      durationSeconds: 191,
      explanation:
        "Melodi akustik yang santai membantu menciptakan suasana nyaman dan mengurangi ketegangan.",
      youtubeVideoId: "OkyrIRyrRdY",
      youtubeUrl:
        "https://www.youtube.com/watch?v=OkyrIRyrRdY",
    },
    {
      id: "demo-track-2",
      position: 2,
      title: "Bloom",
      artist: "The Paper Kites",
      album: "Woodland",
      durationSeconds: 210,
      explanation:
        "Aransemen lembut dan vokal yang hangat cocok untuk menemani waktu beristirahat.",
      youtubeVideoId: "8inJtTG_DuU",
      youtubeUrl:
        "https://www.youtube.com/watch?v=8inJtTG_DuU",
    },
    {
      id: "demo-track-3",
      position: 3,
      title: "Shape of You",
      artist: "Ed Sheeran",
      album: "÷ (Divide)",
      durationSeconds: 234,
      explanation:
        "Beat yang catchy dan perpaduan pop dengan sentuhan tropical house cocok untuk menemani aktivitas agar lebih bersemangat.",
      youtubeVideoId: "JGwWNGJdvx8",
      youtubeUrl:
        "https://www.youtube.com/watch?v=JGwWNGJdvx8",
    },
  ],

  createdAt: "2026-12-07T10:00:00.000Z",
};

export function getMockPlaylist(
  id: string
): PlaylistResult | null {
  return id === mockPlaylist.id ? mockPlaylist : null;
}
