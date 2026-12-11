"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const demoGuide = require("../lineup-data.js");

const apiBase = process.env.YUMMY_API_URL || "https://api.yani.tv";
const maxAnime = 12;

function getEpisodeNumber(video, index) {
  const match = String(video.number || "").match(/\d+/);
  const fromNumber = match ? Number.parseInt(match[0], 10) : 0;
  const fromIndex = Number.isInteger(video.index) ? video.index + 1 : 0;
  return fromNumber > 0 ? fromNumber : fromIndex > 0 ? fromIndex : index + 1;
}

function getEmbedUrl(value) {
  if (typeof value !== "string") {
    return null;
  }
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch (error) {
    return null;
  }
}

function getDurationMinutes(seconds) {
  const duration = Number(seconds);
  return Number.isFinite(duration) && duration > 0
    ? Math.max(1, Math.min(180, Math.ceil(duration / 60)))
    : 24;
}

function buildGuideFromData(schedule, details) {
  if (!Array.isArray(schedule) || !Array.isArray(details)) {
    throw new Error("YummyAnime schedule/details response has an invalid shape.");
  }

  const detailsById = new Map(details.map((item) => [String(item.id), item]));
  const series = [];
  const episodeSlots = [];
  const addedSeries = new Set();

  schedule.forEach((scheduledAnime) => {
    const anime = detailsById.get(String(scheduledAnime.anime_id));
    if (!anime || !Array.isArray(anime.videos)) {
      return;
    }

    const airedEpisodes = Number(scheduledAnime.episodes && scheduledAnime.episodes.aired) || 0;
    const byEpisode = new Map();
    anime.videos.forEach((video, index) => {
      const embedUrl = getEmbedUrl(video.iframe_url);
      const episode = getEpisodeNumber(video, index);
      if (!embedUrl || (airedEpisodes > 0 && episode > airedEpisodes) || byEpisode.has(episode)) {
        return;
      }
      byEpisode.set(episode, { video, embedUrl, episode });
    });

    const recentVideos = Array.from(byEpisode.values())
      .sort((left, right) => left.episode - right.episode)
      .slice(-3);
    if (!recentVideos.length) {
      return;
    }

    const seriesId = "yummy-" + scheduledAnime.anime_id;
    const title = anime.title || scheduledAnime.title;
    const maxVideoEpisode = Math.max.apply(null, recentVideos.map((item) => item.episode));
    const episodeCount = Math.max(
      1,
      Number(scheduledAnime.episodes && scheduledAnime.episodes.count) || 0,
      airedEpisodes,
      maxVideoEpisode
    );

    if (!addedSeries.has(seriesId)) {
      series.push({
        id: seriesId,
        title,
        parts: [{ id: "main", title: "Эпизоды", episodeCount }]
      });
      addedSeries.add(seriesId);
    }

    const genres = Array.isArray(anime.genres)
      ? anime.genres.map((genre) => genre.title).filter(Boolean).slice(0, 2).join(" · ")
      : "";
    const sourceUrl = scheduledAnime.anime_url
      ? "https://old.yummy-ani.me/catalog/item/" + encodeURIComponent(scheduledAnime.anime_url)
      : "https://old.yummy-ani.me/";

    recentVideos.forEach((item) => {
      const dubbing = item.video.data && item.video.data.dubbing;
      episodeSlots.push({
        id: seriesId + "-episode-" + item.episode,
        title: title + " · серия " + item.episode,
        seriesId,
        partId: "main",
        partTitle: "Эпизоды",
        episodeStart: item.episode,
        episodeEnd: item.episode,
        genre: genres || "Онгоинг",
        source: "YummyAnime · официальный плеер",
        sourceUrl,
        embedUrl: item.embedUrl,
        dubbing: typeof dubbing === "string" ? dubbing : "",
        durationMinutes: getDurationMinutes(item.video.duration)
      });
    });
  });

  if (!episodeSlots.length) {
    throw new Error("YummyAnime returned no episodes with HTTPS iframe_url values.");
  }

  const programs = [];
  let startMinute = 0;
  let cycle = 0;
  while (startMinute < 1440) {
    for (const episode of episodeSlots) {
      if (startMinute >= 1440) {
        break;
      }
      const durationMinutes = Math.min(episode.durationMinutes, 1440 - startMinute);
      programs.push({
        ...episode,
        id: episode.id + "-cycle-" + cycle,
        startMinute,
        durationMinutes
      });
      startMinute += durationMinutes;
    }
    cycle += 1;
  }

  return {
    version: 1,
    timezone: "local",
    series,
    channels: [{
      id: "yummy-ongoing",
      name: "Онгоинг ТВ",
      logo: "新",
      glyph: "新",
      accent: "#8fc7ff",
      background: "linear-gradient(145deg, #23476a, #111b2d)",
      programs
    }]
  };
}

async function fetchYummyJson(resource, token) {
  const url = new URL(resource, apiBase);
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      Lang: "ru",
      "X-Application": token
    }
  });
  if (!response.ok) {
    throw new Error("YummyAnime API returned HTTP " + response.status + " for " + url.pathname + ".");
  }
  const payload = await response.json();
  if (!payload || !Object.prototype.hasOwnProperty.call(payload, "response")) {
    throw new Error("YummyAnime API response is missing the response field.");
  }
  return payload.response;
}

async function buildFromYummy(token) {
  const schedule = await fetchYummyJson("/anime/schedule", token);
  if (!Array.isArray(schedule)) {
    throw new Error("YummyAnime schedule endpoint did not return an array.");
  }

  const candidates = schedule
    .filter((item) => item && item.anime_id && item.anime_url && Number(item.episodes && item.episodes.aired) > 0)
    .slice(0, maxAnime);
  const details = [];
  for (const item of candidates) {
    const detail = await fetchYummyJson(
      "/anime/" + encodeURIComponent(item.anime_url) + "?need_videos=true",
      token
    );
    if (detail && typeof detail === "object") {
      details.push({ ...detail, id: item.anime_id });
    }
  }
  return buildGuideFromData(candidates, details);
}

async function main() {
  const outputPath = path.resolve(process.argv[2] || path.join(__dirname, "..", "dist", "api", "v1", "guide.json"));
  let guide;
  if (process.env.YUMMY_APPLICATION_TOKEN) {
    guide = await buildFromYummy(process.env.YUMMY_APPLICATION_TOKEN);
  } else {
    console.warn("YUMMY_APPLICATION_TOKEN is not set; publishing the bundled demo guide only.");
    guide = demoGuide;
  }

  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, JSON.stringify(guide, null, 2) + "\n", "utf8");
  console.log("Published guide with " + guide.channels.length + " channel(s) to " + outputPath);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { buildGuideFromData, getEmbedUrl, getEpisodeNumber };
