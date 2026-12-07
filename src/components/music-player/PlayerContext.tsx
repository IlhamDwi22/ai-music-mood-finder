"use client";

import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { PlaylistTrack } from "@/types/mood";

export function resolveYoutubeVideoId(track: PlaylistTrack | null): string | null {
  if (!track) return null;
  const candidate = track as PlaylistTrack & {
    youtubeVideoId?: string | null;
    youtube_video_id?: string | null;
    videoId?: string | null;
  };
  const rawId =
    candidate.youtubeVideoId ??
    candidate.youtube_video_id ??
    candidate.videoId ??
    null;
  return typeof rawId === "string" && rawId.trim().length > 0
    ? rawId.trim()
    : null;
}

interface PlayerContextValue {
  currentTrack: PlaylistTrack | null;
  queue: PlaylistTrack[];
  activeVideoId: string | null;
  isPlaying: boolean;
  hasPreviousTrack: boolean;
  hasNextTrack: boolean;
  playTrack: (track: PlaylistTrack, trackList?: PlaylistTrack[]) => void;
  playNext: () => void;
  playPrevious: () => void;
  togglePlayPause: () => void;
  setIsPlaying: (playing: boolean) => void;
  closePlayer: () => void;
}

const PlayerContext = createContext<PlayerContextValue | undefined>(undefined);

export function PlayerProvider({ children }: { children: ReactNode }) {
  const [currentTrack, setCurrentTrack] = useState<PlaylistTrack | null>(null);
  const [queue, setQueue] = useState<PlaylistTrack[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);

  const activeVideoId = useMemo(
    () => resolveYoutubeVideoId(currentTrack),
    [currentTrack]
  );

  const currentIndex = useMemo(() => {
    if (!currentTrack || queue.length === 0) return -1;
    return queue.findIndex((item) => item.id === currentTrack.id);
  }, [currentTrack, queue]);

  const hasPreviousTrack = currentIndex > 0;
  const hasNextTrack =
    currentIndex !== -1 && currentIndex + 1 < queue.length;

  function playTrack(track: PlaylistTrack, trackList?: PlaylistTrack[]) {
    setCurrentTrack(track);
    setIsPlaying(true);
    if (trackList) {
      setQueue(trackList);
    }
  }

  function playNext() {
    if (!hasNextTrack) return;
    setCurrentTrack(queue[currentIndex + 1]);
    setIsPlaying(true);
  }

  function playPrevious() {
    if (!hasPreviousTrack) return;
    setCurrentTrack(queue[currentIndex - 1]);
    setIsPlaying(true);
  }

  function togglePlayPause() {
    if (!currentTrack) return;
    setIsPlaying((prev) => !prev);
  }

  function closePlayer() {
    setCurrentTrack(null);
    setIsPlaying(false);
  }

  return (
    <PlayerContext.Provider
      value={{
        currentTrack,
        queue,
        activeVideoId,
        isPlaying,
        hasPreviousTrack,
        hasNextTrack,
        playTrack,
        playNext,
        playPrevious,
        togglePlayPause,
        setIsPlaying,
        closePlayer,
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) {
    throw new Error("usePlayer harus dipakai di dalam PlayerProvider");
  }
  return ctx;
}