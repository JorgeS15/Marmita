# Marmita

**English** · [Português (Portugal)](README.pt-PT.md)

Marmita is a self-hosted meal planner for households. See how many portions are in the freezer, fridge and pantry, reserve them for the week, and record what everyone ate. Each person has their own account and shares the same inventory and calendar.

The interface is in **European Portuguese**. This guide includes Portuguese menu names so you can find the controls. Run the server with Docker and connect from a browser, an installed web app or the Android app.

[Install](#install-with-docker-compose) · [Android](#android-app) · [Offline mode](#offline-mode) · [Back up and restore](#back-up-and-restore) · [Update](#update) · [Development](#development)

## Release 1.19.3

[GitHub release](https://github.com/JorgeS15/Marmita/releases/tag/v1.19.3) · [Signed Android APK](https://github.com/JorgeS15/Marmita/releases/download/v1.19.3/marmita-1.19.3-release.apk) · [Docker image](https://github.com/JorgeS15/Marmita/pkgs/container/marmita) · [Changelog in Portuguese](CHANGELOG.md#1193---2026-12-31)

This patch fixes how Marmita moves reserved portions, distributes food between storage locations and selects meal reminders for each person. When several batches add portions to the same item, undo the most recent batch first to preserve the original dates.

<img width="1279" height="911" alt="Marmita meal planner in Portuguese" src="https://github.com/user-attachments/assets/5cc006cd-7a85-4edc-a3d3-d123dfb27af4" />

## How meal planning works

Suppose you have four portions of soup and schedule two for lunch. The inventory shows four in stock, two planned and two free. Marking lunch as eaten deducts two portions. Skipping it releases the reservation. If only one portion was actually deducted, undoing the meal restores just that one.

| Area | What you can do |
|---|---|
| Inventory · **Inventário** | Track names, categories, portions including half portions, storage locations, dates and notes. Search and filter, move portions, archive items and check expiry or freezer age. |
| Week · **Semana** | Schedule breakfast, snacks, lunch and dinner for one person or everyone. Add multiple entries, use free text or choose food from inventory. Duplicate or move entries. On desktop, drag to move and hold Ctrl while dragging to copy. On mobile, swipe between days. |
| Cooking · **Preparações** | Schedule cooking, reserve ingredients and link meals. Confirm a batch to deduct ingredients and distribute portions across locations. Duplicate a preparation to copy its basic details without ingredients or linked meals. |
| Ideas · **Ideias** | Keep shared notes and recipes. Copy or move an idea to the calendar. If the destination cannot hold the full text, copy a summary and keep the original. |
| Reminders | See what to thaw today and tomorrow, including ingredients. Review past meals under **Por confirmar**. Choose optional notifications per person and device. |
| Labels · **Etiquetas** | Print labels for containers, add an optional QR code, print a batch or write a custom label. Save as PNG, use a regular printer or connect a Marklife P15. |

See the [roadmap in Portuguese](ROADMAP.md) for proposed changes.

## Install with Docker Compose

The published image supports `linux/amd64` and `linux/arm64`. On a Linux host, create a directory and save the following as `compose.yaml`. Set `ORIGIN` to the address you use to open Marmita, or remove that line for a local trial.

```yaml
services:
  marmita:
    image: ghcr.io/jorges15/marmita:latest
    container_name: marmita
    restart: unless-stopped
    ports:
      - "4004:4004"
    environment:
      ORIGIN: https://marmita.example.com
      TZ: Europe/Lisbon
    volumes:
      - ./data:/data
```

Run these commands in the same directory. The container runs as the `node` user with UID 1000 and needs write access to the data directory.

```sh
mkdir -p data
sudo chown 1000:1000 data
docker compose up -d
docker compose ps marmita
```

Open [http://localhost:4004](http://localhost:4004) on the host or use the host's address on your network. Create the first account on the setup screen. Add other household members under **Definições → Pessoas da casa**. Everyone can view and edit the shared data.

- To pin this release, use `ghcr.io/jorges15/marmita:1.19.3`.
- To build locally, clone the repository and run `docker compose up -d --build` from its root. The included [docker-compose.yml](docker-compose.yml) uses `build: .` by default.
- If the service fails with `EACCES`, check ownership of the mounted directory. Inspect logs with `docker compose logs marmita`.
- The health endpoint `/health` should return HTTP 200, the header `X-Marmita-Health: 1` and the body `ok` without a redirect.

### Configuration

| Environment variable | Default | Purpose |
|---|---|---|
| `ORIGIN` | Unset | Public URL, including scheme and any nonstandard port. Also accepted as a form origin. |
| `ALLOWED_ORIGINS` | Unset | Additional allowed form origins, separated by commas. Requests from the same host are already supported. |
| `PORT` | `4004` | HTTP port inside the container. Adjust the port mapping if you change it. |
| `DATA_DIR` | `/data` in Docker | Directory containing `marmita.db` and backups. Keep this on a persistent volume. |
| `TZ` | `Europe/Lisbon` | Local day, meal deadlines and notification schedule. |
| `BACKUP_KEEP` | `14` | Number of daily backups to retain. Set to `0` to disable automatic backups. |
| `VAPID_SUBJECT` | HTTPS origin or `mailto:marmita@example.com` | Contact sent to push providers. |
| `HA_URL` | Unset | Home Assistant URL reachable from the container. |
| `HA_TOKEN` | Unset | Long-lived Home Assistant access token. Keep it on the server and out of version control. |
| `ANDROID_PACKAGE` | `io.github.jorges15.marmita` | Override for a custom Android application ID. |
| `ANDROID_CERT_SHA256` | Official certificate | Override with one or more comma-separated SHA-256 certificate fingerprints. An empty value disables the association. |

### HTTPS and reverse proxies

Use HTTPS for offline mode on phones, web app installation, web push, browser Bluetooth and full-screen Android use. For Caddy on the same Docker network as Marmita, use the service name.

```caddyfile
marmita.example.com {
    reverse_proxy marmita:4004
}
```

For nginx running on the Docker host, add this block to the HTTPS virtual host with your certificate configured.

```nginx
location / {
    proxy_pass http://127.0.0.1:4004;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}
```

For a single trusted proxy, `ADDRESS_HEADER=X-Forwarded-For` and `XFF_DEPTH=1` let the login rate limiter use the client IP. Match these values to your proxy chain.

### Household settings

Open **Definições → Refeições da casa**. Choose whether the week starts on Monday or Sunday, whether to display the morning snack and whether to confirm consumption manually. If you turn confirmations off, automatic consumption applies from that day onward.

Meal deadlines in the server's time zone are 11:00 for breakfast, 12:00 for the morning snack, 15:00 for lunch, 18:00 for the afternoon snack and 22:00 for dinner.

## Android app

1. Download the signed `marmita-…-release.apk` from the [latest stable release](https://github.com/JorgeS15/Marmita/releases/latest) and install it on Android.
2. Enter the URL of your own Marmita server. The app checks `/health` before saving it.
3. Sign in. If you need access without a connection, enable [offline mode](#offline-mode) on that device.

Marmita uses a Trusted Web Activity. It shares the session and offline data with the browser handling the app. For full-screen mode, serve `/.well-known/assetlinks.json` over HTTPS without requiring login. The official signing certificate is included by default. Over plain HTTP the browser bar remains visible.

To change servers, long-press the app icon and choose **Mudar servidor**, or go to **Definições → App Android → Mudar servidor**. Use **Diagnosticar ligação** to check connectivity, response time and the HTTPS association without saving the new address. The browser makes the final decision about full-screen mode.

### Today's meals widget

Add **Marmita · Refeições de hoje** to your home screen. In **Definições → Widget Android**, generate and copy a key. Open widget settings, verify the saved HTTPS server and paste the key.

The key only reads today's meals. Generating a replacement, revoking it or signing out of that session invalidates it. The widget requests a refresh every 30 minutes, subject to Android battery management. Tap ↻ to refresh manually. Offline, the widget shows the last dated result.

### Web app alternative

In Chrome on Android, open the server and select **Install app**. In Safari on iPhone or iPad, use **Share → Add to Home Screen**. The web app supports light and dark themes.

## Offline mode

Enable offline mode on each personal device while connected over HTTPS. In **Definições → Modo offline**, choose **Ativar neste dispositivo** or **Atualizar cópia** if already enabled. Open **Abrir modo offline** to check the date of the saved copy.

When disconnected, open Marmita or use **Modo offline** in the connection warning. Work in the offline editor. The usual online forms need the server.

| Available offline | Limits |
|---|---|
| Create or edit inventory items, portions and dates | Existing item notes stay on the server. Only unreserved items can be archived. |
| Plan meals for the saved week | To switch the linked item, remove the entry and plan it again. |
| Edit ingredients, create preparations and finish cooking | Choose one destination or no stock. Use the online app to split output across locations or undo completion. |
| Correct a finished preparation | Edit its name, date, person and notes. The ingredients already deducted stay unchanged. |
| Mark a meal eaten, skipped or planned again | For an archived item, reactivate it online and refresh the copy first. |

### Sync and conflicts

**Por enviar** shows pending operations. Marmita retries when connectivity returns, periodically while open and when reopened. Browsers supporting Background Sync may also send changes while the app is closed. Use **Sincronizar** for a manual attempt. The queue holds up to 500 operations within 480,000 bytes.

A conflict pauses the whole batch. Open **Resolver**, compare available versions and review the dependent changes before discarding anything. After discarding the last change, wait for the refreshed copy before relying on the quantities.

**Check for “Sem alterações pendentes” before signing out or clearing browser data.** The active copy and queue live in IndexedDB. If your session expires, sign in with the same account to recover pending changes. Signing out or disabling offline mode clears the active copy after confirmation if changes are pending. Remote session revocation cannot erase an offline device's copy.

## Stock and dates

- A planned meal reserves portions. Confirming it deducts at most the quantity in stock. Undoing that confirmation restores exactly what was deducted. To restore stock when deleting a consumed meal, undo the confirmation **before** removing the entry.
- Moving portions to the fridge takes the earliest meals first. Moving them to the freezer takes the latest first. Meals move as whole reservations. If one is too large, Marmita looks for another that fits. Adjust the reservation or the quantity if moving it would leave a shortfall. Portions reserved as ingredients must be released before moving them.
- Confirming a preparation adds each batch to the item with the same name at that location, or creates one. Earlier meals use the fridge first, followed by the freezer. Skipped meals take no portions. If ingredients run short, confirm before deducting a partial amount. Duplicating a preparation leaves out ingredients and linked meals.
- Combined stock keeps the earliest use-by date. A transfer label describes the box you moved, so its date can differ from the combined inventory record. Undo preparations that share an item **most recent first** to restore the previous dates.
- Two people can save edits to different fields. If both edit the same field, keep a copy of your text and reopen the preparation to compare. If your session expires while editing online, leave the panel open, sign in with the same account in another tab and retry.
- Search ignores accents and case. Archive an item to hide it, then use its detail page to restore it or delete it permanently. Calendar entries retain its name after deletion.

## Notifications

Open **Definições → Notificações** on each device. Each person chooses their own alerts and schedule. Use HTTPS and allow outbound access from the server to push services. Chrome on Android and supported desktop browsers work with or without installation. On iOS and iPadOS 16.4 or later, add Marmita to the home screen first.

The server checks once a minute in the configured time zone. It stores the VAPID keys in the database. Failed deliveries are retried only on affected devices, up to three attempts that day at least five minutes apart.

By default, meals await confirmation from 11:00 for breakfast, 12:00 for the morning snack, 15:00 for lunch, 18:00 for the afternoon snack and 22:00 for dinner. Turning off confirmations enables automatic consumption from that day onwards.

## Labels

Print a batch from inventory, print individual boxes after moving or preparing food, or create a free-text label. Labels can include the item name, frozen date, use-by date, portion count and a QR code linking to the item. Download a PNG, use a regular printer or connect to a Marklife P15 over Bluetooth in Chrome on Android or desktop over HTTPS.

### Home Assistant

1. Install [Marklife](https://github.com/eigger/hass-marklife) through HACS. Check that the printer appears under **Settings → Devices & services** using a Bluetooth adapter or ESPHome Bluetooth proxy.
2. Create a long-lived access token under **Profile → Security**. Set `HA_URL` and `HA_TOKEN` in your server environment and recreate the container. Make sure the container can reach Home Assistant.
3. Choose the printer in **Definições → Etiquetadora**. The browser renders the preview and sends it through the server to Home Assistant, so the device running Marmita does not need Bluetooth.

## Back up and restore

The server keeps synced data in `data/marmita.db`. Changes waiting on a device are absent from server backups. Sync all devices first.

- Automatic daily snapshots go to `data/backups/marmita-YYYY-MM-DD.db`. Keep manual backups outside this directory. Copy snapshots off the server regularly.
- **Definições → Dados → Descarregar base de dados** creates a consistent database snapshot. Keep it private.
- **Exportar JSON** gives you readable data including the location breakdown in `prep_outputs`. Use a database snapshot for a full restore.

To restore the default bind mount, run the following in a shell in the Compose directory. Replace the sample date and check the file ownership against your deployment. The commands keep the previous database and its SQLite sidecar files together in a separate directory.

```sh
set -eu
backup=data/backups/marmita-2026-10-11.db
test -s "$backup"
docker compose stop marmita
previous=$(mktemp -d ./data/before-restore.XXXXXX)
for f in data/marmita.db data/marmita.db-wal data/marmita.db-shm; do
  if [ -f "$f" ]; then mv "$f" "$previous/"; fi
done
cp "$backup" data/marmita.db
docker compose start marmita
```

## Update

**Server.** Sync devices and [back up](#back-up-and-restore) first. If you pin a version, change the image to `ghcr.io/jorges15/marmita:1.19.3`. For a published image, run these commands from the Compose directory.

```sh
docker compose pull marmita
docker compose up -d marmita
docker compose ps marmita
```

For a local build, update the source and run `docker compose up -d --build marmita` with your build configuration. Database migrations run at startup. Version 1.19.3 needs no new migration from 1.19.2. Check the version in the footer or in settings.

**Android.** Since 1.16.0, launching from the icon can check GitHub for updates without sending your server URL. After a successful check, the next automatic check is at least 24 hours later. If the check fails or exceeds 2.5 seconds, the app opens normally. Since 1.19.1 it can retry on launch after 15 minutes.

Long-press the icon and select **Atualizações** to check manually or disable daily checks. You can also use **Definições → App Android → Verificar atualizações da app**. Download the official APK and confirm installation in Android. Updating the APK and updating your server are separate operations.

## Development

Use Node.js 24 (minimum 22.13). Marmita uses SvelteKit 2, Svelte 5, `@sveltejs/adapter-node` and the built-in `node:sqlite` module.

```sh
npm ci
npm run dev                   # http://localhost:4004
npm run check
npm run build && npm test     # includes tests against the built server
node tests/browser/offline.cjs
npm start                     # serves the production build
```

The browser test uses Edge on Windows and Chrome elsewhere. Use an isolated data directory during development.

- `src/routes/` contains pages, form actions and endpoints. `src/hooks.server.js` handles request checks and sessions.
- `src/lib/server/` holds inventory, planning, preparations, notifications, backups and database logic. Add numbered SQL migrations in order and leave existing migrations intact.
- `src/lib/labels/` contains label rendering, QR codes and Bluetooth printing. `tests/` covers server behavior and browser workflows.
- `android/` contains the launcher, connection diagnostics, update checks and widget.

### Android builds and signing

Use Java 17, Gradle 8.11.1 and Android SDK 35. The minimum Android API level is 24. For your own distribution, keep a private backup of your signing key. Generate it once, outside the repository.

```sh
keytool -genkeypair -v -storetype JKS -keystore marmita.jks -alias marmita -keyalg RSA -keysize 4096 -validity 10000
```

Set the GitHub Actions secrets `ANDROID_KEYSTORE` (single-line Base64 of the keystore) and `ANDROID_KEYSTORE_PASSWORD`. Set `ANDROID_KEY_ALIAS` if the alias differs from `marmita` and `ANDROID_KEY_PASSWORD` if the key password differs. Never commit the keystore or its Base64 value. Set `ANDROID_CERT_SHA256` on your server to the public fingerprint for your own signing certificate. A debug build cannot replace the official signed app.

### Releases

Update `package.json`, the lockfile and the [changelog](CHANGELOG.md) using [Semantic Versioning](https://semver.org/). Android version 1.19.3 has version code 11903.

The [Docker workflow](.github/workflows/docker.yml) runs checks, builds the server and runs Vitest and the Chrome offline test before building the image. Pull requests validate the build. Pushes to `main` publish `latest`, the package version and a commit tag for Linux AMD64 and ARM64. A tag such as `v1.19.3` publishes `1.19.3` and `1.19`. The [Android workflow](.github/workflows/android.yml) builds the APK and attaches it to the GitHub release for the tag.

## License

[MIT](LICENSE)
