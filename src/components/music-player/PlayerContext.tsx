"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import type { PlaylistTrack } from "@/types/mood";

interface PlayerContextValue {
  currentTrack: PlaylistTrack | null;
  queue: PlaylistTrack[];
  playTrack: (track: PlaylistTrack, trackList?: PlaylistTrack[]) => void;
  playNext: () => void;
  playPrevious: () => void;
  closePlayer: () => void;
}

const PlayerContext = createContext<PlayerContextValue | undefined>(undefined);

export function PlayerProvider({ children }: { children: ReactNode }) {
  const [currentTrack, setCurrentTrack] = useState<PlaylistTrack | null>(null);
  const [queue, setQueue] = useState<PlaylistTrack[]>([]);

  function playTrack(track: PlaylistTrack, trackList?: PlaylistTrack[]) {
    setCurrentTrack(track);
    if (trackList) {
      setQueue(trackList);
    }
  }

  function playNext() {
    if (!currentTrack || queue.length === 0) return;
    const idx = queue.findIndex((item) => item.id === currentTrack.id);
    if (idx !== -1 && idx + 1 < queue.length) {
      setCurrentTrack(queue[idx + 1]);
    }
  }

  function playPrevious() {
    if (!currentTrack || queue.length === 0) return;
    const idx = queue.findIndex((item) => item.id === currentTrack.id);
    if (idx > 0) {
      setCurrentTrack(queue[idx - 1]);
    }
  }

  function closePlayer() {
    setCurrentTrack(null);
  }

  return (
    <PlayerContext.Provider
      value={{
        currentTrack,
        queue,
        playTrack,
        playNext,
        playPrevious,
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