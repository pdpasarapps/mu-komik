import { createPublicSupabaseClient } from "@/lib/seo";
import type { ComicTargetDevice } from "@/lib/comic-target-device";
import { getArticleCoverUrl } from "@/lib/article-cover";

export type HomepageArticle = {
  id: string;
  title: string;
  title_en: string;
  slug: string;
  excerpt: string;
  excerpt_en: string;
  category: string;
  category_en: string;
  coverUrl: string | undefined;
};

export type HomepageComic = {
  id: string;
  title: string;
  slug: string;
  contributor: string;
  genre: string;
  target_device: ComicTargetDevice;
  coverUrl: string | null;
  creator: string;
  creatorHandle: string | null;
  creatorProfilePublic: boolean;
  latestChapter: { id: string; title: string; chapter_number: number; published_at: string | null } | null;
  chapterCount: number;
  kidsModeApproved: boolean;
  kidsAgeRange: "4_6" | "7_9" | "10_12" | null;
};

export type ContinueReading = {
  comic: HomepageComic;
  chapterId: string;
  chapterTitle: string;
  chapterNumber: number;
  lastPage: number;
  pageCount: number;
};

export type HomepageCatalog = {
  comics: HomepageComic[];
  catalogState: "ready" | "empty" | "error";
  episodeLoadError: boolean;
  kidsCurationAvailable: boolean;
};

export async function getHomepageArticles(): Promise<HomepageArticle[]> {
  const supabase = createPublicSupabaseClient();
  if (!supabase) {
    console.error("Unable to load published articles for homepage: Supabase public environment variables are missing.");
    return [];
  }

  const { data, error } = await supabase
    .from("articles")
    .select("id, title, title_en, slug, excerpt, excerpt_en, category, category_en, cover_key")
    .eq("status", "published")
    .lte("published_at", new Date().toISOString())
    .order("published_at", { ascending: false })
    .limit(1);

  if (error) {
    console.error("Unable to load published articles for homepage:", error);
    return [];
  }

  return (data ?? []).map((article) => ({
    id: article.id,
    title: article.title,
    title_en: article.title_en,
    slug: article.slug,
    excerpt: article.excerpt,
    excerpt_en: article.excerpt_en,
    category: article.category,
    category_en: article.category_en,
    coverUrl: getArticleCoverUrl(article.cover_key),
  }));
}

