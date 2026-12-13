(function () {
  "use strict";

  var anime = [
    {
      id: "star-archive",
      title: "Звёздный архив",
      genre: "Фантастика",
      year: "2025",
      episodes: "12 серий",
      glyph: "星",
      background: "linear-gradient(145deg, #564783, #bf82bb 52%, #ffccad)",
      description: "Юная картографка находит послания в созвездиях и отправляется на поиски их автора."
    },
    {
      id: "wind-garden",
      title: "Сад ветров",
      genre: "Приключения",
      year: "2024",
      episodes: "10 серий",
      glyph: "風",
      background: "linear-gradient(145deg, #225b64, #72af9a 54%, #e3cb8b)",
      description: "Друзья путешествуют по парящим островам, чтобы вернуть ветер в родную долину."
    },
    {
      id: "paper-moon",
      title: "Бумажная луна",
      genre: "Повседневность",
      year: "2025",
      episodes: "8 серий",
      glyph: "月",
      background: "linear-gradient(145deg, #4a587c, #9b9ac8 55%, #efc7db)",
      description: "Тихая история о мастерской оригами, новых друзьях и маленьких ежедневных чудесах."
    },
    {
      id: "blue-comet",
      title: "Синий комет",
      genre: "Приключения",
      year: "2023",
      episodes: "13 серий",
      glyph: "流",
      background: "linear-gradient(145deg, #273c72, #527ec0 52%, #a5c9e8)",
      description: "Команда начинающих пилотов участвует в межпланетной гонке и учится работать вместе."
    },
    {
      id: "quiet-signal",
      title: "Тихий сигнал",
      genre: "Фантастика",
      year: "2024",
      episodes: "9 серий",
      glyph: "光",
      background: "linear-gradient(145deg, #332c62, #8b70b4 53%, #dda6a8)",
      description: "Радиолюбительница ловит сигнал из будущего и пытается понять, кому он предназначен."
    },
    {
      id: "summer-station",
      title: "Летняя станция",
      genre: "Повседневность",
      year: "2023",
      episodes: "11 серий",
      glyph: "夏",
      background: "linear-gradient(145deg, #4a5a87, #83b4c3 48%, #f2c99a)",
      description: "Тёплые встречи на маленькой железнодорожной станции меняют планы её посетителей."
    },
    {
      id: "ember-fox",
      title: "Лисёнок и искра",
      genre: "Приключения",
      year: "2025",
      episodes: "7 серий",
      glyph: "狐",
      background: "linear-gradient(145deg, #6d3a45, #d27466 53%, #f5c780)",
      description: "Любознательный лисёнок отправляется через лес, чтобы найти источник волшебной искры."
    },
    {
      id: "cloud-notes",
      title: "Записки облаков",
      genre: "Фантастика",
      year: "2024",
      episodes: "10 серий",
      glyph: "雲",
      background: "linear-gradient(145deg, #3c526f, #8ba9ca 54%, #e4d7dc)",
      description: "Школьный клуб исследует облака, которые каждый вечер складываются в новые истории."
    }
  ];

  var grid = document.getElementById("anime-grid");
  var searchInput = document.getElementById("search-input");
  var emptyState = document.getElementById("empty-state");
  var detailDialog = document.getElementById("detail-dialog");
  var playerDialog = document.getElementById("player-dialog");
  var videoPlayer = document.getElementById("video-player");
  var liveDialog = document.getElementById("live-dialog");
  var liveVideo = document.getElementById("live-video");
  var liveEmbed = document.getElementById("live-embed");
  var selectedAnime = null;
  var currentFilter = "all";
  var guide = null;
  var liveChannels = [];
  var currentChannelIndex = 0;
  var livePrograms = [];
  var currentProgramIndex = 0;
  var liveSeekOffsetSeconds = 0;
  var liveOverlayTimer = null;
  var liveErrorStreak = 0;

  var liveSource = null;

  function isHlsUrl(url) {
    return typeof url === "string" && /\.m3u8(\?.*)?$/i.test(url);
  }

  function stopLiveSource() {
    var source = liveSource;
    liveSource = null;
    if (source && source.hls) {
      source.hls.destroy();
    }
    liveVideo.pause();
    liveVideo.removeAttribute("src");
    liveVideo.load();
  }

  function supportsHlsJs() {
    return window.Hls && window.Hls.isSupported();
  }

  function playLiveVideo(source) {
    var result = liveVideo.play();
    if (result && typeof result.catch === "function") {
      result.catch(function (error) {
        if (liveSource === source && !source.failed && error.name === "NotAllowedError") {
          setLiveStatus("Нажмите «Смотреть», чтобы запустить эфир.");
        }
      });
    }
  }

  function reportLiveError(source, reason) {
    if (!liveDialog.open || liveSource !== source || source.failed) {
      return;
    }
    source.failed = true;
    document.getElementById("live-screen").classList.remove("has-video");
    document.getElementById("live-play-button").textContent = "▶ Смотреть";
    var message = "Не удалось воспроизвести поток (" + reason + ").";
    liveErrorStreak += 1;
    if (liveErrorStreak > 3 || livePrograms.length < 2) {
      setLiveStatus(message);
      return;
    }
    setLiveStatus(message + " Включаю следующую передачу…");
    window.setTimeout(function () {
      if (liveDialog.open && liveSource === source) {
        advanceLiveProgram();
      }
    }, 1500);
  }

  function attachHlsJs(source) {
    source.ready = false;
    source.triedHlsJs = true;
    var hls = new window.Hls();
    source.hls = hls;
    hls.on(window.Hls.Events.MANIFEST_PARSED, function () {
      if (liveSource === source && source.hls === hls && !source.failed) {
        source.ready = true;
        playLiveVideo(source);
      }
    });
    hls.on(window.Hls.Events.ERROR, function (_event, data) {
      if (liveSource !== source || source.hls !== hls || source.failed || !data || !data.fatal) {
        return;
      }
      if (source.nativeHls && !source.triedNative) {
        source.hls = null;
        hls.destroy();
        attachNativeVideo(source);
      } else {
        reportLiveError(source, "HLS: " + (data.details || data.type));
      }
    });
    liveVideo.removeAttribute("src");
    liveVideo.load();
    hls.attachMedia(liveVideo);
    hls.loadSource(source.url);
    playLiveVideo(source);
  }

  function attachNativeVideo(source) {
    source.triedNative = true;
    source.ready = true;
    liveVideo.src = source.url;
    playLiveVideo(source);
  }

  function attachLiveSource(url) {
    if (liveSource && liveSource.url === url && !liveSource.failed) {
      if (liveSource.ready) {
        playLiveVideo(liveSource);
      }
      return;
    }

    stopLiveSource();
    var webOS = window.PalmSystem || /web[o0]s/i.test(window.navigator.userAgent);
    var source = {
      url: url,
      nativeHls: webOS || liveVideo.canPlayType("application/vnd.apple.mpegurl") ||
        liveVideo.canPlayType("application/x-mpegURL"),
      hls: null,
      triedHlsJs: false,
      triedNative: false,
      ready: false,
      failed: false
    };
    liveSource = source;
    liveVideo.classList.remove("is-hidden");
    setLiveStatus("Загрузка потока…");

    if (isHlsUrl(url) && (webOS || !source.nativeHls) && supportsHlsJs()) {
      attachHlsJs(source);
      return;
    }
    attachNativeVideo(source);
  }

  function getAnime(id) {
    return anime.find(function (item) { return item.id === id; }) || anime[0];
  }

  function getLiveProgram(index) {
    if (!livePrograms.length) {
      return null;
    }
    return livePrograms[(index + livePrograms.length) % livePrograms.length];
  }

  function getCurrentProgramIndex(channel) {
    var programs = channel && Array.isArray(channel.programs) ? channel.programs : [];
    if (!programs.length) {
      return 0;
    }
    var now = new Date();
    var minuteOfDay = now.getHours() * 60 + now.getMinutes();
    for (var index = 0; index < programs.length; index += 1) {
      var program = programs[index];
      var start = Number(program.startMinute) || 0;
      var duration = Math.max(1, Number(program.durationMinutes) || 1);
      if (minuteOfDay >= start && minuteOfDay < start + duration) {
        return index;
      }
    }
    return 0;
  }

  function formatScheduleTime(minute) {
    var hours = Math.floor(minute / 60) % 24;
    var minutes = minute % 60;
    return String(hours).padStart(2, "0") + ":" + String(minutes).padStart(2, "0");
  }

  function getChannel(channelIndex) {
    return liveChannels[(channelIndex + liveChannels.length) % liveChannels.length];
  }

  function isPlaybackUrl(url) {
    return typeof url === "string" && /^https?:\/\//i.test(url);
  }

  function isEmbedUrl(url) {
    if (typeof url !== "string") {
      return false;
    }
    try {
      return new URL(url).protocol === "https:";
    } catch (error) {
      return false;
    }
  }

  function stopLiveEmbed() {
    liveEmbed.removeAttribute("src");
    liveEmbed.classList.add("is-hidden");
    document.getElementById("live-screen").classList.remove("has-embed");
  }

  function setLiveStatus(message) {
    document.getElementById("live-status").textContent = message;
  }

  function getEpisodeLabel(program) {
    if (program.episodeStart && program.episodeEnd) {
      return program.partTitle + " · серии " + program.episodeStart + "–" + program.episodeEnd;
    }
    if (program.episodeName) {
      return program.episode ? "Серия " + program.episode + " · " + program.episodeName : program.episodeName;
    }
    return program.episode ? "Серия " + program.episode : "Полнометражный фильм";
  }

  function playLiveProgram() {
    var program = getLiveProgram(currentProgramIndex);
    if (!program) {
      setLiveStatus("Для этой передачи пока не добавлена разрешённая ссылка на видео.");
      return;
    }

    if (isEmbedUrl(program.embedUrl)) {
      stopLiveSource();
      liveVideo.classList.add("is-hidden");
      liveEmbed.classList.remove("is-hidden");
      document.getElementById("live-screen").classList.add("has-embed");
      if (liveEmbed.getAttribute("src") !== program.embedUrl) {
        liveEmbed.src = program.embedUrl;
      }
      document.getElementById("live-play-button").textContent = "■ Остановить плеер";
      setLiveStatus("Управляйте просмотром в плеере источника.");
      liveEmbed.focus();
      return;
    }

    if (!isPlaybackUrl(program.playbackUrl)) {
      setLiveStatus("Для этой передачи пока не добавлена разрешённая ссылка на видео.");
      return;
    }

    stopLiveEmbed();
    attachLiveSource(program.playbackUrl);
  }

  function seekToLivePosition() {
    if (liveSeekOffsetSeconds <= 0 || !Number.isFinite(liveVideo.duration)) {
      return;
    }
    liveVideo.currentTime = Math.min(liveSeekOffsetSeconds, Math.max(0, liveVideo.duration - 1));
    liveSeekOffsetSeconds = 0;
  }

  function showLiveInfo(autoplay) {
    var program = getLiveProgram(currentProgramIndex);
    if (!program) {
      return;
    }
    var nextProgram = getLiveProgram(currentProgramIndex + 1);
    var poster = document.getElementById("live-poster");
    var posterImage = document.getElementById("live-poster-image");
    var episodeLabel = getEpisodeLabel(program);
    var channel = getChannel(currentChannelIndex);
    stopLiveSource();
    stopLiveEmbed();
    document.getElementById("live-screen").classList.remove("has-video");
    liveVideo.classList.remove("is-hidden");
    liveVideo.loop = program.loopPlayback === true;
    document.getElementById("live-channel-logo").textContent = channel.logo || channel.name.slice(0, 1);
    document.getElementById("live-channel-logo").style.setProperty("--channel-accent", channel.accent || "#bd8cff");
    document.getElementById("live-channel-name").textContent = channel.name;
    document.getElementById("live-art-glyph").textContent = channel.glyph || "星";
    document.querySelector(".live-art").style.setProperty("--live-background", channel.background || "linear-gradient(145deg, #30294d, #171827)");
    document.getElementById("live-program-title").textContent = program.title;
    document.getElementById("live-program-meta").textContent =
      [episodeLabel, program.genre, program.ageRating].filter(Boolean).join("  ·  ");
    document.getElementById("live-next-title").textContent =
      program.loopPlayback
        ? "Демо-ролик повторяется"
        : nextProgram ? formatScheduleTime(nextProgram.startMinute) + " · " + nextProgram.title + " · " + getEpisodeLabel(nextProgram) : "Эфир обновляется";
    document.getElementById("live-poster-number").textContent = program.source || "ANIME TV";
    poster.style.removeProperty("--poster-background");
    posterImage.removeAttribute("src");
    poster.classList.remove("has-poster");
    if (isPlaybackUrl(program.posterUrl)) {
      posterImage.onload = function () { poster.classList.add("has-poster"); };
      posterImage.onerror = function () { poster.classList.remove("has-poster"); };
      posterImage.src = program.posterUrl;
      document.getElementById("live-backdrop").src = program.posterUrl;
    } else {
      document.getElementById("live-backdrop").removeAttribute("src");
    }

    if (isEmbedUrl(program.embedUrl)) {
      liveVideo.classList.add("is-hidden");
      document.getElementById("live-play-button").textContent = "▶ Открыть плеер";
    } else if (isPlaybackUrl(program.playbackUrl)) {
      document.getElementById("live-play-button").textContent = "▶ Смотреть";
    } else {
      document.getElementById("live-play-button").textContent = "Видео не подключено";
    }
    document.getElementById("live-lower-third").classList.remove("is-hidden");
    if (liveOverlayTimer) {
      window.clearTimeout(liveOverlayTimer);
    }
    liveOverlayTimer = window.setTimeout(function () {
      document.getElementById("live-lower-third").classList.add("is-hidden");
      liveOverlayTimer = null;
    }, 8000);
    if (autoplay) {
      playLiveProgram();
    }
  }

  function loadLineup() {
    var feedUrl = window.ANIME_TV_LINEUP_URL;
    if (!feedUrl) {
      return Promise.resolve(window.ANIME_TV_LINEUP);
    }
    return fetch(feedUrl, { headers: { Accept: "application/json" } }).then(function (response) {
      if (!response.ok) {
        throw new Error("Сервер программы передач вернул HTTP " + response.status + ".");
      }
      return response.json();
    }).then(function (result) {
      if (!result || !Array.isArray(result.channels)) {
        throw new Error("API не содержит список каналов.");
      }
      return result;
    });
  }

  function startLive(channelId) {
    if (!liveChannels.length) {
      setGuideStatus("Нет доступной сетки каналов.");
      return;
    }
    var channelIndex = liveChannels.findIndex(function (channel) { return channel.id === channelId; });
    currentChannelIndex = channelIndex < 0 ? 0 : channelIndex;
    livePrograms = getChannel(currentChannelIndex).programs || [];
    currentProgramIndex = getCurrentProgramIndex(getChannel(currentChannelIndex));
    liveSeekOffsetSeconds = 0;
    if (!liveDialog.open) {
      liveDialog.showModal();
    }
    document.getElementById("live-play-button").focus();
    setLiveStatus("");
    liveErrorStreak = 0;
    // Канал включается сразу, дальше передачи идут подряд (см. advanceLiveProgram).
    showLiveInfo(true);
  }

  function advanceLiveProgram() {
    if (!livePrograms.length) {
      return;
    }
    for (var step = 1; step <= livePrograms.length; step += 1) {
      var candidate = getLiveProgram(currentProgramIndex + step);
      if (candidate && (isEmbedUrl(candidate.embedUrl) || isPlaybackUrl(candidate.playbackUrl))) {
        currentProgramIndex = (currentProgramIndex + step) % livePrograms.length;
        liveSeekOffsetSeconds = 0;
        showLiveInfo(true);
        return;
      }
    }
    setLiveStatus("В этом канале нет доступных передач.");
  }

  function setGuideStatus(message) {
    document.getElementById("guide-status").textContent = message;
  }

  function renderChannelCards() {
    var grid = document.getElementById("channel-grid");
    // Сетка перерисовывается раз в минуту — запоминаем, какая карточка была в фокусе.
    var focusedIndex = Array.prototype.indexOf.call(grid.children, document.activeElement);
    grid.innerHTML = "";
    liveChannels.forEach(function (channel) {
      var programs = channel.programs || [];
      var nowIndex = getCurrentProgramIndex(channel);
      var now = programs[nowIndex];
      var next = programs[(nowIndex + 1) % programs.length];
      var card = document.createElement("button");
      card.type = "button";
      card.className = "channel-card";
      card.style.setProperty("--channel-accent", channel.accent || "#bd8cff");
      card.setAttribute("aria-label", channel.name + (now ? ", сейчас: " + now.title : "") + ", открыть эфир");
      card.innerHTML =
        '<span class="channel-card-logo" aria-hidden="true"></span>' +
        '<span class="channel-card-name"></span>' +
        '<span class="channel-card-label"></span>' +
        '<span class="channel-card-now"></span>' +
        '<span class="channel-card-next-label"></span>' +
        '<span class="channel-card-next"></span>' +
        '<span class="channel-card-action">Смотреть канал <span aria-hidden="true">→</span></span>';
      card.querySelector(".channel-card-logo").textContent = channel.logo || channel.name.slice(0, 1);
      card.querySelector(".channel-card-name").textContent = channel.name;
      card.querySelector(".channel-card-label").textContent =
        now ? "СЕЙЧАС · " + formatScheduleTime(now.startMinute) : "СЕЙЧАС";
      card.querySelector(".channel-card-now").textContent = now ? now.title : "Нет программы";
      card.querySelector(".channel-card-next-label").textContent =
        now && now.loopPlayback ? "ПОВТОР" : next ? "ДАЛЕЕ · " + formatScheduleTime(next.startMinute) : "ДАЛЕЕ";
      card.querySelector(".channel-card-next").textContent =
        now && now.loopPlayback ? "Демо-ролик повторяется" : next ? next.title : "Сетка обновляется";
      card.addEventListener("click", function () { startLive(channel.id); });
      grid.appendChild(card);
    });
    if (focusedIndex >= 0 && grid.children[focusedIndex]) {
      grid.children[focusedIndex].focus();
    }
  }

  function channelsWord(count) {
    var last = count % 10;
    var lastTwo = count % 100;
    if (lastTwo >= 11 && lastTwo <= 14) {
      return "каналов";
    }
    return last === 1 ? "канал" : last >= 2 && last <= 4 ? "канала" : "каналов";
  }

  function changeChannel(offset) {
    if (!liveChannels.length) {
      return;
    }
    currentChannelIndex = (currentChannelIndex + offset + liveChannels.length) % liveChannels.length;
    livePrograms = getChannel(currentChannelIndex).programs || [];
    currentProgramIndex = getCurrentProgramIndex(getChannel(currentChannelIndex));
    liveSeekOffsetSeconds = 0;
    liveErrorStreak = 0;
    setLiveStatus("");
    showLiveInfo(true);
  }

  function toggleLivePlayback() {
    var program = getLiveProgram(currentProgramIndex);
    if (program && isEmbedUrl(program.embedUrl)) {
      if (liveEmbed.getAttribute("src")) {
        stopLiveEmbed();
        document.getElementById("live-play-button").textContent = "▶ Открыть плеер";
        setLiveStatus("Плеер остановлен.");
      } else {
        playLiveProgram();
      }
      return;
    }

    if (liveVideo.paused) {
      playLiveProgram();
    } else {
      liveVideo.pause();
    }
  }

  function closeLive() {
    if (!liveDialog.open) {
      return;
    }
    liveDialog.close();
    if (liveOverlayTimer) {
      window.clearTimeout(liveOverlayTimer);
      liveOverlayTimer = null;
    }
    stopLiveSource();
    stopLiveEmbed();
    liveSeekOffsetSeconds = 0;
    document.getElementById("live-screen").classList.remove("has-video");
    var channelCards = document.querySelectorAll(".channel-card");
    if (channelCards[currentChannelIndex]) {
      channelCards[currentChannelIndex].focus();
    }
  }

  function readList(key) {
    try {
      var value = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(value) ? value : [];
    } catch (error) {
      return [];
    }
  }

  function isFavorite(id) {
    return readList("anime-tv-favorites").indexOf(id) !== -1;
  }

  function renderCards() {
    var query = searchInput.value.trim().toLowerCase();
    var favoritesOnly = document.querySelector(".nav-link.active").getAttribute("data-section") === "favorites";
    var visible = anime.filter(function (item) {
      var matchesQuery = !query || (item.title + " " + item.genre).toLowerCase().indexOf(query) !== -1;
      var matchesGenre = currentFilter === "all" || item.genre === currentFilter;
      var matchesFavorite = !favoritesOnly || isFavorite(item.id);
      return matchesQuery && matchesGenre && matchesFavorite;
    });

    grid.innerHTML = "";
    visible.forEach(function (item, index) {
      var card = document.createElement("button");
      card.type = "button";
      card.className = "anime-card";
      card.setAttribute("aria-label", item.title + ", " + item.genre + ", открыть");
      card.style.setProperty("--art-background", item.background);
      card.innerHTML =
        '<div class="card-art"><span class="card-glyph" aria-hidden="true"></span><span class="card-number"></span></div>' +
        '<div class="card-copy"><div class="card-title-row"><h3 class="card-title"></h3><span class="favorite-mark" aria-hidden="true"></span></div><p class="card-meta"></p></div>';
      card.querySelector(".card-glyph").textContent = item.glyph;
      card.querySelector(".card-number").textContent = "ANIME  /  " + String(index + 1).padStart(2, "0");
      card.querySelector(".card-title").textContent = item.title;
      card.querySelector(".favorite-mark").textContent = isFavorite(item.id) ? "♥" : "";
      card.querySelector(".card-meta").textContent = item.genre + "  ·  " + item.year + "  ·  " + getSeriesSummary(item);
      card.addEventListener("click", function () {
        openDetails(item);
      });
      grid.appendChild(card);
    });
    emptyState.hidden = visible.length > 0;
  }

  function openDetails(item) {
    selectedAnime = item;
    document.getElementById("detail-art").style.setProperty("--art-background", item.background);
    document.getElementById("detail-title").textContent = item.title;
    document.getElementById("detail-genre").textContent = item.genre + "  ·  " + item.year + "  ·  " + getSeriesSummary(item);
    document.getElementById("detail-description").textContent = item.description;
    var parts = getSeriesParts(item);
    var partSelect = document.getElementById("part-select");
    partSelect.innerHTML = "";
    parts.forEach(function (part, index) {
      var option = document.createElement("option");
      option.value = String(index);
      option.textContent = getPartTitle(part);
      partSelect.appendChild(option);
    });
    var progress = readProgress()[item.id] || { part: 0, episode: 1 };
    partSelect.value = String(Math.min(progress.part || 0, parts.length - 1));
    renderEpisodeOptions(progress.episode || 1);
    updateEpisodeSourceInput();
    document.getElementById("detail-status").textContent = "";
    updateFavoriteButton();
    detailDialog.showModal();
    window.setTimeout(function () {
      document.getElementById("marathon-button").focus();
    }, 0);
  }

  function getEpisodeCount(item, partIndex) {
    return window.ANIME_TV_MARATHON.getEpisodeCount(getSeriesMetadata(item) || item, partIndex);
  }

  function getSeriesMetadata(item) {
    if (!guide || !Array.isArray(guide.series)) {
      return null;
    }
    return guide.series.find(function (series) { return series.id === item.id; }) || null;
  }

  function getSeriesParts(item) {
    var series = getSeriesMetadata(item);
    return series && Array.isArray(series.parts) && series.parts.length
      ? series.parts
      : item.parts && item.parts.length ? item.parts : ["Сезон 1"];
  }

  function getSeriesSummary(item) {
    var series = getSeriesMetadata(item);
    if (!series || !Array.isArray(series.parts) || !series.parts.length) {
      return item.episodes;
    }
    var episodeTotal = series.parts.reduce(function (total, part) {
      return total + Number(part.episodeCount || 0);
    }, 0);
    return episodeTotal + " серий · " + series.parts.length + (series.parts.length === 1 ? " сезон" : " сезона");
  }

  function getPartTitle(part) {
    return typeof part === "string" ? part : part.title || part.id || "Часть";
  }

  function getSelectedPart() {
    return Number(document.getElementById("part-select").value) || 0;
  }

  function getSelectedEpisode() {
    return Number(document.getElementById("episode-select").value) || 1;
  }

  function renderEpisodeOptions(selectedEpisode) {
    var select = document.getElementById("episode-select");
    var count = getEpisodeCount(selectedAnime, getSelectedPart());
    select.innerHTML = "";
    for (var number = 1; number <= count; number += 1) {
      var option = document.createElement("option");
      option.value = String(number);
      option.textContent = "Серия " + number;
      select.appendChild(option);
    }
    select.value = String(Math.min(Math.max(1, selectedEpisode), count));
  }

  function getEpisodeSourceKey(item, part, episode) {
    return item.id + ":" + part + ":" + episode;
  }

  function getEpisodeSource(item, part, episode) {
    var sources = readVideoSources();
    return sources[getEpisodeSourceKey(item, part, episode)] || (part === 0 && episode === 1 ? sources[item.id] : "") || "";
  }

  function updateEpisodeSourceInput() {
    document.getElementById("video-url").value =
      getEpisodeSource(selectedAnime, getSelectedPart(), getSelectedEpisode());
  }

  function readVideoSources() {
    try {
      var value = JSON.parse(localStorage.getItem("anime-tv-video-sources") || "{}");
      return value && typeof value === "object" && !Array.isArray(value) ? value : {};
    } catch (error) {
      return {};
    }
  }

  function saveVideoSource() {
    if (!selectedAnime) {
      return false;
    }

    var input = document.getElementById("video-url");
    var url = input.value.trim();
    var status = document.getElementById("detail-status");
    if (!/^https?:\/\//i.test(url)) {
      status.textContent = "Введите полную ссылку, начинающуюся с http:// или https://.";
      input.focus();
      return false;
    }

    var sources = readVideoSources();
    sources[getEpisodeSourceKey(selectedAnime, getSelectedPart(), getSelectedEpisode())] = url;
    localStorage.setItem("anime-tv-video-sources", JSON.stringify(sources));
    status.textContent = "Ссылка серии сохранена на этом телевизоре.";
    return true;
  }

  function readProgress() {
    try {
      var value = JSON.parse(localStorage.getItem("anime-tv-marathon-progress") || "{}");
      return value && typeof value === "object" && !Array.isArray(value) ? value : {};
    } catch (error) {
      return {};
    }
  }

  function saveProgress(part, episode) {
    var progress = readProgress();
    progress[selectedAnime.id] = { part: part, episode: episode };
    localStorage.setItem("anime-tv-marathon-progress", JSON.stringify(progress));
  }

  function playSelectedEpisode(part, episode, messageIfMissing) {
    var url = getEpisodeSource(selectedAnime, part, episode);
    document.getElementById("part-select").value = String(part);
    document.getElementById("episode-select").value = String(episode);
    updateEpisodeSourceInput();
    if (!isPlaybackUrl(url)) {
      document.getElementById("detail-status").textContent = messageIfMissing;
      return false;
    }
    saveProgress(part, episode);
    detailDialog.close();
    var parts = getSeriesParts(selectedAnime);
    document.getElementById("player-title").textContent =
      selectedAnime.title + " · " + getPartTitle(parts[part]) + " · серия " + episode;
    videoPlayer.src = url;
    if (!playerDialog.open) {
      playerDialog.showModal();
    }
    videoPlayer.play().catch(function () {
      document.getElementById("player-title").textContent += " — нажмите ▶ для запуска";
    });
    return true;
  }

  function startMarathon() {
    playSelectedEpisode(0, 1, "Добавьте разрешённую ссылку для первой серии, чтобы начать марафон.");
    document.getElementById("part-select").value = "0";
    renderEpisodeOptions(1);
    updateEpisodeSourceInput();
  }

  function updateFavoriteButton() {
    var button = document.getElementById("favorite-button");
    button.textContent = isFavorite(selectedAnime.id) ? "♥ Убрать из избранного" : "♡ В избранное";
  }

  function toggleFavorite() {
    var favorites = readList("anime-tv-favorites");
    var index = favorites.indexOf(selectedAnime.id);
    if (index === -1) {
      favorites.push(selectedAnime.id);
    } else {
      favorites.splice(index, 1);
    }
    localStorage.setItem("anime-tv-favorites", JSON.stringify(favorites));
    updateFavoriteButton();
    renderCards();
  }

  function startPlayback() {
    var url = document.getElementById("video-url").value.trim();
    if (url && !saveVideoSource()) {
      return;
    }
    if (!url) {
      url = getEpisodeSource(selectedAnime, getSelectedPart(), getSelectedEpisode());
    }
    if (!url) {
      document.getElementById("detail-status").textContent = "Сначала добавьте разрешённую ссылку на эту серию.";
      document.getElementById("video-url").focus();
      return;
    }

    playSelectedEpisode(getSelectedPart(), getSelectedEpisode(), "Ссылка этой серии не найдена.");
  }

  function playNextEpisode() {
    var parts = getSeriesParts(selectedAnime);
    var part = getSelectedPart();
    var episode = getSelectedEpisode();
    var next = window.ANIME_TV_MARATHON.getNextEpisode(getSeriesMetadata(selectedAnime) || selectedAnime, part, episode);
    if (!next) {
      document.getElementById("player-title").textContent = selectedAnime.title + " — марафон завершён";
      return;
    }
    part = next.part;
    episode = next.episode;

    if (!playSelectedEpisode(part, episode, "")) {
      saveProgress(part, episode);
      document.getElementById("player-title").textContent =
        "Следующая: " + selectedAnime.title + " · " + getPartTitle(parts[part]) + " · серия " + episode + ". Добавьте её ссылку в каталоге.";
    }
  }

  function closePlayer() {
    videoPlayer.pause();
    videoPlayer.removeAttribute("src");
    videoPlayer.load();
    if (playerDialog.open) {
      playerDialog.close();
    }
  }

  function getActiveDialog() {
    if (liveDialog.open) {
      return liveDialog;
    }
    if (playerDialog.open) {
      return playerDialog;
    }
    if (detailDialog.open) {
      return detailDialog;
    }
    return null;
  }

  function getFocusableElements(container) {
    var selector = "button, a[href], input:not([type='hidden']), [tabindex]:not([tabindex='-1'])";
    return Array.prototype.slice.call((container || document).querySelectorAll(selector))
      .filter(function (element) {
        return element.getClientRects().length > 0 && !element.disabled;
      });
  }

  function focusFirst(container) {
    var elements = getFocusableElements(container);
    if (elements.length) {
      elements[0].focus();
    }
  }

  document.getElementById("live-close-button").addEventListener("click", closeLive);
  document.getElementById("live-previous-button").addEventListener("click", function () {
    changeChannel(-1);
  });
  document.getElementById("live-next-button").addEventListener("click", function () {
    changeChannel(1);
  });
  document.getElementById("live-play-button").addEventListener("click", toggleLivePlayback);
  document.getElementById("save-url-button").addEventListener("click", function () {
    if (saveVideoSource()) {
      renderCards();
    }
  });
  document.getElementById("play-button").addEventListener("click", startPlayback);
  document.getElementById("marathon-button").addEventListener("click", startMarathon);
  document.getElementById("part-select").addEventListener("change", function () {
    renderEpisodeOptions(1);
    updateEpisodeSourceInput();
  });
  document.getElementById("episode-select").addEventListener("change", updateEpisodeSourceInput);
  document.getElementById("favorite-button").addEventListener("click", toggleFavorite);
  document.getElementById("player-back-button").addEventListener("click", closePlayer);
  document.getElementById("player-next-button").addEventListener("click", playNextEpisode);
  videoPlayer.addEventListener("ended", playNextEpisode);
  searchInput.addEventListener("input", renderCards);
  liveVideo.addEventListener("waiting", function () {
    if (liveDialog.open) {
      setLiveStatus("Загрузка потока…");
    }
  });
  liveVideo.addEventListener("playing", function () {
    liveErrorStreak = 0;
    document.getElementById("live-screen").classList.add("has-video");
    document.getElementById("live-play-button").textContent = "Ⅱ Пауза";
    setLiveStatus("");
  });
  liveVideo.addEventListener("loadedmetadata", seekToLivePosition);
  liveVideo.addEventListener("pause", function () {
    if (liveDialog.open && isPlaybackUrl(getLiveProgram(currentProgramIndex) && getLiveProgram(currentProgramIndex).playbackUrl)) {
      document.getElementById("live-play-button").textContent = "▶ Смотреть";
    }
  });
  liveVideo.addEventListener("error", function () {
    var source = liveSource;
    if (!liveDialog.open || !source || source.hls || source.failed || !liveVideo.error) {
      return;
    }
    if (!source.triedHlsJs && isHlsUrl(source.url) && supportsHlsJs()) {
      attachHlsJs(source);
      return;
    }
    reportLiveError(source, "код " + liveVideo.error.code);
  });
  liveVideo.addEventListener("ended", function () {
    if (liveDialog.open) {
      advanceLiveProgram();
    }
  });
  liveVideo.addEventListener("timeupdate", function () {
    if (Number.isFinite(liveVideo.duration) && liveVideo.duration > 0) {
      var progress = Math.round(liveVideo.currentTime / liveVideo.duration * 100);
      document.querySelector(".live-progress span").style.width = Math.max(0, Math.min(100, progress)) + "%";
    }
  });

  document.querySelectorAll(".filter-chip").forEach(function (button) {
    button.addEventListener("click", function () {
      currentFilter = button.getAttribute("data-filter");
      document.querySelectorAll(".filter-chip").forEach(function (chip) {
        chip.classList.toggle("selected", chip === button);
      });
      renderCards();
    });
  });

  document.querySelectorAll(".nav-link").forEach(function (button) {
    button.addEventListener("click", function () {
      var section = button.getAttribute("data-section");
      document.querySelectorAll(".nav-link").forEach(function (link) {
        link.classList.toggle("active", link === button);
      });
      document.getElementById("channels-section").hidden = section !== "channels";
      document.getElementById("catalog-section").hidden = section === "channels";
      document.querySelector(".search").hidden = section === "channels";
      document.getElementById("section-title").textContent = section === "favorites" ? "Избранное" : "Каталог";
      renderCards();
    });
  });

  document.addEventListener("keydown", function (event) {
    var key = event.key;
    var keyCode = event.keyCode || event.which;
    var activeDialog = getActiveDialog();
    if (liveDialog.open) {
      if (key === "ChannelUp" || keyCode === 427 || key === "ArrowUp") {
        event.preventDefault();
        changeChannel(1);
        return;
      }
      if (key === "ChannelDown" || keyCode === 428 || key === "ArrowDown") {
        event.preventDefault();
        changeChannel(-1);
        return;
      }
    }
    var mediaPlay = key === "MediaPlay" || key === "Play" || keyCode === 415;
    var mediaPause = key === "MediaPause" || key === "Pause" || keyCode === 19;
    var mediaToggle = key === "MediaPlayPause" || keyCode === 179;
    var mediaStop = key === "MediaStop" || key === "Stop" || keyCode === 413;
    if (mediaPlay || mediaPause || mediaToggle || mediaStop) {
      event.preventDefault();
      if (liveDialog.open) {
        var liveProgram = getLiveProgram(currentProgramIndex);
        if (liveProgram && isEmbedUrl(liveProgram.embedUrl) && mediaPause) {
          liveEmbed.focus();
          setLiveStatus("Пауза управляется внутри плеера источника.");
        } else if (liveProgram && isEmbedUrl(liveProgram.embedUrl) && mediaStop) {
          stopLiveEmbed();
          document.getElementById("live-play-button").textContent = "▶ Открыть плеер";
          setLiveStatus("Плеер остановлен.");
        } else if (mediaStop || mediaPause) {
          liveVideo.pause();
          if (mediaStop && Number.isFinite(liveVideo.duration)) {
            liveVideo.currentTime = 0;
          }
          liveSeekOffsetSeconds = 0;
        } else if (mediaPlay) {
          playLiveProgram();
        } else {
          toggleLivePlayback();
        }
      } else if (playerDialog.open) {
        if (mediaStop) {
          videoPlayer.pause();
          videoPlayer.currentTime = 0;
          document.getElementById("player-title").textContent = "Остановлено";
        } else if (mediaPause) {
          videoPlayer.pause();
        } else if (mediaPlay) {
          if (videoPlayer.paused) {
            videoPlayer.play().catch(function () {
              document.getElementById("player-title").textContent = "Нажмите OK для запуска";
            });
          }
        } else if (videoPlayer.paused) {
          videoPlayer.play().catch(function () {
            document.getElementById("player-title").textContent = "Нажмите OK для запуска";
          });
        } else {
          videoPlayer.pause();
        }
      } else if (detailDialog.open && selectedAnime && mediaPlay) {
        startPlayback();
      } else if (mediaPlay && liveChannels.length) {
        startLive(liveChannels[0].id);
      }
      return;
    }
    var backPressed = key === "Escape" || key === "Backspace" || keyCode === 461 || keyCode === 10009;
    if (backPressed) {
      if (liveDialog.open) {
        event.preventDefault();
        closeLive();
      } else if (playerDialog.open) {
        event.preventDefault();
        closePlayer();
      } else if (detailDialog.open) {
        event.preventDefault();
        detailDialog.close();
      }
      return;
    }

    var directionByKeyCode = {
      37: "ArrowLeft",
      38: "ArrowUp",
      39: "ArrowRight",
      40: "ArrowDown"
    };
    if (directionByKeyCode[keyCode]) {
      key = directionByKeyCode[keyCode];
    }
    if (!/^(ArrowLeft|ArrowRight|ArrowUp|ArrowDown)$/.test(key)) {
      return;
    }
    if (event.target.matches("video") || (event.target.matches("input, textarea") && (key === "ArrowLeft" || key === "ArrowRight"))) {
      return;
    }

    var current = document.activeElement;
    var focusableElements = getFocusableElements(activeDialog);
    if (!focusableElements.length) {
      return;
    }
    if (!current || current === document.body || !focusableElements.includes(current)) {
      event.preventDefault();
      focusFirst(activeDialog);
      return;
    }

    var currentRect = current.getBoundingClientRect();
    var candidates = focusableElements.filter(function (element) { return element !== current; });
    var direction = key.replace("Arrow", "").toLowerCase();
    var best = null;
    var bestScore = Infinity;

    candidates.forEach(function (candidate) {
      var rect = candidate.getBoundingClientRect();
      var dx = rect.left + rect.width / 2 - (currentRect.left + currentRect.width / 2);
      var dy = rect.top + rect.height / 2 - (currentRect.top + currentRect.height / 2);
      var forward = direction === "left" ? dx < -2 : direction === "right" ? dx > 2 : direction === "up" ? dy < -2 : dy > 2;
      if (!forward) {
        return;
      }
      var primary = direction === "left" || direction === "right" ? Math.abs(dx) : Math.abs(dy);
      var secondary = direction === "left" || direction === "right" ? Math.abs(dy) : Math.abs(dx);
      var score = primary + secondary * 1.65;
      if (score < bestScore) {
        best = candidate;
        bestScore = score;
      }
    });

    if (best) {
      event.preventDefault();
      best.focus();
    }
  });

  renderCards();
  loadLineup().then(function (lineup) {
    guide = lineup;
    liveChannels = lineup && Array.isArray(lineup.channels) ? lineup.channels : [];
    if (!liveChannels.length) {
      throw new Error("Программа передач не содержит каналов.");
    }
    setGuideStatus(liveChannels.length + " " + channelsWord(liveChannels.length) + " · расписание по местному времени");
    renderChannelCards();
  }).catch(function (error) {
    var localGuide = window.ANIME_TV_LINEUP;
    liveChannels = localGuide && Array.isArray(localGuide.channels) ? localGuide.channels : [];
    setGuideStatus(error.message + (liveChannels.length ? " Показана локальная демо-сетка." : ""));
    renderChannelCards();
  });
  window.setInterval(renderChannelCards, 60000);
  window.requestAnimationFrame(function () {
    var firstChannel = document.querySelector(".channel-card");
    if (firstChannel) {
      firstChannel.focus();
    }
  });
}());
