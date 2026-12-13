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
  var episodeHls = null;
  var liveDialog = document.getElementById("live-dialog");
  var liveVideo = document.getElementById("live-video");
  var liveEmbed = document.getElementById("live-embed");
  var liveFocusAnchor = document.getElementById("live-focus-anchor");
  var livePlayButton = document.getElementById("live-play-button");
  var selectedAnime = null;
  var currentFilter = "all";
  var guide = null;
  var liveChannels = [];
  var currentChannelIndex = 0;
  var livePrograms = [];
  var currentProgramIndex = 0;
  var liveScheduleDay = "";
  var liveScheduleTimer = null;
  var livePlaybackRequested = false;
  var liveOverlayTimer = null;
  var lastChannelKey = "anime-tv-last-channel";
  var fullscreenKey = "anime-tv-fullscreen-on-launch";
  var autoplaySetting = document.getElementById("autoplay-setting");
  var menuSection = "home";
  var topbar = document.querySelector(".topbar");
  var pageContent = document.querySelector("main");
  var focusBeforeDock = null;
  var libraryOpener = null;
  var libraryFocusRows = null;
  var verticalFocusTarget = null;
  var verticalFocusX = 0;
  var liveDockDismissed = false;
  var resumeAfterLibrary = false;

  var liveSource = null;
  var liveEmbedSession = null;
  var kodikOrigin = "https://kodikplayer.com";
  var aksorOrigin = "https://player.aksor.tv";
  var datavexOrigin = "https://api.datavex.ws";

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
    if (!livePlaybackRequested) {
      return;
    }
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
    setLiveStatus("Не удалось воспроизвести поток (" + reason + "). Нажмите «Смотреть», чтобы повторить.");
  }

  function attachHlsJs(source) {
    source.ready = false;
    source.triedHlsJs = true;
    source.seekPending = true;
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
    source.seekPending = true;
    liveVideo.src = source.url;
    playLiveVideo(source);
  }

  function attachLiveSource(url) {
    if (liveSource && liveSource.url === url && !liveSource.failed) {
      liveSource.seekPending = true;
      seekToLivePosition();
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
      seekPending: true,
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

  function getLiveSlot(channel, now) {
    var programs = channel && Array.isArray(channel.programs) ? channel.programs : [];
    var seconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds() + now.getMilliseconds() / 1000;
    for (var index = 0; index < programs.length; index += 1) {
      var program = programs[index];
      var start = (Number(program.startMinute) || 0) * 60;
      var duration = Math.max(1, Number(program.durationMinutes) || 1) * 60;
      if (seconds >= start && seconds < start + duration) {
        return { index: index, offset: seconds - start, duration: duration };
      }
    }
    return null;
  }

  function currentLiveOffset() {
    var slot = getLiveSlot(getChannel(currentChannelIndex), new Date());
    return slot && slot.index === currentProgramIndex ? slot.offset : 0;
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

  function isKodikEmbedOnWebOS(url) {
    return (window.PalmSystem || /web[o0]s/i.test(window.navigator.userAgent)) &&
      isEmbedUrl(url) && new URL(url).origin === kodikOrigin;
  }

  function canPlayEmbed(url) {
    return isEmbedUrl(url) && !isKodikEmbedOnWebOS(url);
  }

  function stopLiveEmbed() {
    liveEmbedSession = null;
    liveEmbed.removeAttribute("src");
    liveEmbed.classList.add("is-hidden");
    document.getElementById("live-screen").classList.remove("has-embed");
  }

  function setLiveStatus(message) {
    document.getElementById("live-status").textContent = message;
    if (message && !isLivePlaying()) {
      showLiveControls();
    }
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

  function sendEmbedCommand(method, seconds) {
    if (!liveEmbedSession) {
      return;
    }
    var origin = liveEmbedSession.origin;
    if (origin === kodikOrigin) {
      liveEmbed.contentWindow.postMessage({
        key: "kodik_player_api", value: { method: method, seconds: seconds }
      }, origin);
    } else if (origin === aksorOrigin) {
      liveEmbed.contentWindow.postMessage({ key: "player_" + method, value: seconds }, origin);
    }
  }

  function seekLiveEmbed() {
    var session = liveEmbedSession;
    if (!session || (session.origin !== kodikOrigin && session.origin !== aksorOrigin)) {
      return;
    }
    var offset = currentLiveOffset();
    var target = session.duration > 0 ? Math.min(offset, Math.max(0, session.duration - 0.25)) : offset;
    sendEmbedCommand("seek", target);
  }

  function openLiveEmbed(url) {
    var player = new URL(url);
    if (player.origin === datavexOrigin) {
      // DataVex reads the share timestamp from its own URL when the embed has no referrer.
      liveEmbed.setAttribute("referrerpolicy", "no-referrer");
      player.searchParams.set("t", String(Math.max(0.01, Math.floor(currentLiveOffset()))));
    } else {
      liveEmbed.removeAttribute("referrerpolicy");
    }
    liveEmbedSession = { url: url, origin: player.origin, seekPending: true, duration: 0, playing: false };
    liveVideo.classList.add("is-hidden");
    liveEmbed.classList.remove("is-hidden");
    document.getElementById("live-screen").classList.add("has-embed");
    liveEmbed.src = player.href;
    document.getElementById("live-play-button").textContent = "▶ Смотреть";
    setLiveStatus("Загрузка видео. Если эфир не начнётся, нажмите ▶ в плеере.");
  }

  function playLiveProgram() {
    var program = getLiveProgram(currentProgramIndex);
    if (!program) {
      setLiveStatus("Для этой передачи пока не добавлена разрешённая ссылка на видео.");
      return;
    }

    if (canPlayEmbed(program.embedUrl)) {
      if (!liveEmbedSession || liveEmbedSession.url !== program.embedUrl) {
        openLiveEmbed(program.embedUrl);
      } else {
        liveEmbedSession.seekPending = true;
        seekLiveEmbed();
        sendEmbedCommand("play");
        if (isLiveFullscreen() && liveEmbedSession.origin === datavexOrigin && !liveEmbedSession.playing) {
          liveEmbed.focus();
        }
      }
      return;
    }

    if (!isPlaybackUrl(program.playbackUrl)) {
      setLiveStatus(isKodikEmbedOnWebOS(program.embedUrl)
        ? "Телевизор не доверяет сертификату плеера этой передачи."
        : "Для этой передачи пока не добавлена разрешённая ссылка на видео.");
      return;
    }

    stopLiveEmbed();
    attachLiveSource(program.playbackUrl);
  }

  function seekToLivePosition() {
    if (!liveSource || !liveSource.seekPending || !Number.isFinite(liveVideo.duration) || liveVideo.duration <= 0) {
      return;
    }
    var offset = currentLiveOffset();
    var target = liveVideo.loop ? offset % liveVideo.duration : Math.min(offset, Math.max(0, liveVideo.duration - 0.25));
    try {
      if (Math.abs(liveVideo.currentTime - target) > 0.75) {
        liveVideo.currentTime = target;
      }
      liveSource.seekPending = false;
    } catch (error) {
      // Some players expose the duration before they accept a seek.
    }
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
    var metadata = [episodeLabel, program.dubbing, program.genre, program.ageRating].filter(Boolean).join("  ·  ");
    document.getElementById("live-program-meta").textContent = metadata;
    renderHomeProgram(program, metadata);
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

    if (canPlayEmbed(program.embedUrl)) {
      liveVideo.classList.add("is-hidden");
      document.getElementById("live-play-button").textContent = "▶ Открыть плеер";
    } else if (isPlaybackUrl(program.playbackUrl)) {
      document.getElementById("live-play-button").textContent = "▶ Смотреть";
    } else {
      document.getElementById("live-play-button").textContent = "Видео не подключено";
    }
    if (autoplay) {
      playLiveProgram();
    }
  }

  function loadLineup() {
    var feedUrl = window.ANIME_TV_LINEUP_URL;
    if (!feedUrl) {
      return Promise.resolve(window.ANIME_TV_LINEUP);
    }
    return fetch(feedUrl, { headers: { Accept: "application/json" }, cache: "no-store" }).then(function (response) {
      if (!response.ok) {
        throw new Error("Сервер программы передач вернул HTTP " + response.status + ".");
      }
      return response.json();
    }).then(function (result) {
      if (!result || !Array.isArray(result.channels)) {
        throw new Error("API не содержит список каналов.");
      }
      var bundled = window.ANIME_TV_LINEUP;
      if (bundled && bundled.generatedAt && Array.isArray(bundled.channels)) {
        var installedById = new Map(bundled.channels.map(function (channel) { return [channel.id, channel]; }));
        result.channels = result.channels.map(function (channel) {
          var installed = installedById.get(channel.id);
          if (!installed || !installed.programs || !installed.programs.length) {
            return channel;
          }
          var published = channel.programs || [];
          var needsDirectPlayback = !published.some(function (program) {
            return isPlaybackUrl(program.playbackUrl);
          }) && installed.programs.every(function (program) {
            return isPlaybackUrl(program.playbackUrl);
          });
          var replacesBlockedEmbed = published.some(function (program) {
            return isKodikEmbedOnWebOS(program.embedUrl);
          }) && !installed.programs.some(function (program) {
            return isKodikEmbedOnWebOS(program.embedUrl);
          });
          return needsDirectPlayback || replacesBlockedEmbed ? installed : channel;
        });
        var publishedIds = new Set(result.channels.map(function (channel) { return channel.id; }));
        result.channels = result.channels.concat(bundled.channels.filter(function (channel) {
          return !publishedIds.has(channel.id);
        }));
      }
      return result;
    });
  }

  function isLiveFullscreen() {
    return liveDialog.classList.contains("live-fullscreen");
  }

  function isLivePlaying() {
    return livePlaybackRequested && (liveEmbedSession
      ? liveEmbedSession.playing
      : liveSource && !liveSource.failed && !liveVideo.paused && liveVideo.readyState >= 2);
  }

  function scheduleLiveControlsHide() {
    window.clearTimeout(liveOverlayTimer);
    if (isLiveFullscreen() && isLivePlaying() && !liveDialog.classList.contains("live-controls-hidden")) {
      liveOverlayTimer = window.setTimeout(function () {
        if (isLiveFullscreen() && isLivePlaying()) {
          if (liveDialog.contains(document.activeElement)) {
            liveFocusAnchor.focus();
          }
          liveDialog.classList.add("live-controls-hidden");
        }
      }, 5000);
    }
  }

  function showLiveControls() {
    var wasHidden = liveDialog.classList.contains("live-controls-hidden");
    liveDialog.classList.remove("live-controls-hidden");
    if (wasHidden && document.activeElement === liveFocusAnchor) {
      livePlayButton.focus();
    }
    scheduleLiveControlsHide();
  }

  function setLiveFullscreen(fullscreen) {
    liveDialog.classList.toggle("live-fullscreen", fullscreen);
    document.body.classList.toggle("tv-fullscreen", fullscreen);
    showLiveControls();
    updateLiveDock();
  }

  function updateLiveDock() {
    var docked = menuSection !== "home" && liveDialog.open && !liveDockDismissed && !isLiveFullscreen();
    liveDialog.classList.toggle("live-docked", docked);
    document.body.classList.toggle("tv-live-docked", docked);
    document.getElementById("home-section").hidden = menuSection !== "home" && !docked;
  }

  function startLive(channelId, fullscreen) {
    if (!liveChannels.length) {
      setGuideStatus("Нет доступной сетки каналов.");
      return;
    }
    var channelIndex = liveChannels.findIndex(function (channel) { return channel.id === channelId; });
    currentChannelIndex = channelIndex < 0 ? 0 : channelIndex;
    var channel = getChannel(currentChannelIndex);
    livePrograms = channel.programs || [];
    liveScheduleDay = "";
    livePlaybackRequested = true;
    liveDockDismissed = false;
    try {
      localStorage.setItem(lastChannelKey, channel.id);
    } catch (error) {
      // The channel is still usable when storage is disabled.
    }
    selectMenuSection("home");
    setLiveFullscreen(fullscreen !== false);
    if (!liveDialog.open) {
      liveDialog.show();
    }
    if (isLiveFullscreen()) {
      document.getElementById("live-play-button").focus();
    }
    syncLiveSchedule();
    if (liveScheduleTimer === null) {
      liveScheduleTimer = window.setInterval(syncLiveSchedule, 1000);
    }
  }

  function startInitialChannel() {
    var channelId;
    try {
      channelId = localStorage.getItem(lastChannelKey);
    } catch (error) {
      // Use the default channel if storage is disabled.
    }
    var now = new Date();
    var available = liveChannels.filter(function (channel) {
      var slot = getLiveSlot(channel, now);
      var program = slot && channel.programs[slot.index];
      return program && (isPlaybackUrl(program.playbackUrl) || canPlayEmbed(program.embedUrl));
    });
    var channel = available.find(function (item) { return item.id === channelId; }) || available[0];
    if (channel) {
      startLive(channel.id, autoplaySetting.checked);
    }
  }

  function syncLiveSchedule() {
    if (!liveDialog.open) {
      return false;
    }
    var now = new Date();
    var day = now.toDateString();
    var slot = getLiveSlot(getChannel(currentChannelIndex), now);
    if (!slot) {
      if (liveSource || liveEmbed.getAttribute("src")) {
        stopLiveSource();
        stopLiveEmbed();
      }
      liveScheduleDay = "";
      document.getElementById("live-screen").classList.remove("has-video");
      setLiveStatus("На это время нет передачи в программе.");
      return false;
    }
    var changed = liveScheduleDay !== day || currentProgramIndex !== slot.index;
    if (changed) {
      liveScheduleDay = day;
      currentProgramIndex = slot.index;
      setLiveStatus("");
      showLiveInfo(livePlaybackRequested);
    }
    var width = (100 * slot.offset / slot.duration) + "%";
    document.querySelector(".live-progress span").style.width = width;
    document.getElementById("home-progress-fill").style.width = width;
    document.getElementById("home-elapsed").textContent = formatRuntime(slot.offset);
    document.getElementById("home-duration").textContent = formatRuntime(slot.duration);
    return changed;
  }

  function finishLiveProgram() {
    if (liveDialog.open && !syncLiveSchedule()) {
      setLiveStatus("Передача закончилась. Следующая начнётся по расписанию.");
    }
  }

  function setGuideStatus(message) {
    document.getElementById("guide-status").textContent = message;
  }

  function formatRuntime(seconds) {
    return Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");
  }

  function renderMenuClock() {
    var now = new Date();
    document.getElementById("menu-time").textContent = formatScheduleTime(now.getHours() * 60 + now.getMinutes());
    document.getElementById("menu-date").textContent = now.toLocaleDateString("ru-RU", {
      weekday: "short", month: "short", day: "numeric"
    });
  }

  function renderHomeProgram(program, metadata) {
    document.getElementById("home-program-title").textContent = program.title;
    document.getElementById("home-program-meta").textContent = metadata;
    document.getElementById("home-watch-button").disabled = false;
    var upcoming = document.getElementById("home-upcoming");
    upcoming.textContent = "";
    for (var step = 1; step <= Math.min(3, livePrograms.length - 1); step += 1) {
      var next = getLiveProgram(currentProgramIndex + step);
      var row = document.createElement("li");
      var time = document.createElement("time");
      var title = document.createElement("span");
      time.textContent = formatScheduleTime(next.startMinute);
      title.textContent = next.title + (next.episode ? " · с. " + next.episode : "");
      row.appendChild(time);
      row.appendChild(title);
      upcoming.appendChild(row);
    }
    if (!upcoming.children.length) {
      var empty = document.createElement("li");
      empty.textContent = "Эта передача повторяется";
      upcoming.appendChild(empty);
    }
    document.querySelectorAll("[data-quick-channel]").forEach(function (button) {
      button.setAttribute("aria-pressed", String(button.dataset.quickChannel === getChannel(currentChannelIndex).id));
    });
  }

  function isCinemaChannel(channel) {
    return channel.id === "kinogo" || channel.id.indexOf("kinogo-") === 0;
  }

  function renderHomeChannels() {
    var row = document.getElementById("home-channels");
    row.textContent = "";
    var picks = ["ongoing", "kinogo", "yummyanime", "yummyanime-naruto", "yummyanime-bleach", "top", "movies"].map(function (id) {
      return liveChannels.find(function (channel) { return channel.id === id; });
    }).filter(Boolean);
    (picks.length ? picks : liveChannels.slice(0, 4)).forEach(function (channel) {
      var button = document.createElement("button");
      var mark = document.createElement("span");
      button.type = "button";
      button.className = "tv-channel-tile";
      button.dataset.quickChannel = channel.id;
      button.style.setProperty("--channel-accent", channel.accent || "var(--accent)");
      mark.setAttribute("aria-hidden", "true");
      mark.textContent = channel.logo || "▶";
      button.appendChild(mark);
      button.appendChild(document.createTextNode(channel.id === "kinogo" ? "Кино ТВ" : channel.name));
      button.addEventListener("click", function () { startLive(channel.id); });
      row.appendChild(button);
    });
  }

  function renderHomeHistory() {
    var row = document.getElementById("home-history");
    var progress = readProgress();
    row.textContent = "";
    anime.filter(function (item) { return progress[item.id]; }).slice(0, 3).forEach(function (item) {
      var button = document.createElement("button");
      var detail = document.createElement("span");
      var title = document.createElement("strong");
      button.type = "button";
      button.className = "tv-library-card";
      button.dataset.animeId = item.id;
      detail.textContent = "Серия " + progress[item.id].episode;
      title.textContent = item.title;
      button.appendChild(detail);
      button.appendChild(title);
      button.addEventListener("click", function () { openDetails(item, button); });
      row.appendChild(button);
    });
    document.getElementById("home-continue-section").hidden = !row.children.length;
  }

  function renderChannelCards() {
    var grid = document.getElementById("channel-grid");
    var clock = new Date();
    // Сетка перерисовывается раз в минуту — запоминаем, какая карточка была в фокусе.
    var focusedCard = grid.contains(document.activeElement) ? document.activeElement : null;
    var dockReturnCard = grid.contains(focusBeforeDock) ? focusBeforeDock : null;
    grid.innerHTML = "";
    liveChannels.forEach(function (channel) {
      if (menuSection === "cinema" && !isCinemaChannel(channel)) {
        return;
      }
      var programs = channel.programs || [];
      var slot = getLiveSlot(channel, clock);
      var now = slot && programs[slot.index];
      var next = slot && programs[(slot.index + 1) % programs.length];
      var card = document.createElement("button");
      card.type = "button";
      card.className = "channel-card";
      card.dataset.channelId = channel.id;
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
    function updatedCard(previous) {
      return Array.prototype.find.call(grid.children, function (card) {
        return card.dataset.channelId === previous.dataset.channelId;
      });
    }
    if (focusedCard) {
      focusControl(updatedCard(focusedCard) || document.querySelector(".nav-link.active"));
    }
    if (dockReturnCard) {
      focusBeforeDock = updatedCard(dockReturnCard) || null;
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
    startLive(getChannel(currentChannelIndex + offset).id);
  }

  function resumeLive() {
    livePlaybackRequested = true;
    if (!syncLiveSchedule() && liveScheduleDay) {
      playLiveProgram();
    }
  }

  function pauseLive() {
    livePlaybackRequested = false;
    showLiveControls();
    if (liveEmbedSession) {
      if (liveEmbedSession.origin === kodikOrigin || liveEmbedSession.origin === aksorOrigin) {
        sendEmbedCommand("pause");
      } else {
        stopLiveEmbed();
        document.getElementById("live-play-button").textContent = "▶ Открыть плеер";
        setLiveStatus("Плеер остановлен.");
      }
    } else {
      liveVideo.pause();
    }
  }

  function toggleLivePlayback() {
    var program = getLiveProgram(currentProgramIndex);
    if (program && isEmbedUrl(program.embedUrl)) {
      if (liveEmbedSession && liveEmbedSession.playing) {
        pauseLive();
      } else {
        resumeLive();
      }
      return;
    }

    if (liveVideo.paused) {
      resumeLive();
    } else {
      pauseLive();
    }
  }

  function closeLive() {
    setLiveFullscreen(false);
    selectMenuSection("home");
    document.querySelector(".nav-link[data-section='home']").focus();
  }

  function expandLive() {
    if (!liveDialog.open) {
      return;
    }
    liveDockDismissed = false;
    selectMenuSection("home");
    setLiveFullscreen(true);
    document.getElementById("live-play-button").focus();
    if (!livePlaybackRequested || (liveVideo.paused && !liveEmbedSession)) {
      resumeLive();
    }
  }

  function suspendLiveForLibrary() {
    if (liveDialog.open && livePlaybackRequested) {
      resumeAfterLibrary = true;
      stopLivePlayback();
    }
  }

  function stopLivePlayback() {
    livePlaybackRequested = false;
    stopLiveSource();
    stopLiveEmbed();
    document.getElementById("live-screen").classList.remove("has-video");
    document.getElementById("live-play-button").textContent = "▶ Смотреть";
    setLiveStatus("");
  }

  function restoreLiveAfterLibrary() {
    if (resumeAfterLibrary && !detailDialog.open && !playerDialog.open) {
      resumeAfterLibrary = false;
      resumeLive();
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

  function loadLocalFavorites() {
    var script = document.createElement("script");
    script.src = "favorites.local.js";
    script.onload = function () {
      var saved = window.ANIME_TV_LOCAL_FAVORITES;
      if (!Array.isArray(saved)) {
        return;
      }
      var favorites = new Set(readList("anime-tv-favorites"));
      var imported = new Set(readList("anime-tv-imported-favorites"));
      saved.forEach(function (item) {
        if (!item || !/^aniliberty-\d+$/.test(item.id) || typeof item.title !== "string" ||
            anime.some(function (entry) { return entry.id === item.id; })) {
          return;
        }
        anime.push(item);
        if (!imported.has(item.id)) {
          favorites.add(item.id);
          imported.add(item.id);
        }
      });
      try {
        localStorage.setItem("anime-tv-favorites", JSON.stringify(Array.from(favorites)));
        localStorage.setItem("anime-tv-imported-favorites", JSON.stringify(Array.from(imported)));
      } catch (error) {
        // The imported cards remain available in the catalog if storage is disabled.
      }
      if (menuSection === "catalog" || menuSection === "favorites") {
        renderCards();
      }
      renderHomeHistory();
    };
    document.head.appendChild(script);
  }

  function renderPoster(container, url) {
    var previous = container.querySelector("img");
    if (previous) {
      previous.remove();
    }
    container.classList.remove("has-poster");
    if (!isEmbedUrl(url)) {
      return;
    }
    var poster = document.createElement("img");
    poster.alt = "";
    poster.loading = "lazy";
    poster.decoding = "async";
    poster.onload = function () {
      if (poster.parentNode === container) {
        container.classList.add("has-poster");
      }
    };
    container.prepend(poster);
    poster.src = url;
  }

  function renderCards() {
    libraryFocusRows = null;
    var focusedIndex = Array.prototype.indexOf.call(grid.children, document.activeElement);
    var focusedAnime = focusedIndex >= 0 ? document.activeElement.dataset.animeId : "";
    var query = searchInput.value.trim().toLowerCase();
    var favoritesOnly = document.querySelector(".nav-link.active").getAttribute("data-section") === "favorites";
    var visible = anime.filter(function (item) {
      var matchesQuery = !query || (item.title + " " + item.genre).toLowerCase().indexOf(query) !== -1;
      var matchesGenre = currentFilter === "all" || item.genre.split(" · ").indexOf(currentFilter) !== -1;
      var matchesFavorite = !favoritesOnly || isFavorite(item.id);
      return matchesQuery && matchesGenre && matchesFavorite;
    });

    grid.innerHTML = "";
    var cards = document.createDocumentFragment();
    visible.forEach(function (item, index) {
      var card = document.createElement("button");
      card.type = "button";
      card.className = "anime-card";
      card.dataset.animeId = item.id;
      card.setAttribute("aria-label", item.title + ", " + item.genre + ", открыть");
      card.style.setProperty("--art-background", item.background);
      card.innerHTML =
        '<div class="card-art"><span class="card-glyph" aria-hidden="true"></span><span class="card-number"></span></div>' +
        '<div class="card-copy"><div class="card-title-row"><h3 class="card-title"></h3><span class="favorite-mark" aria-hidden="true"></span></div><p class="card-meta"></p></div>';
      card.querySelector(".card-glyph").textContent = item.glyph;
      card.querySelector(".card-number").textContent = item.posterUrl ? "" : "ANIME  /  " + String(index + 1).padStart(2, "0");
      renderPoster(card.querySelector(".card-art"), item.posterUrl);
      card.querySelector(".card-title").textContent = item.title;
      card.querySelector(".favorite-mark").textContent = isFavorite(item.id) ? "♥" : "";
      card.querySelector(".card-meta").textContent = item.genre + "  ·  " + item.year + "  ·  " + getSeriesSummary(item);
      card.addEventListener("click", function () {
        openDetails(item, card);
      });
      cards.appendChild(card);
    });
    grid.appendChild(cards);
    emptyState.hidden = visible.length > 0;
    if (focusedIndex >= 0) {
      var updatedIndex = visible.findIndex(function (item) { return item.id === focusedAnime; });
      focusControl(grid.children[updatedIndex < 0 ? Math.min(focusedIndex, visible.length - 1) : updatedIndex] ||
        document.querySelector(".filter-chip.selected"));
    }
  }

  function openDetails(item, opener) {
    libraryOpener = {
      element: opener,
      container: opener.parentElement,
      index: Array.prototype.indexOf.call(opener.parentElement.children, opener)
    };
    suspendLiveForLibrary();
    var art = document.getElementById("detail-art");
    art.style.setProperty("--art-background", item.background);
    renderPoster(art, item.posterUrl);
    document.getElementById("detail-title").textContent = item.title;
    document.getElementById("detail-genre").textContent = item.genre + "  ·  " + item.year + "  ·  " + getSeriesSummary(item);
    document.getElementById("detail-description").textContent = item.description;
    var progress = readProgress()[item.id] || { part: 0, episode: 1 };
    prepareEpisodeSelection(item, progress.part, progress.episode || 1);
    document.getElementById("detail-status").textContent = "";
    updateFavoriteButton();
    detailDialog.showModal();
    focusControl(document.getElementById("marathon-button"));
  }

  function prepareEpisodeSelection(item, partIndex, episode) {
    selectedAnime = item;
    var parts = getSeriesParts(item);
    var partSelect = document.getElementById("part-select");
    partSelect.innerHTML = "";
    parts.forEach(function (part, index) {
      var option = document.createElement("option");
      option.value = String(index);
      option.textContent = getPartTitle(part);
      partSelect.appendChild(option);
    });
    partSelect.value = String(Math.max(0, Math.min(Number(partIndex) || 0, parts.length - 1)));
    renderEpisodeOptions(episode);
    updateEpisodeSourceInput();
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

  function getEpisodeSource(item, part, episode, sources) {
    sources = sources || readVideoSources();
    return sources[getEpisodeSourceKey(item, part, episode)] ||
      (part === 0 && episode === 1 ? sources[item.id] : "") ||
      (part === 0 && item.streams ? item.streams[episode] : "") || "";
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

  function stopEpisodeHls() {
    if (episodeHls) {
      episodeHls.destroy();
      episodeHls = null;
    }
  }

  function playEpisodeSource(url, title) {
    stopEpisodeHls();
    videoPlayer.pause();
    videoPlayer.removeAttribute("src");
    videoPlayer.load();
    if (!isHlsUrl(url) || !supportsHlsJs()) {
      videoPlayer.src = url;
      videoPlayer.play().catch(function () {
        if (playerDialog.open && videoPlayer.getAttribute("src") === url) {
          document.getElementById("player-title").textContent = title + " — нажмите ▶ для запуска";
        }
      });
      return;
    }
    var hls = new window.Hls();
    episodeHls = hls;
    hls.on(window.Hls.Events.MANIFEST_PARSED, function () {
      if (episodeHls === hls && playerDialog.open && videoPlayer.paused) {
        videoPlayer.play().catch(function (error) {
          if (episodeHls === hls && error.name === "NotAllowedError") {
            document.getElementById("player-title").textContent = title + " — нажмите ▶ для запуска";
          }
        });
      }
    });
    hls.on(window.Hls.Events.ERROR, function (_event, data) {
      if (episodeHls === hls && data && data.fatal) {
        document.getElementById("player-title").textContent = title + " — ошибка воспроизведения HLS";
      }
    });
    hls.attachMedia(videoPlayer);
    hls.loadSource(url);
    videoPlayer.play().catch(function () {});
  }

  function playSelectedEpisode(part, episode, messageIfMissing) {
    var url = getEpisodeSource(selectedAnime, part, episode);
    if (part !== getSelectedPart()) {
      document.getElementById("part-select").value = String(part);
      renderEpisodeOptions(episode);
    }
    document.getElementById("episode-select").value = String(episode);
    updateEpisodeSourceInput();
    if (!isPlaybackUrl(url)) {
      document.getElementById("detail-status").textContent = messageIfMissing;
      return false;
    }
    suspendLiveForLibrary();
    saveProgress(part, episode);
    detailDialog.close();
    var parts = getSeriesParts(selectedAnime);
    var title = selectedAnime.title + " · " + getPartTitle(parts[part]) + " · серия " + episode;
    document.getElementById("player-title").textContent = title;
    if (!playerDialog.open) {
      playerDialog.showModal();
      focusControl(document.getElementById("player-back-button"));
    }
    playEpisodeSource(url, title);
    return true;
  }

  function startMarathon() {
    document.getElementById("part-select").value = "0";
    renderEpisodeOptions(1);
    updateEpisodeSourceInput();
    playSelectedEpisode(0, 1, "Добавьте разрешённую ссылку для первой серии, чтобы начать марафон.");
  }

  function playRandomFavorite() {
    libraryFocusRows = null;
    var status = document.getElementById("random-favorite-status");
    var favoriteIds = new Set(readList("anime-tv-favorites"));
    var sources = readVideoSources();
    var candidates = [];
    anime.forEach(function (item) {
      if (!favoriteIds.has(item.id)) {
        return;
      }
      var episodes = [];
      getSeriesParts(item).forEach(function (_part, index) {
        var count = getEpisodeCount(item, index);
        for (var episode = 1; episode <= count; episode += 1) {
          if (isPlaybackUrl(getEpisodeSource(item, index, episode, sources))) {
            episodes.push({ part: index, number: episode });
          }
        }
      });
      if (episodes.length) {
        candidates.push({ item: item, episodes: episodes });
      }
    });
    if (!candidates.length) {
      status.textContent = "В коллекции пока нет серий, доступных для просмотра.";
      return;
    }
    var chosen = candidates[Math.floor(Math.random() * candidates.length)];
    var episode = chosen.episodes[Math.floor(Math.random() * chosen.episodes.length)];
    status.textContent = "";
    libraryOpener = { element: document.getElementById("random-favorite-button") };
    prepareEpisodeSelection(chosen.item, episode.part, episode.number);
    playSelectedEpisode(episode.part, episode.number, "");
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
    var source = getEpisodeSource(selectedAnime, getSelectedPart(), getSelectedEpisode());
    if (url && url !== source && !saveVideoSource()) {
      return;
    }
    if (!url) {
      url = source;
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
    stopEpisodeHls();
    videoPlayer.pause();
    videoPlayer.removeAttribute("src");
    videoPlayer.load();
    if (playerDialog.open) {
      playerDialog.close();
    }
  }

  function getActiveDialog() {
    if (playerDialog.open) {
      return playerDialog;
    }
    if (detailDialog.open) {
      return detailDialog;
    }
    if (isLiveFullscreen()) {
      return liveDialog;
    }
    return null;
  }

  function getFocusableElements(container) {
    var selector = "button, a[href], input, select, textarea, [tabindex]";
    return Array.prototype.slice.call(container.querySelectorAll(selector))
      .filter(function (element) {
        return isFocusable(element) &&
          (container !== pageContent || !liveDialog.classList.contains("live-docked") || !liveDialog.contains(element));
      });
  }

  function isFocusable(element) {
    return element && element.tabIndex >= 0 && !element.disabled &&
      element.getClientRects().length > 0 && getComputedStyle(element).visibility === "visible";
  }

  function focusControl(element) {
    element.focus({ preventScroll: true });
    element.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  function getFocusRows(container) {
    var library = container === pageContent && (menuSection === "catalog" || menuSection === "favorites");
    if (library && libraryFocusRows) {
      return libraryFocusRows;
    }

    var controls = getFocusableElements(container).map(function (element) {
      var rect = element.getBoundingClientRect();
      return { element: element, x: window.scrollX + rect.left + rect.width / 2, y: rect.top + rect.height / 2, height: rect.height };
    }).sort(function (a, b) { return a.y - b.y; });

    var rows = [];
    controls.forEach(function (control) {
      var row = rows[rows.length - 1];
      if (!row || control.y - row[0].y >= Math.min(row[0].height, control.height) / 2) {
        rows.push([control]);
      } else {
        row.push(control);
      }
    });
    if (library) {
      libraryFocusRows = rows;
    }
    return rows;
  }

  function closestInRow(row, x) {
    return row.reduce(function (closest, control) {
      return Math.abs(control.x - x) < Math.abs(closest.x - x) ? control : closest;
    }).element;
  }

  function moveRemoteFocus(current, direction, dialog) {
    var docked = !dialog && liveDialog.classList.contains("live-docked");
    var dockFocused = docked && liveDialog.contains(current);
    var area = dialog || (dockFocused ? liveDialog : topbar.contains(current) ? topbar : pageContent);
    var rows = getFocusRows(area);
    var rowIndex = rows.findIndex(function (row) {
      return row.some(function (control) { return control.element === current; });
    });
    if (rowIndex === -1) {
      var initial = dialog ? rows[0] && rows[0][0].element : document.querySelector(".nav-link.active");
      if (initial) {
        focusControl(initial);
      }
      return;
    }

    var row = rows[rowIndex];
    var next;
    var horizontal = direction === "ArrowLeft" || direction === "ArrowRight";
    if (horizontal) {
      verticalFocusTarget = null;
      var step = direction === "ArrowLeft" ? -1 : 1;
      row.sort(function (a, b) { return a.x - b.x; });
      var index = row.findIndex(function (control) { return control.element === current; });
      var neighbor = row[index + step];
      var menuNeighbor = step < 0 ? current.previousElementSibling : current.nextElementSibling;
      if (current.matches(".nav-link") && menuNeighbor && menuNeighbor.matches(".nav-link")) {
        next = menuNeighbor;
      } else if (neighbor) {
        next = neighbor.element;
      } else if (step > 0 && area === topbar && docked) {
        focusBeforeDock = current;
        next = document.getElementById("live-dock-expand");
      }
    } else {
      var down = direction === "ArrowDown";
      if (verticalFocusTarget !== current) {
        verticalFocusX = row.find(function (control) { return control.element === current; }).x;
      }
      var adjacent = rows[rowIndex + (down ? 1 : -1)];
      if (adjacent) {
        next = closestInRow(adjacent, verticalFocusX);
      } else if (area === topbar && down) {
        var firstPageRow = getFocusRows(pageContent)[0];
        next = firstPageRow && closestInRow(firstPageRow, verticalFocusX);
      } else if (area === pageContent && !down) {
        next = document.querySelector(".nav-link.active");
      } else if (area === pageContent && down && docked) {
        focusBeforeDock = current;
        next = document.getElementById("live-dock-expand");
      } else if (dockFocused && !down) {
        next = isFocusable(focusBeforeDock) ? focusBeforeDock : document.querySelector(".nav-link.active");
      }
      verticalFocusTarget = next || current;
    }
    if (next) {
      focusControl(next);
    }
  }

  function finishLibraryNavigation() {
    restoreLiveAfterLibrary();
    if (detailDialog.open || playerDialog.open || !libraryOpener) {
      return;
    }
    var opener = libraryOpener;
    libraryOpener = null;
    if (!isFocusable(opener.element) && opener.container) {
      var replacement = Array.prototype.find.call(opener.container.children, function (card) {
        return card.dataset.animeId === opener.element.dataset.animeId;
      });
      opener.element = replacement || opener.container.children[Math.min(opener.index, opener.container.children.length - 1)];
    }
    focusControl(isFocusable(opener.element) ? opener.element : document.querySelector(".nav-link.active"));
  }

  function selectMenuSection(section) {
    menuSection = section;
    var library = section === "catalog" || section === "favorites";
    var channelList = section === "channels" || section === "cinema";
    document.querySelectorAll(".nav-link").forEach(function (button) {
      var active = button.dataset.section === section;
      button.classList.toggle("active", active);
      if (active) {
        button.setAttribute("aria-current", "page");
      } else {
        button.removeAttribute("aria-current");
      }
    });
    updateLiveDock();
    document.getElementById("channels-section").hidden = !channelList;
    document.getElementById("settings-section").hidden = section !== "settings";
    document.getElementById("catalog-section").hidden = !library;
    document.getElementById("catalog-hint").hidden = section === "favorites";
    document.getElementById("collection-random").hidden = section !== "favorites";
    document.getElementById("random-favorite-status").textContent = "";
    document.querySelector(".search").hidden = !library;
    if (channelList) {
      document.getElementById("channels-title").textContent = section === "cinema" ? "Кино ТВ" : "Каналы";
      renderChannelCards();
      if (section === "cinema" && !liveChannels.some(isCinemaChannel)) {
        setGuideStatus("Киноканалы пока недоступны.");
      } else {
        setGuideStatus(liveChannels.length + " " + channelsWord(liveChannels.length) + " · расписание по местному времени");
      }
    }
    if (library) {
      document.getElementById("section-title").textContent = section === "favorites" ? "Моя коллекция" : "Марафоны";
      renderCards();
    }
    if (section === "home") {
      renderHomeHistory();
    }
  }

  function openHomeSection(section) {
    selectMenuSection(section);
    document.querySelector(".nav-link[data-section='" + section + "']").focus();
  }

  document.getElementById("live-close-button").addEventListener("click", closeLive);
  document.getElementById("brand-home").addEventListener("click", function (event) {
    event.preventDefault();
    closeLive();
  });
  document.getElementById("home-watch-button").addEventListener("click", expandLive);
  document.getElementById("live-dock-expand").addEventListener("click", expandLive);
  document.getElementById("live-dock-close").addEventListener("click", function () {
    liveDockDismissed = true;
    stopLivePlayback();
    updateLiveDock();
    document.querySelector(".nav-link.active").focus();
  });
  document.getElementById("home-channel-list").addEventListener("click", function () { openHomeSection("channels"); });
  document.getElementById("home-marathons-button").addEventListener("click", function () { openHomeSection("catalog"); });
  document.getElementById("random-favorite-button").addEventListener("click", playRandomFavorite);
  autoplaySetting.addEventListener("change", function () {
    try {
      localStorage.setItem(fullscreenKey, String(autoplaySetting.checked));
    } catch (error) {
      // The preference still applies while the app is open.
    }
  });
  detailDialog.addEventListener("close", function () {
    renderHomeHistory();
    finishLibraryNavigation();
  });
  playerDialog.addEventListener("close", finishLibraryNavigation);
  document.getElementById("live-previous-button").addEventListener("click", function () {
    changeChannel(-1);
  });
  document.getElementById("live-next-button").addEventListener("click", function () {
    changeChannel(1);
  });
  document.getElementById("live-play-button").addEventListener("click", toggleLivePlayback);
  liveDialog.addEventListener("mousemove", function () {
    if (isLiveFullscreen()) {
      showLiveControls();
    }
  });
  liveFocusAnchor.addEventListener("click", showLiveControls);
  window.addEventListener("resize", function () { libraryFocusRows = null; });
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
    seekToLivePosition();
    document.getElementById("live-screen").classList.add("has-video");
    document.getElementById("live-play-button").textContent = "Ⅱ Пауза";
    setLiveStatus("");
    scheduleLiveControlsHide();
  });
  liveVideo.addEventListener("loadedmetadata", seekToLivePosition);
  liveVideo.addEventListener("loadeddata", seekToLivePosition);
  liveVideo.addEventListener("pause", function () {
    if (liveDialog.open && isPlaybackUrl(getLiveProgram(currentProgramIndex) && getLiveProgram(currentProgramIndex).playbackUrl)) {
      document.getElementById("live-play-button").textContent = "▶ Смотреть";
      showLiveControls();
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
  liveVideo.addEventListener("ended", finishLiveProgram);
  liveEmbed.addEventListener("load", function () {
    if (liveEmbedSession && livePlaybackRequested) {
      sendEmbedCommand("play");
    }
  });
  window.addEventListener("message", function (event) {
    var session = liveEmbedSession;
    if (!liveDialog.open || !session || event.source !== liveEmbed.contentWindow ||
        event.origin !== session.origin) {
      return;
    }
    var message = event.data;
    if (typeof message === "string") {
      try {
        message = JSON.parse(message);
      } catch (error) {
        return;
      }
    }
    if (!message) {
      return;
    }
    var key = message.key;
    var canSeek = session.origin === kodikOrigin || session.origin === aksorOrigin;
    if ((canSeek && key === "kodik_player_video_ended") ||
        (session.origin === datavexOrigin && message.event === "ended")) {
      session.playing = false;
      finishLiveProgram();
      return;
    }
    if (canSeek && key === "kodik_player_duration_update" && Number(message.value) > 0) {
      var firstDuration = !session.duration;
      session.duration = Number(message.value);
      if (firstDuration && session.seekPending && livePlaybackRequested) {
        seekLiveEmbed();
        if (!session.playing) {
          sendEmbedCommand("play");
        }
      }
    }
    var started = key === "kodik_player_video_started" || key === "player_video_started";
    if (canSeek && session.seekPending && livePlaybackRequested && (started || key === "kodik_player_time_update")) {
      session.seekPending = false;
      if (started || Math.abs(Number(message.value) - currentLiveOffset()) > 2) {
        seekLiveEmbed();
      }
    }
    if ((canSeek && started) ||
        (session.origin === datavexOrigin && (message.event === "startWatching" || message.event === "viewProgress"))) {
      if (!session.playing && isLiveFullscreen() && document.activeElement === liveEmbed) {
        document.getElementById("live-play-button").focus();
      }
      var justStarted = !session.playing;
      session.playing = true;
      document.getElementById("live-play-button").textContent = "Ⅱ Пауза";
      setLiveStatus("");
      if (justStarted) {
        scheduleLiveControlsHide();
      }
    } else if (canSeek && (key === "kodik_player_pause" || key === "player_pause")) {
      session.playing = false;
      document.getElementById("live-play-button").textContent = "▶ Смотреть";
      showLiveControls();
    }
  });
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && liveDialog.open && !syncLiveSchedule()) {
      if (liveSource && !liveVideo.paused) {
        liveSource.seekPending = true;
        seekToLivePosition();
      } else if (liveEmbedSession && liveEmbedSession.playing) {
        seekLiveEmbed();
      }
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
      focusBeforeDock = null;
      selectMenuSection(button.dataset.section);
      focusControl(button);
    });
  });

  document.addEventListener("keydown", function (event) {
    var key = event.key;
    var keyCode = event.keyCode || event.which;
    var activeDialog = getActiveDialog();
    if (!playerDialog.open && !detailDialog.open) {
      if (key === "ContextMenu" || key === "Menu") {
        event.preventDefault();
        closeLive();
        return;
      }
      if (key === "ChannelUp" || keyCode === 427) {
        event.preventDefault();
        changeChannel(1);
        return;
      }
      if (key === "ChannelDown" || keyCode === 428) {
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
      if (liveDialog.open && (menuSection === "home" || liveDialog.classList.contains("live-docked")) &&
          !playerDialog.open && !detailDialog.open) {
        var liveProgram = getLiveProgram(currentProgramIndex);
        if (liveProgram && isEmbedUrl(liveProgram.embedUrl) && mediaStop) {
          livePlaybackRequested = false;
          stopLiveEmbed();
          document.getElementById("live-play-button").textContent = "▶ Открыть плеер";
          setLiveStatus("Плеер остановлен.");
        } else if (mediaStop || mediaPause) {
          pauseLive();
        } else if (mediaPlay) {
          resumeLive();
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
    if (backPressed && key === "Backspace" && event.target.matches("input, textarea, select")) {
      return;
    }
    if (backPressed) {
      if (playerDialog.open) {
        event.preventDefault();
        closePlayer();
      } else if (detailDialog.open) {
        event.preventDefault();
        detailDialog.close();
      } else if (isLiveFullscreen() || menuSection !== "home") {
        event.preventDefault();
        closeLive();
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
    var directionPressed = /^(ArrowLeft|ArrowRight|ArrowUp|ArrowDown)$/.test(key);
    if (activeDialog === liveDialog && (directionPressed || key === "Enter" || keyCode === 13 || key === "Tab")) {
      var controlsWereHidden = liveDialog.classList.contains("live-controls-hidden");
      showLiveControls();
      if (controlsWereHidden && key !== "Tab") {
        event.preventDefault();
        return;
      }
    }
    if (!directionPressed) {
      return;
    }
    var current = document.activeElement;
    var horizontal = key === "ArrowLeft" || key === "ArrowRight";
    if (horizontal && (current === videoPlayer || (current === searchInput &&
        (key === "ArrowLeft" ? searchInput.selectionEnd > 0 : searchInput.selectionStart < searchInput.value.length)) ||
        (current.matches("input[type='url'], textarea") && current.value))) {
      return;
    }
    event.preventDefault();
    moveRemoteFocus(current, key, activeDialog);
  });

  try {
    autoplaySetting.checked = localStorage.getItem(fullscreenKey) !== "false";
  } catch (error) {
    // Keep the default when storage is disabled.
  }
  renderMenuClock();
  renderHomeHistory();
  renderCards();
  loadLocalFavorites();
  loadLineup().then(function (lineup) {
    guide = lineup;
    liveChannels = lineup && Array.isArray(lineup.channels) ? lineup.channels : [];
    if (!liveChannels.length) {
      throw new Error("Программа передач не содержит каналов.");
    }
    setGuideStatus(liveChannels.length + " " + channelsWord(liveChannels.length) + " · расписание по местному времени");
    renderChannelCards();
    renderHomeChannels();
    startInitialChannel();
  }).catch(function (error) {
    var localGuide = window.ANIME_TV_LINEUP;
    liveChannels = localGuide && Array.isArray(localGuide.channels) ? localGuide.channels : [];
    setGuideStatus(error.message + (liveChannels.length ? " Показана локальная демо-сетка." : ""));
    renderChannelCards();
    renderHomeChannels();
    if (!liveChannels.length) {
      document.getElementById("home-program-title").textContent = "Эфир недоступен";
      document.getElementById("home-program-meta").textContent = error.message;
    }
    startInitialChannel();
  });
  window.setInterval(renderChannelCards, 60000);
  window.setInterval(renderMenuClock, 1000);
}());
