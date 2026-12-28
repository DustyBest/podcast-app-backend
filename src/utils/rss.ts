import Parser from "rss-parser";

const parser = new Parser();

const feeds = [
    'https://audioboom.com/channels/5023446.rss', // AP Newswatch
    'https://video-api.wsj.com/podcast/rss/wsj/minute-briefing?_gl=1*ss93nb*_gcl_au*Njg3ODY2MzcuMTc1NDQ0MzM2Ng..*_ga*MTU1ODM5Njk0OS4xNzU0NDQzMzY2*_ga_K2H7B9JRSS*czE3NTQ0NDMzNjYkbzEkZzEkdDE3NTQ0NDM1MzQkajMzJGwwJGgxNTUzNjgwMzkw',
    'https://video-api.wsj.com/podcast/rss/wsj/whats-news?_gl=1*1b1cqvz*_gcl_au*Njg3ODY2MzcuMTc1NDQ0MzM2Ng..*_ga*MTU1ODM5Njk0OS4xNzU0NDQzMzY2*_ga_K2H7B9JRSS*czE3NTQ0NDMzNjYkbzEkZzEkdDE3NTQ0NDM1MDkkajU4JGwwJGgxNTUzNjgwMzkw',
    'https://feeds.npr.org/500005/podcast.xml', // NPR News Now
    'https://podcast.voice.api.bbci.co.uk/rss/audio/p002vsmz?api_key=JqAy8fGqi8lpxLsr3WaGxyG31AZ5URMr',
    'https://feeds.megaphone.fm/ign-game-entertainment-news',
    'https://feed.podbean.com/ittybittygamingnews/feed.xml', // Itty Bitty Gaming News
    'https://video-api.wsj.com/podcast/rss/wsj/tech-news-briefing',
    'https://feeds.publicradio.org/public_feeds/marketplace-tech', // Marketplace Tech
    'https://hashtagtrending.libsyn.com/rss', // Hashtag Trending
    'https://feeds.npr.org/510325/podcast.xml', // The Indicator from Planet Money
    'https://feeds.npr.org/510351/podcast.xml', // Short Wave
    'https://feeds.megaphone.fm/ESP4070128464',
    'http://www3.nhk.or.jp/rj/podcast/rss/english.xml'
];

(async () => {
  for (const url of feeds) {
    try {
      const feed = await parser.parseURL(url);
      console.log(`Fetched: ${url}`);
    } catch (err) {
      console.error(`Error fetching ${url}:`, (err as Error).message);
    }
  }
})();

type Episode = {
  title: string | undefined;
  audioUrl: string;
  description: string | undefined;
  source: string | undefined;
  image: string | undefined;
  pubDate: string | undefined;
};

const CACHE_TTL_MS = 5 * 60 * 1000;

// Cached per feed, as promises, so simultaneous requests share one download.
// Failed feeds are not kept, so the next request tries them again.
const cache = new Map<string, { expires: number; episode: Promise<Episode | null> }>();

function getLatestEpisode(url: string): Promise<Episode | null> {
  const cached = cache.get(url);
  if (cached && cached.expires > Date.now()) return cached.episode;

  const entry = { expires: Infinity, episode: fetchLatestEpisode(url) };
  cache.set(url, entry);
  entry.episode.then(
    () => { entry.expires = Date.now() + CACHE_TTL_MS; },
    () => { cache.delete(url); }
  );
  return entry.episode;
}

async function fetchLatestEpisode(url: string): Promise<Episode | null> {
  const feed = await parser.parseURL(url);

  const showImage =
    feed.image?.url ||
    feed.itunes?.image ||
    (typeof feed.itunes?.image === 'string' ? feed.itunes.image : undefined);

  const latest = feed.items.sort((a, b) => {
    return new Date(b.pubDate ?? '').getTime() - new Date(a.pubDate ?? '').getTime();
  })[0];

  if (!latest?.enclosure?.url) {
    console.warn(`No audio URL for ${url}`);
    return null;
  }

  return {
    title: latest.title,
    audioUrl: latest.enclosure.url,
    description: latest.contentSnippet,
    source: feed.title,
    image: showImage,
    pubDate: latest.pubDate,
  };
}

export async function getEpisodes(): Promise<Episode[]> {
  const episodes = await Promise.all(
    feeds.map(async (url) => {
      try {
        return await getLatestEpisode(url);
      } catch (err) {
        console.error(`❌ Error fetching ${url}:`, (err as Error).message);
        return null;
      }
    })
  );

  return episodes.filter((episode): episode is Episode => episode !== null);
}
