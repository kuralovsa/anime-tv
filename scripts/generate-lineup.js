"use strict";

// Генератор телепрограммы Anime TV.
// Берёт данные из публичного API AniLiberty и собирает каналы:
//   Онгоинги · Топ аниме · Фильмы · несколько жанровых каналов.
// Результат: <out>/api/v1/guide.json и <out>/lineup-data.js
//
// Почему раньше был только один канал: каталог AniLiberty НЕ отдаёт latest_episode
// (ссылки на видео), они есть только в /anime/releases/latest и в карточке релиза
// /anime/releases/{id}. Поэтому здесь для каждого релиза запрашивается карточка
// с полным списком серий.

const fs = require("node:fs");
const path = require("node:path");

const API_BASE = (process.env.ANILIBERTY_API || "https://www.aniliberty.top/api/v1").replace(/\/+$/, "");
const SITE_URL = process.env.ANILIBERTY_SITE || "https://www.aniliberty.top";
const ALLOW_ADULT = process.env.ALLOW_ADULT === "1"; // по умолчанию 18+ не попадает в эфир

const DAY = 1440;
const CONCURRENCY = 4;
const POOL_PAGES = 6;      // запасной вариант: сколько страниц каталога скачать целиком
const POOL_PAGE_SIZE = 50;

// Жанровые каналы: порядок важен. Название ищется среди жанров AniLiberty.
const GENRE_CHANNELS = [
  { name: "Экшен", glyph: "闘", accent: "#ff9b8b", from: "#6a2a2a", to: "#201012" },
  { name: "Комедия", glyph: "笑", accent: "#ffd77a", from: "#665426", to: "#231d10" },
  { name: "Фэнтези", glyph: "魔", accent: "#c9a0ff", from: "#44307a", to: "#16122b" },
  { name: "Романтика", glyph: "恋", accent: "#ff9fc8", from: "#6b2c4c", to: "#21101a" },
  { name: "Драма", glyph: "涙", accent: "#8fc7ff", from: "#26466a", to: "#10192b" },
  { name: "Фантастика", glyph: "宙", accent: "#7fe0d0", from: "#1f5a58", to: "#0d1f24" },
  { name: "Приключения", glyph: "旅", accent: "#b6e08a", from: "#3f5f26", to: "#13200f" },
  { name: "Повседневность", glyph: "日", accent: "#ffc19a", from: "#6a4630", to: "#201610" }
];
const ADULT_GENRE_NAMES = ["эротика", "хентай", "яой", "юри", "этти"];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------- HTTP ----------

function query(params) {
  const search = new URLSearchParams();
  Object.keys(params).forEach((key) => {
    if (params[key] !== undefined && params[key] !== null && params[key] !== "") {
      search.set(key, String(params[key]));
    }
  });
  return search.toString();
}

async function request(endpoint, options) {
  const settings = options || {};
  let lastError = null;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(API_BASE + endpoint, {
        method: settings.method || "GET",
        headers: Object.assign(
          { Accept: "application/json" },
          settings.body ? { "Content-Type": "application/json" } : {}
        ),
        body: settings.body ? JSON.stringify(settings.body) : undefined,
        signal: AbortSignal.timeout(25000)
      });
      if (response.ok) {
        return await response.json();
      }
      lastError = new Error("HTTP " + response.status);
      // 4xx (кроме 429) повторять бессмысленно: запрос просто не подходит.
      if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        break;
      }
    } catch (error) {
      lastError = error;
    }
    await sleep(700 * attempt);
  }
  console.warn("  ! " + (settings.method || "GET") + " " + endpoint.slice(0, 110) + " → " + (lastError && lastError.message));
  return null;
}

function listFrom(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && Array.isArray(payload.data)) return payload.data;
  return [];
}

// ---------- Нормализация данных AniLiberty ----------

function absoluteUrl(value) {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value, SITE_URL);
    return url.protocol === "https:" ? url.href : "";
  } catch (error) {
    return "";
  }
}

function typeOf(release) {
  const type = release && release.type;
  return String((type && (type.value || type.description)) || type || "").toUpperCase();
}

function isMovie(release) {
  return /MOVIE|ФИЛЬМ|ПОЛНОМЕТРАЖ/.test(typeOf(release));
}

function ageLabel(release) {
  const rating = release.age_rating;
  if (!rating) return "";
  const raw = String(rating.value || rating.label || rating.description || "");
  const match = raw.match(/^R(\d+)_PLUS$/i);
  return match ? match[1] + "+" : String(rating.label || rating.description || raw);
}

