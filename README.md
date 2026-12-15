<p align="center"><img src="docs/icon.png" width="92" alt="LyraBay icon"></p>
<h1 align="center">LyraBay</h1>
<p align="center">A player for your Navidrome collection, from desktop to pocket.</p>
<p align="center"><a href="https://github.com/nighty35628/LyraBay/releases/latest">Downloads</a> · <a href="https://nighty35628.github.io/LyraBay/">Open web player</a> · <a href="https://github.com/nighty35628/LyraBay/raw/main/docs/lyrabay.mp4">14-second preview</a> · <a href="README.zh-CN.md">简体中文</a></p>

![A vinyl record beside synchronized bilingual lyrics](docs/vinyl.jpg)

Open the mini-player to let the record sleeve take center stage. LyraBay samples the artwork on your device and fades the room from one palette to the next. Swipe the cover left or right to change tracks, drag down to return to your library, or tap a timed lyric to jump to that line. English and Simplified Chinese are built in.

## Get the player

Choose the file for your platform under **Assets** on the [latest release](https://github.com/nighty35628/LyraBay/releases/latest). For Android, choose the file ending in `-Android.apk`.

| Platform | Download | How to start |
| --- | --- | --- |
| macOS 14+ | [Universal ZIP](https://github.com/nighty35628/LyraBay/releases/latest) | Move **LyraBay.app** to Applications. Supports Apple silicon and Intel. |
| Windows x64 | [Portable ZIP](https://github.com/nighty35628/LyraBay/releases/latest) | Extract the whole folder and open **LyraBay.exe**. |
| Linux x64 | [Portable tar.gz](https://github.com/nighty35628/LyraBay/releases/latest) | Extract and run `./LyraBay/lyrabay` on a desktop with Chromium sandbox support. |
| Android 8+ | [Signed APK](https://github.com/nighty35628/LyraBay/releases/latest) | Install the APK and keep Android System WebView current. |
| iPhone and iPad, iOS 17+ | [Xcode project with built UI](https://github.com/nighty35628/LyraBay/releases/latest) | [Select a signing team and run](ios/README.md). The [unsigned IPA](https://github.com/nighty35628/LyraBay/releases/latest) requires provisioning and an Apple signature before installation. |
| Browser | [Play now](https://nighty35628.github.io/LyraBay/) · [Self-host](https://github.com/nighty35628/LyraBay/releases/latest) | Use an HTTPS server that allows CORS from the player origin. In Safari, use **Share → Add to Home Screen**. |

The Mac build uses an ad-hoc signature and has no Apple notarization. The Windows build is unsigned. Check the matching SHA-256 file on [Releases](https://github.com/nighty35628/LyraBay/releases/latest) before opening a download. See [Apple’s guidance on downloaded apps](https://support.apple.com/en-us/102445). Version 2 uses its own Mac Keychain entry and listening history. Rename one copy if keeping both Mac versions.

Enter your Navidrome base URL, username and password. Include the path prefix if your server is behind a reverse proxy. Use the final URL directly. An HTTPS page cannot connect to an HTTP server. Native clients accept explicit HTTP URLs, which send data over an unencrypted connection.

<p align="center">
  <img src="docs/home-android.jpg" width="30%" alt="Library on a phone">
  <img src="docs/player-android.jpg" width="30%" alt="Full cover and playback controls">
  <img src="docs/switch-android.jpg" width="30%" alt="The palette changes with the next track">
</p>

## Player style

[Watch Vinyl, lyric controls and Pulse in the 19-second silent recording](https://github.com/nighty35628/LyraBay/raw/main/docs/player-style.mp4)

Open **Settings → Player style** or the **···** menu in Now Playing and try **Vinyl**. The record eases up to one turn every 28 seconds, coasts to a stop on pause and resumes from that angle. Upgrades start with **Classic**. Try **Immersive**, **Pulse**, **Quiet** or **Lyrics**, then fine-tune the preview. Save up to 24 custom styles on this device.

- **Cover and layout** — Choose square, rounded, round or vinyl artwork. Hide the cover to focus on lyrics. Set the spin speed, try a breathing effect, choose a track transition and adjust when controls appear.
- **Effects** — Place bars, waves, a spectrum or dots in the top right, along the bottom or around the record. Choose artwork colors, a blurred cover, a flowing gradient or a solid background. The preview uses sample data. During playback LyraBay analyzes the stream on your device without using the microphone. The display stays still when samples are unavailable.
- **Lyrics** — Tap **TR** for translations or **Aa** for romanization when available in your library. Show both languages, translate just the current line or show only the translation. Use the sliders button beside the lyrics to select versions or adjust timing in 0.1-second steps, saved per track. Word highlighting requires word timestamps. LyraBay never sends lyrics to a translation service.
- **Desktop and timers** — Enable the floating mini player and desktop lyrics in Settings. Drag the lyrics into place, then lock them to let clicks pass through. Unlock them in Settings. Set the sleep timer for a number of minutes or the end of the current song. Fading on play and pause is optional.

<p align="center">
  <img src="docs/style-studio.jpg" width="30%" alt="Live preview and six presets">
  <img src="docs/style-ring.jpg" width="30%" alt="Spectrum around a round album cover">
  <img src="docs/style-words.jpg" width="30%" alt="Bilingual lyrics and the translation toggle">
</p>

## Explore and listen

- Browse albums, artists, songs and playlists. Search the full library, star favorites, create playlists and add songs.
- Start a mix from a song. A local ranking step spaces out artists and favors tracks outside recent listening history.
- Play next, append, move or remove queue entries. Duplicate songs keep separate positions. Shuffle keeps the current track, and turning it off restores the original order.
- Show lyrics, the queue or just the record sleeve. Plain lyrics work when timed lines are unavailable. Turn off animations in Settings or use the system’s Reduce Motion preference.
- Resume the saved queue and position paused. Choose MP3 for limited bandwidth or unsupported codecs. MP3 fallback requires transcoding on Navidrome.
- Use the Mac menu bar and AirPlay controls, Apple system media controls or the Android Media3 playback notification. The web player follows the browser’s background playback rules.

![Album discovery with a sleeve and vinyl record, recently added albums and the playback bar](docs/home.jpg)

The previews use the real interface with a fictional library, original artwork and sample lyrics. See the [album view](docs/album.jpg) and [mobile lyrics](docs/lyrics-android.jpg). No server, account or music is included.

### Desktop controls

| Action | Shortcut |
| --- | --- |
| Play or pause · seek five seconds | Space · ← or → |
| Previous or next song | ⌘← or ⌘→ |
| Now Playing · lyrics · queue | ⌘L · ⌘Y · ⌘J |
| Search · favorite · settings | ⌘F · ⌘D · ⌘, |
| Shuffle · repeat | ⇧⌘S · ⇧⌘R |

Use Ctrl in place of ⌘ on Windows and Linux. Your browser may reserve some shortcuts.

## Privacy and storage

Connections go directly to the server you choose. [Navidrome’s Subsonic API](https://www.navidrome.org/docs/developers/subsonic-api/) authenticates requests with the username, a fresh salt and a password-derived token. Use HTTPS. Keep request URLs and server logs private.

- Apple clients store the connection in Keychain. Android encrypts it with an Android Keystore key. The Electron client uses [safeStorage](https://www.electronjs.org/docs/latest/api/safe-storage) and falls back to the active session when protected storage is unavailable.
- Web credentials live in memory until you reload or close the page. The service worker caches only the static app files. Listening history, preferences and the queue can persist on the device. Use **Forget server** to remove the current connection and playback state.
- Playback reporting is opt-in. Favorites and playlist edits update your server. LyraBay has no analytics or external recommendation service.

## Build from source

Use Node.js 22.15 or later. Dependency versions are locked. You can set `ELECTRON_SKIP_BINARY_DOWNLOAD=1` for builds that do not run Electron.

```sh
git clone https://github.com/nighty35628/LyraBay.git
cd LyraBay
npm ci
npm run typecheck
npm test
npm run build
```

| Target | Command |
| --- | --- |
| Web | `npm run dev` for a loopback preview, or `npm run pack:web` to distribute the static site. |
| macOS | With Swift 6 and the macOS SDK, use `swift run LyraChecks` and `./scripts/build.sh`. Use `./scripts/release.sh` for a locally signed universal archive. |
| iOS | With Xcode and an iOS SDK, open `ios/LyraBay.xcodeproj` or run `./scripts/build-ios.sh` after the web build. `npm run pack:ios-source` bundles the ready-to-open project. |
| Windows and Linux | `npm run desktop` for development. `npm run pack:desktop` packages both x64 builds on macOS or Linux with zip and tar installed. |
| Android | With JDK 17+ and Android SDK 35, run `cd android && ./gradlew :app:assembleDebug`. Release signing keys stay outside this repository. |

Install the Playwright browsers with `npx playwright install chromium webkit`, then run `npm run test:ui` and `npm run test:desktop`. The [build workflow](.github/workflows/build.yml) shows the simulator and emulator tests. These use a local fixture with synthetic test audio. Do not put a real server or credentials in tests or issue reports.

### Automated releases

Push a new `vMAJOR.MINOR.PATCH` tag to test and package every platform, sign Android, verify downloads, deploy Pages and publish a GitHub release. Append `-check` for a rehearsal. See the [release guide](docs/releasing.md).

### Project layout

`app/src` contains the React and TypeScript interface, queue and browser audio engine. `Sources/HarborKit` and `Sources/LyraBay` implement the Apple protocol client, AVPlayer and system integration. `ios` hosts the iPhone and iPad app. `android` contains the media service and player. `desktop` handles the sandboxed Windows and Linux clients.

### Credits

[Supersonic](https://github.com/supersonic-app/supersonic) informed the desktop queue controls, [Feishin](https://github.com/jeffvli/feishin) the library and search interactions, and [Amperfy](https://github.com/BLeeEZ/amperfy) the timed lyrics. See the [OpenSubsonic reference](https://opensubsonic.github.io/docs/) for protocol details. The interface uses Manrope and Lucide. Third-party notices ship in `licenses.txt`, with `media3-license.txt` included on Android.

[MIT License](LICENSE)
