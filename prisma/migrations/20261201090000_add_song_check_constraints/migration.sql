-- Non-destructive CHECK constraints for Song numerical features and READY invariants
ALTER TABLE "Song"
  ADD CONSTRAINT "Song_energy_range_check"
    CHECK ("energy" IS NULL OR ("energy" >= 0 AND "energy" <= 1)),
  ADD CONSTRAINT "Song_valence_range_check"
    CHECK ("valence" IS NULL OR ("valence" >= 0 AND "valence" <= 1)),
  ADD CONSTRAINT "Song_acousticness_range_check"
    CHECK ("acousticness" IS NULL OR ("acousticness" >= 0 AND "acousticness" <= 1)),
  ADD CONSTRAINT "Song_tempoBpm_positive_check"
    CHECK ("tempoBpm" IS NULL OR "tempoBpm" > 0),
  ADD CONSTRAINT "Song_featureConfidence_range_check"
    CHECK ("featureConfidence" IS NULL OR ("featureConfidence" >= 0 AND "featureConfidence" <= 1)),
  ADD CONSTRAINT "Song_ready_fields_check"
    CHECK (
      "catalogStatus" <> 'READY'
      OR (
        "energy" IS NOT NULL
        AND "valence" IS NOT NULL
        AND "tempoBpm" IS NOT NULL
        AND "acousticness" IS NOT NULL
        AND "youtubeVideoId" IS NOT NULL
        AND "youtubeVerified" = true
      )
    );