function isAdult(release) {
  const rating = release.age_rating || {};
  if (rating.is_adult === true || /18/.test(String(rating.value || ""))) return true;
  return genreNames(release).some((name) => ADULT_GENRE_NAMES.includes(name.toLowerCase()));
}

function genreNames(release) {
  return Array.isArray(release.genres)
    ? release.genres.map((genre) => genre.name || genre.title).filter(Boolean)
    : [];
}

function isUsable(release) {
  if (!release || release.id === undefined) return false;
  if (release.is_blocked_by_copyrights || release.is_blocked_by_geo) return false;
  if (!ALLOW_ADULT && isAdult(release)) return false;
  return true;
}

function streamUrl(episode) {
  return absoluteUrl(episode && episode.hls_720) ||
    absoluteUrl(episode && episode.hls_1080) ||
    absoluteUrl(episode && episode.hls_480);
}

function posterUrl(release) {
  const poster = release.poster || {};
  const optimized = poster.optimized || {};
  return absoluteUrl(optimized.src || poster.src || optimized.preview || poster.preview || poster.thumbnail);
}

function episodeMinutes(episode, release, fallback) {
  const seconds = Number(episode && episode.duration);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(DAY, Math.max(1, Math.ceil(seconds / 60)));
  }
  const average = Number(release.average_duration_of_episode);
  if (Number.isFinite(average) && average > 0) {
    return Math.min(DAY, Math.ceil(average));
  }
  return fallback;
}

// Эпизоды релиза, у которых есть ссылка на поток, по возрастанию номера.
function playableEpisodes(details) {
  const episodes = Array.isArray(details && details.episodes) ? details.episodes : [];
  return episodes
    .filter((episode) => streamUrl(episode))
    .sort((left, right) => (Number(left.ordinal) || 0) - (Number(right.ordinal) || 0));
}

function makeSlot(release, episode, kind) {
  const isMovie = kind === "movie";
  const publishedAt = Date.parse(episode.published_at || episode.updated_at || "");
  return {
    durationMinutes: episodeMinutes(episode, release, isMovie ? 100 : 24),
    program: {
      id: String(release.id) + "-" + String(episode.id !== undefined ? episode.id : episode.ordinal),
      title: (release.name && (release.name.main || release.name.english)) || "Аниме",
      genre: genreNames(release).join(" · ") || (isMovie ? "Фильм" : "Аниме"),
      year: Number(release.year) || null,
      ageRating: ageLabel(release),
      posterUrl: posterUrl(release),
      playbackUrl: streamUrl(episode),
      episodeName: isMovie ? "" : (episode.name || ""),
      episode: isMovie ? 0 : (Number(episode.ordinal) || 0),
      publishedAt: Number.isFinite(publishedAt) ? new Date(publishedAt).toISOString() : null,
      source: "AniLiberty"
    }
  };
}

// ---------- Получение релизов ----------

const detailsCache = new Map();

async function fetchDetails(id) {
  const key = String(id);
  if (!detailsCache.has(key)) {
    detailsCache.set(key, request("/anime/releases/" + encodeURIComponent(key)));
  }
  return detailsCache.get(key);
}

// Каталог с фильтрами. Сначала GET f[...], затем POST — у API бывают оба варианта.
async function catalog(filters, limit) {
  const params = { page: 1, limit };
  Object.keys(filters).forEach((key) => { params["f[" + key + "]"] = filters[key]; });
  let items = listFrom(await request("/anime/catalog/releases?" + query(params)));
  if (!items.length) {
    items = listFrom(await request("/anime/catalog/releases", {
      method: "POST",
      body: { page: 1, limit, f: filters }
    }));
  }
  return items;
}

// Запасной путь без фильтров: скачиваем несколько страниц каталога и фильтруем сами.
let poolPromise = null;
function catalogPool() {
  if (!poolPromise) {
    poolPromise = (async () => {
      const seen = new Map();
      for (let page = 1; page <= POOL_PAGES; page += 1) {
        const items = listFrom(await request(
          "/anime/catalog/releases?" + query({ page, limit: POOL_PAGE_SIZE })
        ));
        if (!items.length) break;
        items.forEach((release) => { if (release && release.id !== undefined) seen.set(String(release.id), release); });
      }
      const pool = Array.from(seen.values());
      console.log("  · запасной пул каталога: " + pool.length + " релизов");
      return pool;
    })();
  }
  return poolPromise;
}

function byPopularity(left, right) {
  return (Number(right.added_in_users_favorites) || 0) - (Number(left.added_in_users_favorites) || 0);
}

