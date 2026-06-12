/**
 * Generates SEO sitemaps for the Movies / TV section (/movies/*).
 * Pulls popular + top-rated + trending movies & TV from TMDB and writes
 * clean (NO BOM) XML sitemaps into /public, then wires them into the
 * sitemap index. Run: `node scripts/generate-movies-sitemap.mjs`
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(__dirname, "..", "public");
const SITE = "https://offanime.cc";
const TMDB_KEY = process.env.VITE_TMDB_API_KEY || "64b03fca3936439f3d3da531973e5ff9";
const TODAY = new Date().toISOString().slice(0, 10);

const URLSET_OPEN =
  '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
const URLSET_CLOSE = "</urlset>\n";

async function tmdb(endpoint, page = 1) {
  const url = `https://api.themoviedb.org/3${endpoint}?api_key=${TMDB_KEY}&language=en-US&page=${page}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`TMDB ${endpoint} p${page} -> ${res.status}`);
  return res.json();
}

function urlNode(loc, { changefreq = "weekly", priority = "0.7", lastmod = TODAY } = {}) {
  return (
    "  <url>\n" +
    `    <loc>${loc}</loc>\n` +
    `    <lastmod>${lastmod}</lastmod>\n` +
    `    <changefreq>${changefreq}</changefreq>\n` +
    `    <priority>${priority}</priority>\n` +
    "  </url>\n"
  );
}

async function collect(endpoint, type, pages) {
  const ids = new Map();
  for (let p = 1; p <= pages; p++) {
    try {
      const data = await tmdb(endpoint, p);
      for (const item of data.results || []) {
        if (item.id && (item.poster_path || item.backdrop_path)) {
          ids.set(item.id, { id: item.id, type });
        }
      }
    } catch (e) {
      console.warn("  skip:", e.message);
    }
  }
  return [...ids.values()];
}

async function main() {
  console.log("Fetching Movies/TV catalog from TMDB...");
  const [popMovies, topMovies, nowPlaying, popTV, topTV, airingTV] = await Promise.all([
    collect("/movie/popular", "movie", 20),
    collect("/movie/top_rated", "movie", 15),
    collect("/movie/now_playing", "movie", 5),
    collect("/tv/popular", "tv", 20),
    collect("/tv/top_rated", "tv", 15),
    collect("/tv/airing_today", "tv", 5),
  ]);

  // De-dup across all lists by `${type}-${id}`
  const all = new Map();
  for (const list of [popMovies, topMovies, nowPlaying, popTV, topTV, airingTV]) {
    for (const it of list) all.set(`${it.type}-${it.id}`, it);
  }
  const items = [...all.values()];
  console.log(`Collected ${items.length} unique Movies/TV titles.`);

  // Static movie section pages (high priority)
  const staticPages = [
    "/movies",
    "/movies/trending",
    "/movies/category/popular-movies",
    "/movies/category/top-movies",
    "/movies/category/now-playing",
    "/movies/category/popular-tv",
    "/movies/category/top-tv",
  ];

  // Chunk title URLs into files of 5000 (well under the 50k limit)
  const CHUNK = 5000;
  const chunks = [];
  for (let i = 0; i < items.length; i += CHUNK) chunks.push(items.slice(i, i + CHUNK));

  const movieSitemapFiles = [];

  // First file also carries the static movie pages at top priority
  chunks.forEach((chunk, idx) => {
    const file = `sitemap-movies-${idx + 1}.xml`;
    let body = URLSET_OPEN;
    if (idx === 0) {
      body += urlNode(`${SITE}/movies`, { changefreq: "daily", priority: "0.9" });
      for (const sp of staticPages.slice(1)) {
        body += urlNode(`${SITE}${sp}`, { changefreq: "daily", priority: "0.8" });
      }
    }
    for (const it of chunk) {
      body += urlNode(`${SITE}/movies/${it.type}/${it.id}`, {
        changefreq: "weekly",
        priority: "0.7",
      });
    }
    body += URLSET_CLOSE;
    fs.writeFileSync(path.join(PUBLIC, file), body, "utf8"); // utf8, no BOM
    movieSitemapFiles.push(file);
    console.log(`  wrote ${file} (${chunk.length} titles${idx === 0 ? " + static pages" : ""})`);
  });

  // Rebuild the master sitemap index: include ALL existing anime sitemaps
  // (page/genre/type + every sitemap-movie-N that physically exists) PLUS
  // the new Movies/TV sitemaps. NO BOM, with <lastmod>.
  const existing = fs
    .readdirSync(PUBLIC)
    .filter((f) => /^sitemap-/.test(f) && f.endsWith(".xml"));

  const animeCore = ["sitemap-page.xml", "sitemap-genre.xml", "sitemap-type.xml"].filter((f) =>
    existing.includes(f)
  );
  const animeMovieFiles = existing
    .filter((f) => /^sitemap-movie-\d+\.xml$/.test(f))
    .sort((a, b) => parseInt(a.match(/\d+/)) - parseInt(b.match(/\d+/)));

  const indexFiles = [...animeCore, ...animeMovieFiles, ...movieSitemapFiles];

  let index =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
  for (const f of indexFiles) {
    index += "  <sitemap>\n";
    index += `    <loc>${SITE}/${f}</loc>\n`;
    index += `    <lastmod>${TODAY}</lastmod>\n`;
    index += "  </sitemap>\n";
  }
  index += "</sitemapindex>\n";
  fs.writeFileSync(path.join(PUBLIC, "sitemap.xml"), index, "utf8"); // no BOM
  console.log(`\nRebuilt sitemap.xml index with ${indexFiles.length} sitemaps:`);
  console.log("  anime:", [...animeCore, ...animeMovieFiles].length, " movies/TV:", movieSitemapFiles.length);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
