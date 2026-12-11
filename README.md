# Anime TV

Лёгкое webOS TV-приложение с каналами, расписанием и просмотром через официальный iframe-плеер источника. Видео не скачивается и не хранится на GitHub.

## Удалённая программа передач

Приложение получает расписание с GitHub Pages и не зависит от включённого компьютера:

```text
https://kuralovsa.github.io/anime-tv/api/v1/guide.json
```

GitHub Actions публикует обновлённую сетку каждые 6 часов. Для YummyAnime используется официальный API для личного использования; берётся только документированное поле `iframe_url`, которое открывает плеер источника. Для активации:

1. Создайте приложение в [YummyAnime Developer Applications](https://yummyani.me/dev/applications).
2. В репозитории GitHub откройте **Settings → Secrets and variables → Actions** и добавьте secret `YUMMY_APPLICATION_TOKEN` со значением токена приложения.
3. Запустите workflow **Publish Anime TV guide** вручную или дождитесь следующего расписания.

Без этого токена workflow явно публикует только встроенную CC0-демо-сетку; реальный каталог источника не загружается. Токен не хранится в исходниках. Публичный feed содержит только метаданные и адреса официального iframe; он не проксирует и не раздаёт видеопоток.

## Локальная разработка

Зависимостей у приложения нет; нужен Node.js 18+. Проверки:

```powershell
node --check app.js
node --check scripts/build-guide.js
node scripts/check-guide.js
node scripts/check-marathon.js
node scripts/check-yummy-feed.js
ares-package --check .
```

`node api-server.js` запускает локальный демонстрационный endpoint `http://localhost:8080/api/v1/guide`. Адрес удалённого feed настраивается в `feed-config.js`.

## Сборка и установка на webOS TV

1. Установите webOS TV SDK / webOS Studio и добавьте телевизор как устройство по официальной инструкции LG.
2. Включите Developer Mode на телевизоре и завершите сопряжение в локальном инструменте webOS. Не помещайте pairing passphrase или ключи в GitHub, исходники или чат.
3. Соберите приложение через **webOS: Package Application** или `ares-package .`.
4. Установите пакет через **webOS: Install Application** или `ares-install --device <device-name> <package.ipk>`.
5. Запустите `com.animetv.demo` через **webOS: Launch Application** или `ares-launch --device <device-name> com.animetv.demo`.

На совместимых LG TV Quick Access обычно настраивается удержанием кнопки `0` и назначением приложения номеру. Физические Play/Stop-кнопки приложение переназначить не может; стандартные media-события работают, если конкретная модель передаёт их веб-приложению.

Встроенный iframe-плеер может требовать интернет и поддерживаемый webOS формат у источника. Его кнопки управления принадлежат плееру сайта; **STOP** в приложении закрывает iframe, а **PAUSE** передаётся фокусу плеера.