function hasGenre(release, genre) {
  if (!Array.isArray(release.genres)) return true; // нет данных — не отсекаем
  return release.genres.some((item) =>
    String(item.id) === String(genre.id) || (item.name || "").toLowerCase() === genre.name.toLowerCase()
  );
}

// Достаём из кандидатов первые `want` релизов, у которых есть воспроизводимые серии.
async function collect(candidates, want, pickEpisodes) {
  const picked = [];
  const seen = new Set();
  const queue = candidates.filter((release) => {
    if (!isUsable(release) || seen.has(String(release.id))) return false;
    seen.add(String(release.id));
    return true;
  });
  for (let index = 0; index < queue.length && picked.length < want; index += CONCURRENCY) {
    const chunk = queue.slice(index, index + CONCURRENCY);
    const results = await Promise.all(chunk.map(async (release) => {
      const details = await fetchDetails(release.id);
      let episodes = playableEpisodes(details);
      // Карточка не открылась, но в списке уже есть свежая серия — берём её.
      if (!episodes.length && streamUrl(release.latest_episode)) episodes = [release.latest_episode];
      if (!episodes.length) return null;
      const merged = Object.assign({}, release, details || {});
      if (!isUsable(merged)) return null;
      const slots = pickEpisodes(merged, episodes);
      return slots && slots.length ? slots : null;
    }));
    results.forEach((slots) => { if (slots && picked.length < want) picked.push(slots); });
  }
  return picked;
}

// ---------- Сетка ----------

function dayIndex() {
  return Math.floor(Date.now() / 86400000);
}

// Блоки (серии одного тайтла идут подряд) крутятся по дням, чтобы эфир не был одинаковым.
function buildSchedule(blocks, channelId) {
  const programs = [];
  if (!blocks.length) return programs;
  const shift = (dayIndex() * 3) % blocks.length;
  const slots = blocks.slice(shift).concat(blocks.slice(0, shift)).reduce((all, block) => all.concat(block), []);
  let start = 0;
  let cycle = 0;
  while (start < DAY) {
    for (const slot of slots) {
      if (start >= DAY) break;
      const duration = Math.min(slot.durationMinutes, DAY - start);
      programs.push(Object.assign({}, slot.program, {
        id: channelId + "-" + slot.program.id + "-" + cycle,
        startMinute: start,
        durationMinutes: duration
      }));
      start += duration;
    }
    cycle += 1;
  }
  return programs;
}

// Серии подряд, начиная с позиции, которая сдвигается каждый день.
function marathonPicker(count) {
  return (release, episodes) => {
    const take = Math.min(count, episodes.length);
    const span = Math.max(1, episodes.length - take + 1);
    const offset = (dayIndex() * take) % span;
    return episodes.slice(offset, offset + take).map((episode) => makeSlot(release, episode, "series"));
  };
}

function latestPicker(count) {
  return (release, episodes) =>
    episodes.slice(-count).map((episode) => makeSlot(release, episode, "series"));
}

function moviePicker(release, episodes) {
  return [makeSlot(release, episodes[0], "movie")];
}

// ---------- Каналы ----------

async function ongoingChannel() {
  // /releases/latest содержит свежие серии; каталог с IS_ONGOING добавляет остальные онгоинги.
  const latest = listFrom(await request("/anime/releases/latest?" + query({ limit: 40 })));
  let candidates = latest.slice();
  const ongoing = (await catalog({ publishStatuses: "IS_ONGOING", sorting: "FRESH_AT_DESC" }, 40))
    .filter((release) => release.is_ongoing !== false);
  candidates = candidates.concat(ongoing);
  console.log("  · кандидатов: " + candidates.length);
  const blocks = await collect(candidates, 30, latestPicker(2));
  return { id: "ongoing", name: "Онгоинги", logo: "新", glyph: "新", accent: "#8fc7ff",
    background: "linear-gradient(145deg, #23476a, #111b2d)", blocks };
}

async function topChannel() {
  let candidates = (await catalog({ sorting: "RATING_DESC" }, 40))
    .filter((release) => !isMovie(release));
  if (candidates.length < 5) {
    console.log("  · фильтры каталога не сработали, считаю рейтинг по пулу");
    candidates = (await catalogPool()).filter((release) => !isMovie(release)).sort(byPopularity);
  }
  console.log("  · кандидатов: " + candidates.length);
  const blocks = await collect(candidates, 14, marathonPicker(3));
  return { id: "top", name: "Топ аниме", logo: "皇", glyph: "皇", accent: "#ffcf9b",
    background: "linear-gradient(145deg, #665044, #24202b)", blocks };
}

