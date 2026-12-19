import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache";
import { withRegionalCache } from "@opennextjs/cloudflare/overrides/incremental-cache/regional-cache";
import doQueue from "@opennextjs/cloudflare/overrides/queue/do-queue";
import doShardedTagCache from "@opennextjs/cloudflare/overrides/tag-cache/do-sharded-tag-cache";

// R2 is the writable incremental cache, the Durable Object queue performs
// background ISR and on-demand revalidation, and the sharded Durable Object
// tag cache tracks revalidatePath/revalidateTag calls so publish-time
// revalidation reaches the homepage and sitemap.
export default defineCloudflareConfig({
  incrementalCache: withRegionalCache(r2IncrementalCache, {
    mode: "long-lived",
  }),
  queue: doQueue,
  tagCache: doShardedTagCache({ baseShardSize: 4 }),
  // Serve cached ISR/SSG HTML straight from the cache layer instead of
  // invoking NextServer on every hit.
  enableCacheInterception: true,
});
