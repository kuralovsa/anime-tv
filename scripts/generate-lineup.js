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
const { kinogoChannels } = require("./kinogo.js");

const API_BASE = (process.env.ANILIBERTY_API || "https://www.aniliberty.top/api/v1").replace(/\/+$/, "");
const SITE_URL = process.env.ANILIBERTY_SITE || "https://www.aniliberty.top";
const YUMMY_SITE_URL = "https://old.yummy-ani.me";
const YUMMY_REGION = (process.env.YUMMYANIME_REGION || "").trim().toUpperCase() || "KZ";
// Kodik's embedded storage frame currently fails certificate validation on webOS.
const YUMMY_PLAYERS = new Set(["player.aksor.tv"]);
const YUMMY_SERIES_CHANNELS = [
  { id: "yummyanime-naruto", name: "Наруто", logo: "忍", accent: "#ff9b54",
    background: "linear-gradient(145deg, #653818, #251912)", releases: [111, 119] },
  { id: "yummyanime-bleach", name: "Блич", logo: "斬", accent: "#b9abff",
    background: "linear-gradient(145deg, #3b315b, #1e182a)", releases: [90, 4695, 10618, 11243, 17212] }
];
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
      const response = await fetch((settings.base || API_BASE) + endpoint, {
        method: settings.method || "GET",
        headers: Object.assign(
          { Accept: "application/json" },
          settings.body ? { "Content-Type": "application/json" } : {},
          settings.headers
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

function absoluteUrl(value, base = SITE_URL) {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value, base);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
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

// ---------- YummyAnime ----------

async function yummyList(endpoint) {
  const token = process.env.YUMMYANIME_API_TOKEN;
  const payload = await request(endpoint, {
    base: YUMMY_SITE_URL + "/api",
    headers: token ? { "X-Application": token } : undefined
  });
  return payload && Array.isArray(payload.response) ? payload.response : [];
}

function isYummyReleaseUsable(release) {
  if (!release || !release.anime_id || !release.title) return false;
  if ((release.blocked_in || []).includes(YUMMY_REGION)) return false;
  return ALLOW_ADULT || (
    Number(release.min_age?.value) < 5 &&
    !(release.genres || []).some((genre) => ADULT_GENRE_NAMES.includes((genre.title || "").toLowerCase()))
  );
}

function yummyDubbedEpisodes(videos) {
  const byDubbing = new Map();
  for (const video of videos) {
    const dubbing = video?.data?.dubbing?.trim();
    if (!dubbing || /субтитр|subtitles/i.test(dubbing)) continue;
    const number = Number(video.number);
    const url = absoluteUrl(video.iframe_url, YUMMY_SITE_URL);
    if (!Number.isFinite(number) || number <= 0 || !url || !YUMMY_PLAYERS.has(new URL(url).host)) continue;

    const key = dubbing.toLowerCase();
    if (!byDubbing.has(key)) byDubbing.set(key, new Map());
    const episodes = byDubbing.get(key);
    const views = Number(video.views) || 0;
    if (!episodes.has(number) || episodes.get(number).views < views) {
      episodes.set(number, { video, number, dubbing, url, views });
    }
  }
  const tracks = Array.from(byDubbing.values(), (episodes) => {
    const entries = Array.from(episodes.values());
    return { entries, views: entries.reduce((total, episode) => total + episode.views, 0) };
  });
  tracks.sort((left, right) => right.entries.length - left.entries.length || right.views - left.views);
  return tracks.length ? tracks[0].entries.sort((left, right) => left.number - right.number) : [];
}

async function yummyEpisodes(release) {
  return yummyDubbedEpisodes(await yummyList("/anime/" + encodeURIComponent(release.anime_id) + "/videos"));
}

function yummySlot(release, { video, number, dubbing, url }) {
  const movie = release.type?.alias === "movie";
  return {
    durationMinutes: episodeMinutes(video, {}, movie ? 100 : 24),
    program: {
      id: String(release.anime_id) + "-" + number,
      title: release.title,
      genre: (release.genres || []).map((genre) => genre.title).filter(Boolean).join(" · ") || "Аниме",
      year: Number(release.year) || null,
      ageRating: release.min_age?.title || "",
      posterUrl: absoluteUrl(release.poster?.big || release.poster?.fullsize, YUMMY_SITE_URL),
      episode: movie ? 0 : number,
      embedUrl: url,
      dubbing,
      source: "YummyAnime"
    }
  };
}

function yummyEpisodeBlock(release, episodes, limit, latest = false) {
  const count = Math.min(episodes.length, limit);
  if (!count) return [];
  const start = latest ? episodes.length - count : (dayIndex() * count) % (episodes.length - count + 1);
  return episodes.slice(start, start + count).map((episode) => yummySlot(release, episode));
}

async function yummyBlock(release) {
  const episodes = await yummyEpisodes(release);
  const ongoing = release.anime_status?.alias === "ongoing";
  return yummyEpisodeBlock(release, episodes, release.type?.alias === "movie" ? 1 : ongoing ? 2 : 3, ongoing);
}

async function yummySeriesChannels() {
  const ids = YUMMY_SERIES_CHANNELS.flatMap((channel) => channel.releases);
  const data = await yummyList("/anime?" + query({ ids: ids.join(","), limit: ids.length }));
  const releases = new Map(data.filter(isYummyReleaseUsable).map((release) => [release.anime_id, release]));
  const channels = [];
  for (const { releases: wanted, ...channel } of YUMMY_SERIES_CHANNELS) {
    const items = [];
    for (let index = 0; index < wanted.length; index += CONCURRENCY) {
      const batch = await Promise.all(wanted.slice(index, index + CONCURRENCY)
        .map((id) => releases.get(id)).filter(Boolean)
        .map(async (release) => ({ release, episodes: await yummyEpisodes(release) })));
      items.push(...batch.filter((item) => item.episodes.length));
    }
    const share = Math.ceil(48 / Math.max(1, items.length));
    const blocks = items.map(({ release, episodes }) => yummyEpisodeBlock(release, episodes, share));
    channels.push({ ...channel, glyph: channel.logo, blocks });
  }
  return channels;
}

async function yummyChannel() {
  const releases = await yummyList("/anime?" + query({ limit: 40 }));
  const candidates = Array.from(new Map(releases.filter(isYummyReleaseUsable)
    .map((release) => [release.anime_id, release])).values());
  const blocks = [];
  for (let index = 0; index < candidates.length && blocks.length < 20; index += CONCURRENCY) {
    const batch = await Promise.all(candidates.slice(index, index + CONCURRENCY).map(yummyBlock));
    blocks.push(...batch.filter((block) => block.length).slice(0, 20 - blocks.length));
  }
  return { id: "yummyanime", name: "YummyAnime", logo: "Y", glyph: "Y", accent: "#ff85b2",
    background: "linear-gradient(145deg, #5b2448, #211323)", blocks };
}

// ---------- Сборка ----------

async function generateLineup(outputDirectory) {
  const generatedAt = new Date().toISOString();
  const built = [];

  const steps = [
    ["Онгоинги", async () => [await ongoingChannel()]],
    ["Топ аниме", async () => [await topChannel()]],
    ["Фильмы", async () => [await moviesChannel()]],
    ["Жанры", genreChannels],
    ["YummyAnime", async () => [await yummyChannel()]],
    ["Наруто и Блич", yummySeriesChannels],
    ["Kinogo", () => kinogoChannels(ALLOW_ADULT)]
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
