
import { Suspense } from "react";
import { notFound } from "next/navigation";

import { PlaylistHeader } from "@/components/playlist/PlaylistHeader";
import { MoodPanel } from "@/components/playlist/MoodPanel";
import { MusicNuancePanel } from "@/components/playlist/MusicNuancePanel";
import { TrackList } from "@/components/playlist/TrackList";
import { PlaylistLoading } from "@/components/playlist/PlaylistLoading";
import { getMockPlaylist } from "@/mock/mockPlaylist";

interface PlaylistPageProps {
  params: Promise<{ id: string }>;
}

async function PlaylistContent({
  params,
}: PlaylistPageProps) {
  const { id } = await params;

  // TO DO: getPlaylistById(id)
  const playlist = getMockPlaylist(id);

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

export default function PlaylistPage({
  params,
}: PlaylistPageProps) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 pb-24 sm:px-6 sm:py-12 sm:pb-24">
      <Suspense fallback={<PlaylistLoading />}>
        <PlaylistContent params={params} />
      </Suspense>
    </div>
  );
}
