"use strict";
const fs = require("node:fs");
const path = require("node:path");

const API_BASE = "https://www.aniliberty.top/api/v1";
const SITE_URL = "https://www.aniliberty.top";
const PROGRAM_LIMIT = 20;

function absoluteUrl(value) {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value, SITE_URL);
    return url.protocol === "https:" ? url.href : "";
  } catch { return ""; }
}

function normalizeRelease(release, generatedAt) {
  const episode = release.latest_episode;
  if (!episode || release.is_blocked_by_copyrights || release.is_blocked_by_geo) return null;

  const publishedAt = Date.parse(episode.published_at || "");
  const streamUrl = absoluteUrl(episode.hls_720) || absoluteUrl(episode.hls_480);
  
  if (!Number.isFinite(publishedAt) || publishedAt > Date.parse(generatedAt) || !streamUrl) return null;

  const genres = Array.isArray(release.genres) ? release.genres.map((g) => g.name || g.title).filter(Boolean) : [];
  const poster = release.poster && (release.poster.optimized || release.poster);
  const posterUrl = poster && typeof poster === "object" ? poster.src || poster.preview : poster;
  const duration = Number(episode.duration);

  return {
    id: String(episode.id),
    title: release.name && release.name.main ? release.name.main : "Аниме",
    genre: genres.join(" · ") || "Разное",
    year: Number(release.year) || null,
    ageRating: (release.age_rating && (release.age_rating.value || release.age_rating.description)) || "",
    posterUrl: absoluteUrl(posterUrl),
    playbackUrl: streamUrl,
    episodeName: episode.name || "",
    episode: Number(episode.ordinal) || 0,
    publishedAt: new Date(publishedAt).toISOString(),
    durationMinutes: Math.ceil((Number.isFinite(duration) && duration > 0 ? duration : 1440) / 60) || 24
  };
}

function buildSchedule(programs) {
  const scheduled = [];
  let currentStart = 0;
  let cycle = 0;
  if (!programs.length) return [];
  while (currentStart < 1440) {
    for (const prog of programs) {
      if (currentStart >= 1440) break;
      const duration = Math.min(prog.durationMinutes, 1440 - currentStart);
      scheduled.push({ ...prog, id: prog.id + "-cyc-" + cycle + "-" + Math.random().toString(36).substring(7), startMinute: currentStart, durationMinutes: duration });
      currentStart += duration;
    }
    cycle++;
  }
  return scheduled;
}

async function fetchAniLiberty(endpoint) {
  try {
    const res = await fetch(API_BASE + endpoint, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20000) });
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
}

async function generateLineup(outputDirectory) {
  const generatedAt = new Date().toISOString();
  const channels = [];

  console.log("Запрос Онгоингов...");
  const latestData = await fetchAniLiberty("/anime/releases/latest?limit=30");
  const latestPrograms = (latestData || []).map(r => normalizeRelease(r, generatedAt)).filter(Boolean).slice(0, PROGRAM_LIMIT);
  if (latestPrograms.length > 0) {
    channels.push({ id: "onging", name: "Онгоинг ТВ", logo: "新", glyph: "新", accent: "#8fc7ff", background: "linear-gradient(145deg, #23476a, #111b2d)", programs: buildSchedule(latestPrograms) });
  }

  console.log("Запрос Топа и Фильмов...");
  const catalogData = await fetchAniLiberty("/anime/catalog/releases?limit=50&sorting=2");
  const catalogPrograms = (catalogData?.data || []).map(r => normalizeRelease(r, generatedAt)).filter(Boolean);
  
  const topPrograms = [...catalogPrograms].slice(0, PROGRAM_LIMIT);
  if (topPrograms.length > 0) {
    channels.push({ id: "top", name: "Топ аниме ТВ", logo: "皇", glyph: "皇", accent: "#ffcf9b", background: "linear-gradient(145deg, #665044, #24202b)", programs: buildSchedule(topPrograms) });
  }

  const movieData = await fetchAniLiberty("/anime/catalog/releases?limit=30&f_types=MOVIE");
  const moviePrograms = (movieData?.data || []).map(r => normalizeRelease(r, generatedAt)).filter(Boolean).slice(0, PROGRAM_LIMIT);
  if (moviePrograms.length > 0) {
    channels.push({ id: "movies", name: "Полнометражки", logo: "映", glyph: "映", accent: "#ff8b8b", background: "linear-gradient(145deg, #6a2323, #2d1111)", programs: buildSchedule(moviePrograms) });
  }

  console.log("Создание каналов по жанрам...");
  const genresData = await fetchAniLiberty("/anime/catalog/references/genres");
  const genres = (genresData || []).slice(0, 8);

  for (const g of genres) {
    const genreAnime = catalogPrograms.filter(p => p.genre.includes(g.name)).slice(0, PROGRAM_LIMIT);
    if (genreAnime.length >= 3) {
      channels.push({
        id: "genre-" + g.id, name: g.name, logo: g.name.charAt(0), glyph: g.name.charAt(0), accent: "#bd8cff", background: "linear-gradient(145deg, #382d61, #171827)", programs: buildSchedule(genreAnime)
      });
    }
  }

  channels.push({
    id: "yummy", name: "YummyAnime TV", logo: "Y", glyph: "Y", accent: "#ff8b8b", background: "linear-gradient(145deg, #5c2a2a, #221010)",
    programs: buildSchedule(latestPrograms)
  });

  if (channels.length === 0) throw new Error("Не удалось собрать ни одного канала.");

  const lineup = { version: 1, timezone: "local", generatedAt, channels };

  fs.mkdirSync(path.join(outputDirectory, "api", "v1"), { recursive: true });
  fs.writeFileSync(path.join(outputDirectory, "api", "v1", "guide.json"), JSON.stringify(lineup, null, 2) + "\n");
  fs.writeFileSync(path.join(outputDirectory, "lineup-data.js"), "window.ANIME_TV_LINEUP = " + JSON.stringify(lineup) + ";\n");
  console.log("✅ Успешно сгенерировано " + channels.length + " каналов!");
}

const outputDirectory = path.resolve(process.argv[2] || ".");
generateLineup(outputDirectory).catch((e) => { console.error("Ошибка:", e.message); process.exitCode = 1; });
