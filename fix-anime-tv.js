"use strict";

const fs = require("node:fs");
const path = require("node:path");

// Создаем папку scripts, если ее нет
const scriptsDir = path.join(__dirname, "scripts");
if (!fs.existsSync(scriptsDir)) {
  fs.mkdirSync(scriptsDir, { recursive: true });
}

// 1. Восстановленный и адаптированный парсер AniLiberty
const generateLineupCode = `"use strict";

const fs = require("node:fs");
const path = require("node:path");

const API_URL = "https://www.aniliberty.top/api/v1/anime/releases/latest?limit=30";
const SITE_URL = "https://www.aniliberty.top";
const PROGRAM_LIMIT = 24;

function absoluteUrl(value) {
  if (typeof value !== "string" || !value.trim()) return "";
  const url = new URL(value, SITE_URL);
  return url.protocol === "https:" ? url.href : "";
}

function normalizeRelease(release, generatedAt) {
  const episode = release.latest_episode;
  if (!episode || release.is_blocked_by_copyrights || release.is_blocked_by_geo) {
    return null;
  }

  const publishedAt = Date.parse(episode.published_at || "");
  const streamUrl = absoluteUrl(episode.hls_720) || absoluteUrl(episode.hls_480);
  
  if (!Number.isFinite(publishedAt) || publishedAt > Date.parse(generatedAt) || !streamUrl) {
    return null;
  }

  const genres = Array.isArray(release.genres)
    ? release.genres.map((genre) => genre.name || genre.title || genre.description).filter(Boolean)
    : [];
  const poster = release.poster && (release.poster.optimized || release.poster);
  const posterUrl = poster && typeof poster === "object"
    ? poster.src || poster.preview || poster.thumbnail
    : poster;
  const duration = Number(episode.duration);

  return {
    id: String(episode.id),
    title: release.name && release.name.main ? release.name.main : "Аниме",
    genre: genres.join(" · ") || "Аниме",
    year: Number(release.year) || null,
    ageRating: (release.age_rating && (release.age_rating.value || release.age_rating.description)) || "",
    posterUrl: absoluteUrl(posterUrl),
    playbackUrl: streamUrl, // Новый app.js ищет именно это поле
    episodeName: episode.name || "",
    episode: Number(episode.ordinal) || 0,
    publishedAt: new Date(publishedAt).toISOString(),
    durationMinutes: Math.ceil((Number.isFinite(duration) && duration > 0 ? duration : 1440) / 60) || 24
  };
}

async function generateLineup(outputDirectory) {
  const response = await fetch(API_URL, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(25000)
  });
  
  if (!response.ok) {
    throw new Error("AniLiberty API returned HTTP " + response.status);
  }

  const releases = await response.json();
  if (!Array.isArray(releases)) {
    throw new Error("AniLiberty latest releases response was not a list");
  }

  const generatedAt = new Date().toISOString();
  const seenEpisodes = new Set();
  const rawPrograms = releases
    .map((release) => normalizeRelease(release, generatedAt))
    .filter((program) => {
      if (!program || seenEpisodes.has(program.id)) return false;
      seenEpisodes.add(program.id);
      return true;
    })
    .sort((left, right) => Date.parse(right.publishedAt) - Date.parse(left.publishedAt))
    .slice(0, PROGRAM_LIMIT);

  if (!rawPrograms.length) {
    throw new Error("AniLiberty API did not return any playable, published episodes");
  }

  // Новый app.js требует сетку с startMinute и durationMinutes.
  // Заполняем 24 часа (1440 минут) этими сериями по кругу.
  const scheduledPrograms = [];
  let currentStartMinute = 0;
  let cycle = 0;
  
  while (currentStartMinute < 1440 && rawPrograms.length > 0) {
    for (const prog of rawPrograms) {
      if (currentStartMinute >= 1440) break;
      const duration = Math.min(prog.durationMinutes, 1440 - currentStartMinute);
      scheduledPrograms.push({
        ...prog,
        id: prog.id + "-cycle-" + cycle,
        startMinute: currentStartMinute,
        durationMinutes: duration
      });
      currentStartMinute += duration;
    }
    cycle++;
  }

  // Оборачиваем в формат, который ожидает новый app.js
  const lineup = {
    version: 1,
    timezone: "local",
    generatedAt,
    channels: [
      {
        id: "aniliberty-live",
        name: "ANIME TV",
        logo: "A",
        glyph: "星",
        accent: "#bd8cff",
        background: "linear-gradient(145deg, #382d61, #171827)",
        programs: scheduledPrograms
      }
    ]
  };

  fs.mkdirSync(path.join(outputDirectory, "api", "v1"), { recursive: true });
  fs.writeFileSync(path.join(outputDirectory, "api", "v1", "guide.json"), JSON.stringify(lineup, null, 2) + "\\n");
  fs.writeFileSync(path.join(outputDirectory, "lineup-data.js"), "window.ANIME_TV_LINEUP = " + JSON.stringify(lineup) + ";\\n");

  console.log("Generated " + scheduledPrograms.length + " playable programmes for " + lineup.channels[0].name);
}

const outputDirectory = path.resolve(process.argv[2] || ".");
generateLineup(outputDirectory).catch((error) => {
  console.error("Could not generate the Anime TV lineup:", error.message);
  process.exitCode = 1;
});
`;

// 2. Локальный fallback, чтобы приложение не падало, если интернет отвалился
const localFallbackCode = `"use strict";

var guide = {
  version: 1,
  timezone: "local",
  channels: [
    {
      id: "aniliberty-live",
      name: "ANIME TV",
      logo: "A",
      glyph: "星",
      accent: "#bd8cff",
      background: "linear-gradient(145deg, #382d61, #171827)",
      programs: [
        {
          id: "demo-1",
          title: "Демо-ролик",
          genre: "Демо",
          ageRating: "0+",
          posterUrl: "",
          playbackUrl: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
          episodeName: "Тест",
          episode: 1,
          startMinute: 0,
          durationMinutes: 1440
        }
      ]
    }
  ]
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = guide;
}
if (typeof window !== "undefined") {
  window.ANIME_TV_LINEUP = guide;
}
`;

// Записываем файлы
fs.writeFileSync(path.join(scriptsDir, "generate-lineup.js"), generateLineupCode.trim());
fs.writeFileSync(path.join(__dirname, "lineup-data.js"), localFallbackCode.trim());

// Перезаписываем feed-config.js (ссылку на GitHub Pages оставляем твою, если она другая - поменяй тут)
const feedConfigCode = `window.ANIME_TV_LINEUP_URL = "https://kuralovsa.github.io/anime-tv/api/v1/guide.json";\n`;
fs.writeFileSync(path.join(__dirname, "feed-config.js"), feedConfigCode);

// Удаляем старый build-guide.js, если он есть, чтобы не мешался
const oldBuildGuide = path.join(scriptsDir, "build-guide.js");
if (fs.existsSync(oldBuildGuide)) {
  fs.unlinkSync(oldBuildGuide);
  console.log("Удален старый scripts/build-guide.js");
}

console.log("✅ Все файлы успешно созданы и обновлены!");
console.log("👉 Теперь сделай: git add . && git commit -m 'restore aniliberty' && git push");