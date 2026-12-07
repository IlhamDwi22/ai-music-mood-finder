
export function PlaylistLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      className="space-y-8"
    >
      <span className="sr-only">
        Sedang menyiapkan playlist...
      </span>

      <div
        aria-hidden="true"
        className="space-y-8 motion-safe:animate-pulse"
      >
        {/* Header skeleton */}
        <div className="space-y-6">
          <div className="h-4 w-36 rounded bg-border-subtle" />

          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="h-24 w-24 shrink-0 rounded-2xl bg-border-subtle sm:h-32 sm:w-32" />

            <div className="flex-1 space-y-3">
              <div className="h-3 w-40 max-w-full rounded bg-border-subtle" />

              <div className="h-8 w-3/4 rounded bg-border-subtle" />

              <div className="h-4 w-full rounded bg-border-subtle" />

              <div className="h-4 w-2/3 rounded bg-border-subtle" />

              <div className="flex flex-wrap gap-2">
                {[1, 2, 3].map((item) => (
                  <div
                    key={item}
                    className="h-7 w-16 rounded-full bg-border-subtle"
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Track list skeleton */}
          <div className="rounded-2xl border border-border-subtle bg-card p-4 sm:p-6 lg:col-span-2">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-xl bg-border-subtle" />

              <div className="flex-1 space-y-2">
                <div className="h-5 w-28 rounded bg-border-subtle" />
                <div className="h-3 w-40 max-w-full rounded bg-border-subtle" />
              </div>
            </div>

            <div className="mt-5 divide-y divide-border-subtle border-t border-border-subtle">
              {[1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="space-y-3 py-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-3 w-4 rounded bg-border-subtle" />

                    <div className="h-10 w-10 shrink-0 rounded-lg bg-border-subtle" />

                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="h-4 w-3/4 rounded bg-border-subtle" />
                      <div className="h-3 w-1/2 rounded bg-border-subtle" />
                    </div>

                    <div className="h-3 w-8 rounded bg-border-subtle" />

                    <div className="h-8 w-8 shrink-0 rounded-full bg-border-subtle" />
                  </div>

                  <div className="h-16 rounded-xl bg-surface" />
                </div>
              ))}
            </div>
          </div>

          {/* Mood and music nuance skeleton */}
          <div className="space-y-6">
            {[1, 2].map((item) => (
              <div
                key={item}
                className="space-y-5 rounded-2xl border border-border-subtle bg-card p-5 sm:p-6"
              >
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 shrink-0 rounded-xl bg-border-subtle" />

                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-full rounded bg-border-subtle" />
                    <div className="h-3 w-2/3 rounded bg-border-subtle" />
                  </div>
                </div>

                <div className="space-y-3 border-t border-border-subtle pt-5">
                  <div className="h-3 w-1/2 rounded bg-border-subtle" />
                  <div className="h-4 w-3/4 rounded bg-border-subtle" />
                  <div className="h-16 rounded-xl bg-surface" />
                  <div className="h-3 w-2/3 rounded bg-border-subtle" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
