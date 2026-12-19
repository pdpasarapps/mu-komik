import HomePageClient from "./homepage-client";
import { getHomepageArticles, getHomepageCatalog, selectInitialHomepageComics } from "@/lib/homepage-data";

// Homepage is statically cached and refreshed in the background; the client
// also refreshes catalog data on mount so visitors never stay on a stale build.
export const revalidate = 300;

export default async function HomePage() {
  const [catalog, articles] = await Promise.all([getHomepageCatalog(), getHomepageArticles()]);
  const initialComics = selectInitialHomepageComics(catalog.comics);
  return <HomePageClient {...catalog} comics={initialComics} articles={articles} />;
}
