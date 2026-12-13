"use strict";

const fallbackChannels = require("../public/kinogo-fallback.json");

const SITE = "https://start.kinogo.tm";
const PLAYER = "https://api.datavex.ws";
const PAGE_COUNT = 3;
const BATCH_SIZE = 4;
const GENRES = [
  { path: "boevik", id: "kinogo-action", name: "Кино · Боевики", logo: "Б", accent: "#ff986d" },
  { path: "komedija", id: "kinogo-comedy", name: "Кино · Комедии", logo: "К", accent: "#ffd477" },
  { path: "fantastika", id: "kinogo-sci-fi", name: "Кино · Фантастика", logo: "Ф", accent: "#79c7ff" }
];

function httpsUrl(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value, SITE);
    return url.protocol === "https:" && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

async function fetchHtml(url) {
  try {
    const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(12000) });
    if (response.ok && response.headers.get("content-type")?.includes("text/html")) return response.text();
    await response.body?.cancel();
  } catch {
    // An unavailable listing or film can be skipped without losing the other channels.
  }
  return "";
}

async function listings(category) {
  const pages = await Promise.all(Array.from({ length: PAGE_COUNT }, (_, index) =>
    fetchHtml(SITE + "/" + category + "/" + (index ? "page/" + (index + 1) + "/" : ""))));
  const films = new Set();
  for (const html of pages) {
    for (const card of html.matchAll(/<article\b[^>]*class=["']shortStory["'][^>]*>([\s\S]*?)<\/article>/gi)) {
      for (const link of card[1].matchAll(/\bhref=["']([^"']+)["']/gi)) {
        const url = httpsUrl(link[1]);
        if (url?.origin === SITE && /^\/filmy\/\d+-[^/]+\.html$/.test(url.pathname)) {
          films.add(SITE + url.pathname);
        }
      }
    }
  }
  return Array.from(films);
}

function movieMetadata(html) {
  for (const script of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(script[1]);
      if (data?.["@type"] === "Movie") return data;
    } catch {
      // A separate block on the page may still contain valid movie metadata.
    }
  }
  return null;
}

function runtimeMinutes(html, duration) {
  const runtime = html.match(/Продолжительность:\s*<\/div>\s*<div\b[^>]*>([^<]+)/i)?.[1] || "";
  const hours = Number(runtime.match(/(\d+)\s*(?:ч|h)/i)?.[1]) || 0;
  const minutes = Number(runtime.match(/(\d+)\s*(?:мин|min)/i)?.[1]) || 0;
  const clock = runtime.match(/(\d{1,2}):(\d{2})/);
  const iso = String(duration || "").match(/^PT(?:(\d+)H)?(?:(\d+)M)?/i);
  const structured = 60 * (Number(iso?.[1]) || 0) + (Number(iso?.[2]) || 0);
  const value = 60 * hours + minutes || (clock && 60 * Number(clock[1]) + Number(clock[2])) ||
    (structured >= 40 ? structured : 100);
  return Math.min(value, 1440);
}

async function movieSlot(url, allowAdult) {
  const html = await fetchHtml(url);
  const movie = movieMetadata(html);
  if (typeof movie?.name !== "string" || !movie.name.trim()) return null;

  const genres = (Array.isArray(movie.genre) ? movie.genre : [movie.genre]).filter(genre => typeof genre === "string");
  const rating = typeof movie.contentRating === "string" ? movie.contentRating : "";
  if (!allowAdult && (movie.isFamilyFriendly === false || /18\+|NC-17|^R\+$/i.test(rating) ||
      genres.some(genre => /^(?:эротика|для взрослых)$/i.test(genre.trim())))) return null;

  const embed = httpsUrl(movie.video?.embedUrl);
  if (embed?.origin !== PLAYER || !/^\/embed\/movie\/\d+\/?$/.test(embed.pathname)) return null;
  const player = await fetchHtml(embed.href);
  if (!player.includes("listen-player.js")) return null;

  const year = Number(movie.dateCreated) || null;
  return {
    durationMinutes: runtimeMinutes(html, movie.duration),
    program: {
      id: url.match(/\/filmy\/(\d+)-/)[1],
      title: movie.name.trim().replace(/\s+\(\d{4}\)$/, ""),
      genre: genres.join(" · ") || "Кино",
      year,
      ageRating: rating,
      posterUrl: httpsUrl(movie.image)?.href || "",
      embedUrl: embed.href,
      source: "Kinogo"
    }
  };
}

async function kinogoChannels(allowAdult) {
  const movies = new Map();
  async function collect(category, limit) {
    const urls = await listings(category);
    const blocks = [];
    for (let index = 0; index < urls.length && blocks.length < limit; index += BATCH_SIZE) {
      const batch = await Promise.all(urls.slice(index, index + BATCH_SIZE).map(url => {
        if (!movies.has(url)) movies.set(url, movieSlot(url, allowAdult));
        return movies.get(url);
      }));
      blocks.push(...batch.filter(Boolean).slice(0, limit - blocks.length).map(slot => [slot]));
    }
    return blocks;
  }

  const channels = [];
  for (const genre of GENRES) {
    channels.push({
      ...genre,
      glyph: genre.logo,
      background: "linear-gradient(145deg, #362c43, #1c1729)",
      blocks: await collect(genre.path, 10)
    });
  }

  const general = await collect("filmy", 12);
  const mixed = new Map([...general, ...channels.flatMap(channel => channel.blocks)]
    .map(block => [block[0].program.id, block]));
  const current = [{
    id: "kinogo", name: "Кино · Kinogo", logo: "К", glyph: "К", accent: "#efa98a",
    background: "linear-gradient(145deg, #50352f, #201824)",
    blocks: Array.from(mixed.values()).slice(0, 20)
  }, ...channels];
  return current.map((channel) => {
    if (channel.blocks.length) return channel;
    const fallback = fallbackChannels.find((item) => item.id === channel.id);
    if (!fallback) return channel;
    console.warn("  ! " + channel.name + ": сайт недоступен, использую запасную подборку");
    return fallback;
  });
}

module.exports = { kinogoChannels };
