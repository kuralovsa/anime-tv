"use strict";

(function (root, factory) {
  var marathon = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = marathon;
  }
  if (root) {
    root.ANIME_TV_MARATHON = marathon;
  }
}(typeof window !== "undefined" ? window : null, function () {
  function getParts(item) {
    return item.parts && item.parts.length ? item.parts : ["Сезон 1"];
  }

  function getEpisodeCount(item, partIndex) {
    var counts = item.partEpisodeCounts;
    if (Array.isArray(counts) && counts[partIndex] !== undefined) {
      var partCount = Number(counts[partIndex]);
      return Number.isInteger(partCount) && partCount > 0 ? partCount : 0;
    }
    var part = item.parts && item.parts[partIndex];
    if (part && part.episodeCount !== undefined) {
      var metadataCount = Number(part.episodeCount);
      return Number.isInteger(metadataCount) && metadataCount > 0 ? metadataCount : 0;
    }

    if (getParts(item).length > 1) {
      return 0;
    }

    var match = String(item.episodes || "").match(/\d+/);
    return match ? Number(match[0]) : 1;
  }

  function getNextEpisode(item, partIndex, episode) {
    var parts = getParts(item);
    var episodeCount = getEpisodeCount(item, partIndex);
    if (partIndex < 0 || partIndex >= parts.length || episode < 1 || episode > episodeCount) {
      return null;
    }
    if (episode < episodeCount) {
      return { part: partIndex, episode: episode + 1 };
    }
    return partIndex + 1 < parts.length ? { part: partIndex + 1, episode: 1 } : null;
  }

  return {
    getEpisodeCount: getEpisodeCount,
    getNextEpisode: getNextEpisode
  };
}));
