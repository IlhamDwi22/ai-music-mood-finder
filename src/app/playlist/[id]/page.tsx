import { Suspense } from "react";
import { notFound } from "next/navigation";

import { MoodPanel } from "@/components/playlist/MoodPanel";
import { MusicNuancePanel } from "@/components/playlist/MusicNuancePanel";
import { PlaylistHeader } from "@/components/playlist/PlaylistHeader";
import { PlaylistLoading } from "@/components/playlist/PlaylistLoading";
import { TrackList } from "@/components/playlist/TrackList";
import { AppError } from "@/lib/errors";
import { mapGeneratedPlaylistToResult } from "@/lib/playlist-mapper";
import { getMockPlaylist } from "@/mock/mockPlaylist";
import { getPlaylistById } from "@/services/playlist.service";
import type { PlaylistResult } from "@/types/mood";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK !== "false";

async function loadPlaylistById(id: string): Promise<PlaylistResult | null> {
  if (USE_MOCK) {
    return getMockPlaylist(id);
  }

  if (!UUID_RE.test(id)) {
    return null;
  }

  try {
    const dto = await getPlaylistById(id);
    return mapGeneratedPlaylistToResult(dto);
  } catch (error) {
    if (error instanceof AppError && error.statusCode === 404) {
      return null;
    }
    throw error;
  }
}

interface PlaylistPageProps {
  params: Promise<{ id: string }>;
}

async function PlaylistContent({ params }: PlaylistPageProps) {
  const { id } = await params;
  const playlist = await loadPlaylistById(id);

  if (!playlist) {
    notFound();
  }

  return (
    <div className="space-y-8">
      <PlaylistHeader playlist={playlist} />

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <TrackList tracks={playlist.tracks} />
        </div>

        <aside className="min-w-0 space-y-6">
          <MoodPanel mood={playlist.mood} />

          <MusicNuancePanel nuance={playlist.nuance} />
        </aside>
      </div>
    </div>
  );
}

export default function PlaylistPage({ params }: PlaylistPageProps) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 pb-24 sm:px-6 sm:py-12 sm:pb-24">
      <Suspense fallback={<PlaylistLoading />}>
        <PlaylistContent params={params} />
      </Suspense>
    </div>
  );
}