export async function getHomepageCatalog(): Promise<HomepageCatalog> {
  const supabase = createPublicSupabaseClient();
  if (!supabase) {
    console.error("Unable to load published comics: Supabase public environment variables are missing.");
    return { comics: [], catalogState: "error", episodeLoadError: false, kidsCurationAvailable: false };
  }

  let { data, error } = await supabase
    .from("comics")
    .select("id, title, slug, genre, contributor, cover_key, target_device, profiles!comics_creator_id_fkey(id, public_handle, display_name, public_profile)")
    .eq("status", "published")
    .order("created_at", { ascending: false });

  if (error?.code === "42703") {
    const fallbackQuery = await supabase
      .from("comics")
      .select("id, title, slug, genre, contributor, cover_key, target_device, profiles!comics_creator_id_fkey(display_name)")
      .eq("status", "published")
      .order("created_at", { ascending: false });
    data = fallbackQuery.data as typeof data;
    error = fallbackQuery.error;
    if (error?.code === "42703") {
      const legacyQuery = await supabase
        .from("comics")
        .select("id, title, slug, genre, contributor, cover_key, profiles!comics_creator_id_fkey(display_name)")
        .eq("status", "published")
        .order("created_at", { ascending: false });
      data = legacyQuery.data as typeof data;
      error = legacyQuery.error;
    }
  }

  if (error) {
    console.error("Unable to load published comics:", error);
    return { comics: [], catalogState: "error", episodeLoadError: false, kidsCurationAvailable: false };
  }

  const rows = data ?? [];
  const comicIds = rows.map((comic) => comic.id);
  const [kidsCurationResult, chaptersResult] = comicIds.length
    ? await Promise.all([
      supabase
        .from("comic_kids_curation")
        .select("comic_id, age_range")
        .eq("review_status", "approved")
        .in("comic_id", comicIds),
      supabase
        .from("chapters")
        .select("id, comic_id, title, chapter_number, published_at")
        .in("comic_id", comicIds)
        .not("published_at", "is", null)
        .order("published_at", { ascending: false }),
    ])
    : [
      { data: [] as { comic_id: string; age_range: string | null }[], error: null },
      { data: [] as { id: string; comic_id: string; title: string; chapter_number: number; published_at: string | null }[], error: null },
    ];
  const kidsCurationRows = kidsCurationResult.data;
  const kidsCurationError = kidsCurationResult.error;
  if (kidsCurationError) console.error("Unable to load Kids Mode curation for homepage catalog:", kidsCurationError);
  const kidsCurationByComic = new Map((kidsCurationRows ?? []).map((row) => [
    row.comic_id,
    row.age_range as NonNullable<HomepageComic["kidsAgeRange"]>,
  ]));
  const chapterRows = chaptersResult.data;
  const chapterError = chaptersResult.error;
  if (chapterError) console.error("Unable to load published comic episodes:", chapterError);

  const chaptersByComic = new Map<string, NonNullable<HomepageComic["latestChapter"]>[]>();
  for (const chapter of chapterRows ?? []) {
    const comicChapters = chaptersByComic.get(chapter.comic_id) ?? [];
    comicChapters.push({
      id: chapter.id,
      title: chapter.title,
      chapter_number: chapter.chapter_number,
      published_at: chapter.published_at,
    });
    chaptersByComic.set(chapter.comic_id, comicChapters);
  }

  const publicUrl = process.env.NEXT_PUBLIC_R2_PUBLIC_URL;
  const comics: HomepageComic[] = rows.map((comic) => {
    const profiles = comic.profiles as { id?: string; public_handle?: string | null; display_name?: string; public_profile?: boolean } | { id?: string; public_handle?: string | null; display_name?: string; public_profile?: boolean }[] | null;
    const profile = Array.isArray(profiles) ? profiles[0] : profiles;
    const chapters = chaptersByComic.get(comic.id) ?? [];
    return {
      id: comic.id,
      title: comic.title,
      slug: comic.slug,
      contributor: comic.contributor?.trim() || "",
      genre: comic.genre,
      target_device: comic.target_device || "all",
      creator: profile?.display_name || "Kreator independen",
      creatorHandle: profile?.public_profile ? profile.public_handle || null : null,
      creatorProfilePublic: Boolean(profile?.public_profile),
      coverUrl: comic.cover_key && publicUrl ? `${publicUrl.replace(/\/$/, "")}/${comic.cover_key}` : null,
      latestChapter: chapters[0] ?? null,
      chapterCount: chapters.length,
      kidsModeApproved: !kidsCurationError && kidsCurationByComic.has(comic.id),
      kidsAgeRange: !kidsCurationError ? kidsCurationByComic.get(comic.id) ?? null : null,
    };
  });

  return {
    comics,
    catalogState: comics.length ? "ready" : "empty",
    episodeLoadError: Boolean(chapterError),
    kidsCurationAvailable: !kidsCurationError,
  };
}

export const INITIAL_HOMEPAGE_CATALOG_SIZE = 12;

// The statically rendered homepage only ships the cards it shows on first paint:
// the first catalog page plus the "latest" and "ongoing" highlights. The client
// fetches the full catalog after mount.
export function selectInitialHomepageComics(comics: HomepageComic[]): HomepageComic[] {
  if (comics.length <= INITIAL_HOMEPAGE_CATALOG_SIZE) return comics;
  const latestComics = comics
    .filter((comic) => comic.latestChapter)
    .sort((a, b) => new Date(b.latestChapter?.published_at || 0).getTime() - new Date(a.latestChapter?.published_at || 0).getTime())
    .slice(0, 4);
  const ongoingComics = [...comics]
    .sort((a, b) => b.chapterCount - a.chapterCount)
    .filter((comic) => comic.chapterCount > 1)
    .slice(0, 4);
  const initialIds = new Set([...comics.slice(0, INITIAL_HOMEPAGE_CATALOG_SIZE), ...latestComics, ...ongoingComics].map((comic) => comic.id));
  return comics.filter((comic) => initialIds.has(comic.id));
}
