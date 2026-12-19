import { describe, expect, it } from "vitest";
import { INITIAL_HOMEPAGE_CATALOG_SIZE, selectInitialHomepageComics, type HomepageComic } from "@/lib/homepage-data";

function makeComic(index: number, overrides: Partial<HomepageComic> = {}): HomepageComic {
  return {
    id: `comic-${index}`,
    title: `Komik ${index}`,
    slug: `komik-${index}`,
    contributor: "",
    genre: "Fantasy",
    target_device: "all",
    coverUrl: null,
    creator: "Kreator",
    creatorHandle: null,
    creatorProfilePublic: false,
    latestChapter: { id: `chapter-${index}`, title: "Bab 1", chapter_number: 1, published_at: `2026-01-${String((index % 28) + 1).padStart(2, "0")}T00:00:00.000Z` },
    chapterCount: 1,
    kidsModeApproved: false,
    kidsAgeRange: null,
    ...overrides,
  };
}

describe("selectInitialHomepageComics", () => {
  it("returns the catalog untouched when it fits on the first page", () => {
    const comics = Array.from({ length: INITIAL_HOMEPAGE_CATALOG_SIZE }, (_, index) => makeComic(index));
    expect(selectInitialHomepageComics(comics)).toBe(comics);
    expect(selectInitialHomepageComics([])).toEqual([]);
  });

  it("keeps the first page, the latest highlights, and the ongoing highlights in catalog order", () => {
    const comics = Array.from({ length: 30 }, (_, index) => makeComic(index));
    // Newest published chapter sits far beyond the first catalog page.
    comics[27] = makeComic(27, { latestChapter: { id: "chapter-27", title: "Terbaru", chapter_number: 3, published_at: "2026-12-31T00:00:00.000Z" } });
    // Longest running series also sits beyond the first catalog page.
    comics[24] = makeComic(24, { chapterCount: 9 });

    const initial = selectInitialHomepageComics(comics);
    const initialIds = initial.map((comic) => comic.id);

    for (let index = 0; index < INITIAL_HOMEPAGE_CATALOG_SIZE; index += 1) {
      expect(initialIds).toContain(`comic-${index}`);
    }
    expect(initialIds).toContain("comic-27");
    expect(initialIds).toContain("comic-24");
    expect(initialIds).not.toContain("comic-29");
    expect(initialIds).toEqual([...initialIds].sort((a, b) => Number(a.split("-")[1]) - Number(b.split("-")[1])));
  });

  it("limits the highlights to four latest and four ongoing comics", () => {
    const comics = Array.from({ length: 20 }, (_, index) => makeComic(index, {
      latestChapter: null,
      chapterCount: 1,
    }));
    for (let index = 12; index < 20; index += 1) {
      comics[index] = makeComic(index, {
        latestChapter: { id: `chapter-${index}`, title: "Bab", chapter_number: 2, published_at: `2026-02-${String(index).padStart(2, "0")}T00:00:00.000Z` },
        chapterCount: 2 + index,
      });
    }

    const initialIds = selectInitialHomepageComics(comics).map((comic) => comic.id);

    // 12 first-page comics + the 4 latest (19, 18, 17, 16), which also have the highest chapter counts.
    expect(initialIds).toHaveLength(16);
    expect(initialIds.slice(12)).toEqual(["comic-16", "comic-17", "comic-18", "comic-19"]);
  });

  it("does not treat singletons or missing chapters as ongoing highlights", () => {
    const comics = Array.from({ length: 20 }, (_, index) => makeComic(index, {
      latestChapter: null,
      chapterCount: index < 12 ? 1 : 1,
    }));
    comics[19] = makeComic(19, { latestChapter: { id: "chapter-19", title: "Bab", chapter_number: 1, published_at: null }, chapterCount: 1 });

    const initialIds = selectInitialHomepageComics(comics).map((comic) => comic.id);

    expect(initialIds).toHaveLength(13);
    expect(initialIds).toContain("comic-19");
  });
});
