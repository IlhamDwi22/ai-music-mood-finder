-- CreateEnum
CREATE TYPE "PlaylistIntent" AS ENUM ('ACCOMPANY', 'TRANSFORM');

-- CreateEnum
CREATE TYPE "FeedbackRating" AS ENUM ('MATCHED', 'NOT_MATCHED');

-- CreateEnum
CREATE TYPE "CatalogStatus" AS ENUM ('CANDIDATE', 'NEEDS_REVIEW', 'READY', 'REJECTED');

-- CreateTable
CREATE TABLE "Song" (
    "id" UUID NOT NULL,
    "sourceTrackId" TEXT,
    "title" TEXT NOT NULL,
    "artist" TEXT NOT NULL,
    "album" TEXT,
    "durationSeconds" INTEGER,
    "releaseYear" INTEGER,
    "energy" DOUBLE PRECISION,
    "valence" DOUBLE PRECISION,
    "tempoBpm" DOUBLE PRECISION,
    "acousticness" DOUBLE PRECISION,
    "moodTags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "genreTags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "language" TEXT,
    "youtubeVideoId" TEXT,
    "youtubeUrl" TEXT,
    "youtubeVerified" BOOLEAN NOT NULL DEFAULT false,
    "sourceName" TEXT,
    "sourceUrl" TEXT,
    "sourceLicense" TEXT,
    "attribution" TEXT,
    "featureMethod" TEXT,
    "featureConfidence" DOUBLE PRECISION,
    "catalogStatus" "CatalogStatus" NOT NULL DEFAULT 'CANDIDATE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Song_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MoodSession" (
    "id" UUID NOT NULL,
    "currentEmotion" TEXT NOT NULL,
    "targetState" TEXT NOT NULL,
    "intent" "PlaylistIntent" NOT NULL,
    "valenceCurrent" DOUBLE PRECISION NOT NULL,
    "arousalCurrent" DOUBLE PRECISION NOT NULL,
    "valenceTarget" DOUBLE PRECISION NOT NULL,
    "arousalTarget" DOUBLE PRECISION NOT NULL,
    "moodTags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "languageNotes" TEXT,
    "riskFlag" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MoodSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Playlist" (
    "id" UUID NOT NULL,
    "moodSessionId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Playlist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlaylistItem" (
    "id" UUID NOT NULL,
    "playlistId" UUID NOT NULL,
    "songId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "explanation" TEXT,

    CONSTRAINT "PlaylistItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Feedback" (
    "id" UUID NOT NULL,
    "playlistId" UUID NOT NULL,
    "rating" "FeedbackRating" NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Feedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Song_sourceTrackId_key" ON "Song"("sourceTrackId");

-- CreateIndex
CREATE UNIQUE INDEX "Song_youtubeVideoId_key" ON "Song"("youtubeVideoId");

-- CreateIndex
CREATE INDEX "Song_artist_idx" ON "Song"("artist");

-- CreateIndex
CREATE INDEX "Song_energy_valence_idx" ON "Song"("energy", "valence");

-- CreateIndex
CREATE INDEX "Song_tempoBpm_idx" ON "Song"("tempoBpm");

-- CreateIndex
CREATE INDEX "Song_catalogStatus_idx" ON "Song"("catalogStatus");

-- CreateIndex
CREATE INDEX "Playlist_moodSessionId_idx" ON "Playlist"("moodSessionId");

-- CreateIndex
CREATE INDEX "PlaylistItem_songId_idx" ON "PlaylistItem"("songId");

-- CreateIndex
CREATE UNIQUE INDEX "PlaylistItem_playlistId_position_key" ON "PlaylistItem"("playlistId", "position");

-- CreateIndex
CREATE INDEX "Feedback_playlistId_idx" ON "Feedback"("playlistId");

-- AddForeignKey
ALTER TABLE "Playlist" ADD CONSTRAINT "Playlist_moodSessionId_fkey" FOREIGN KEY ("moodSessionId") REFERENCES "MoodSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlaylistItem" ADD CONSTRAINT "PlaylistItem_playlistId_fkey" FOREIGN KEY ("playlistId") REFERENCES "Playlist"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlaylistItem" ADD CONSTRAINT "PlaylistItem_songId_fkey" FOREIGN KEY ("songId") REFERENCES "Song"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_playlistId_fkey" FOREIGN KEY ("playlistId") REFERENCES "Playlist"("id") ON DELETE CASCADE ON UPDATE CASCADE;