async function moviesChannel() {
  let candidates = (await catalog({ types: "MOVIE", sorting: "RATING_DESC" }, 40))
    .filter(isMovie);
  if (candidates.length < 5) {
    console.log("  · фильтры каталога не сработали, ищу фильмы в пуле");
    candidates = (await catalogPool()).filter(isMovie).sort(byPopularity);
  }
  console.log("  · кандидатов: " + candidates.length);
  const blocks = await collect(candidates, 16, moviePicker);
  return { id: "movies", name: "Фильмы", logo: "映", glyph: "映", accent: "#ff8b8b",
    background: "linear-gradient(145deg, #6a2323, #2d1111)", blocks };
}

async function genreChannels() {
  const references = listFrom(await request("/anime/catalog/references/genres"));
  const genres = references.length ? references : listFrom(await request("/anime/genres"));
  const channels = [];
  for (const wanted of GENRE_CHANNELS) {
    const genre = genres.find((item) => (item.name || "").toLowerCase() === wanted.name.toLowerCase()) ||
      genres.find((item) => (item.name || "").toLowerCase().includes(wanted.name.toLowerCase()));
    if (!genre) {
      console.warn("  ! жанр «" + wanted.name + "» не найден в справочнике — канал пропущен");
      continue;
    }
    console.log("Канал «" + wanted.name + "» (жанр #" + genre.id + ")");
    let candidates = (await catalog({ genres: String(genre.id), sorting: "RATING_DESC" }, 40))
      .filter((release) => !isMovie(release) && hasGenre(release, genre));
    if (candidates.length < 5) {
      candidates = (await catalogPool())
        .filter((release) => !isMovie(release) && Array.isArray(release.genres) && hasGenre(release, genre))
        .sort(byPopularity);
    }
    console.log("  · кандидатов: " + candidates.length);
    const blocks = await collect(candidates, 12, marathonPicker(3));
    channels.push({
      id: "genre-" + genre.id,
      name: wanted.name,
      logo: wanted.glyph,
      glyph: wanted.glyph,
      accent: wanted.accent,
      background: "linear-gradient(145deg, " + wanted.from + ", " + wanted.to + ")",
      blocks
    });
  }
  return channels;
}

// ---------- Сборка ----------

async function generateLineup(outputDirectory) {
  const generatedAt = new Date().toISOString();
  const built = [];

  const steps = [
    ["Онгоинги", async () => [await ongoingChannel()]],
    ["Топ аниме", async () => [await topChannel()]],
    ["Фильмы", async () => [await moviesChannel()]],
    ["Жанры", genreChannels]
  ];
  for (const step of steps) {
    console.log("== " + step[0]);
    try {
      (await step[1]()).forEach((channel) => built.push(channel));
    } catch (error) {
      console.warn("  ! шаг «" + step[0] + "» упал: " + error.message);
    }
  }

  const channels = built
    .map((channel) => {
      const programs = buildSchedule(channel.blocks, channel.id);
      return programs.length ? {
        id: channel.id, name: channel.name, logo: channel.logo, glyph: channel.glyph,
        accent: channel.accent, background: channel.background, programs
      } : null;
    })
    .filter(Boolean);

  built.forEach((channel) => {
    if (!channel.blocks.length) console.warn("! Канал «" + channel.name + "» пуст и не попал в эфир");
  });
  if (!channels.length) {
    throw new Error("Не удалось собрать ни одного канала с воспроизводимыми сериями");
  }

  const lineup = { version: 1, timezone: "local", generatedAt, channels };
  fs.mkdirSync(path.join(outputDirectory, "api", "v1"), { recursive: true });
  fs.writeFileSync(path.join(outputDirectory, "api", "v1", "guide.json"), JSON.stringify(lineup, null, 2) + "\n");
  fs.writeFileSync(path.join(outputDirectory, "lineup-data.js"), "window.ANIME_TV_LINEUP = " + JSON.stringify(lineup) + ";\n");

  console.log("\nГотово: " + channels.length + " каналов");
  channels.forEach((channel) => {
    console.log("  " + channel.name.padEnd(16) + channel.programs.length + " передач");
  });
  return lineup;
}

module.exports = { generateLineup };

if (require.main === module) {
  const outputDirectory = path.resolve(process.argv[2] || ".");
  generateLineup(outputDirectory).catch((error) => {
    console.error("Ошибка генерации сетки:", error.message);
    process.exitCode = 1;
  });
}
