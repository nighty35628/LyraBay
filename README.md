<p align="center"><img src="docs/icon.png" width="100" alt="LyraBay icon"></p>
<h1 align="center">LyraBay</h1>
<p align="center">A native Mac player for your Navidrome library.</p>
<p align="center"><a href="https://github.com/nighty35628/LyraBay/releases/latest">Download for macOS</a>  ·  <a href="README.zh-CN.md">简体中文</a>  ·  <a href="LICENSE">MIT License</a></p>

![LyraBay in dark mode with an album spotlight, new records, a library mix and playback controls](docs/home.jpg)

Pick a record, start a mix from a single, or open the lyrics and jump to a line. LyraBay is a SwiftUI app for macOS 14 and later. It uses AVFoundation for audio, with no third-party runtime dependencies.

## Install

1. Download the universal ZIP from [Releases](https://github.com/nighty35628/LyraBay/releases/latest). The app includes Apple silicon and Intel executables.
2. Unzip it and move **LyraBay.app** to Applications. The build is ad-hoc signed and has no Apple notarization. Review [Apple’s guidance on opening downloaded apps](https://support.apple.com/en-us/102445) if macOS asks you to verify the developer. You can also build from source below.
3. Enter the base URL of your own Navidrome server, username and password. Include the full path if your server sits behind a reverse proxy. Use HTTPS whenever possible.

To check a downloaded archive, put its matching `.sha256` file in the same directory and run `shasum -a 256 -c LyraBay-1.0.0-macOS-universal.zip.sha256`.

## Listen

- **Search and browse.** Find tracks, albums and artists. Sort albums by recency, play frequency, name or artist. Star favorites, browse your playlists, create a playlist and add songs from their context menu.
- **Start a mix here.** Choose this action on a song. LyraBay plays it first, then orders a random sample from your library, spacing out artists and favoring songs outside your recent history. This runs on the Mac.
- **Shape the queue.** Insert songs next, append, move or remove them. Shuffle keeps the current track. Turn shuffle off to return to the original order. Queue entries retain their own identity even when songs repeat.
- **Pick up where you stopped.** The player restores the queue and position paused. Control playback with media keys, the menu bar or the AirPlay picker.
- **Follow lyrics.** Click the cover for Now Playing. Click a timed lyric to seek. The player also displays plain lyrics if supplied by the server.
- **Listen in original quality.** The player requests original MP3, AAC/M4A, FLAC and other supported files. For Ogg, Opus or playback failures it requests MP3 from Navidrome. This requires server-side transcoding. Settings also offers an MP3 preference for new tracks.

![Now Playing with synchronized lyrics](docs/player.jpg)

The screenshots use fictional artists, original artwork and sample lyrics. The app ships without an account, server or music.

## Keyboard shortcuts

| Action | Shortcut |
| --- | --- |
| Play or pause | Space or ⌘P |
| Skip back or forward five seconds | ← / → |
| Previous or next song | ⌘← / ⌘→ |
| Search or refresh | ⌘F / ⌘R |
| Show queue or lyrics | ⌘J / ⌘Y |
| Toggle Now Playing | ⌘L |
| Toggle favorite | ⌘D |
| Shuffle or cycle repeat | ⇧⌘S / ⇧⌘R |
| Back or forward | ⌘[ / ⌘] |
| Settings | ⌘, |

## Privacy and storage

- The connection, including the server address, lives in macOS Keychain. LyraBay uses a fresh random salt and the token calculation defined by the [Navidrome Subsonic API](https://www.navidrome.org/docs/developers/subsonic-api/). Requests contain the username and authentication token. Explicit `http://` URLs are supported, but the connection is unencrypted. Use a trusted HTTPS endpoint, and avoid sharing request URLs or logs.
- The queue, playback position and up to 100 recent tracks are stored in the user’s `~/Library/Application Support/LyraBay/` folder per server and username. The app keeps its artwork cache in memory. **Forget server** removes the active connection and its local playback state.
- Playback reporting is off by default. If enabled, LyraBay reports Now Playing and submits one play after half the track or four minutes of playback, whichever comes first. Stars and playlist actions update your server when you request them.
- No analytics or external recommendation service. Artwork and lyrics come from your configured server.

## Build and test

On macOS with a Swift 6 toolchain and a macOS SDK, use Xcode or the Command Line Tools.

```sh
git clone https://github.com/nighty35628/LyraBay.git
cd LyraBay
swift run LyraChecks
./scripts/build.sh
open dist/LyraBay.app
```

`./scripts/build.sh --universal` builds both architectures. `./scripts/release.sh` runs the offline suite, bundles the universal app, signs it locally and produces a ZIP and checksum in `dist/`. It does not publish anything.

`Sources/HarborKit` holds API, queue, mix and lyric logic. `Sources/LyraBay` contains the SwiftUI views, playback, system media commands and storage. The portable test runner uses in-memory fixtures and works with Command Line Tools alone. For an optional read-only server check, `swift run LyraChecks --live` reads three lines from standard input in order — base URL, username, password. Pipe from a trusted local source and keep credentials out of shell history. The installed executable also accepts `--check-connection` to test its saved login. Avoid pasting private server details when reporting issues.

## Design references

[Supersonic](https://github.com/supersonic-app/supersonic) informed the desktop transport and queue controls, [Feishin](https://github.com/jeffvli/feishin) the library and search experience, and [Amperfy](https://github.com/BLeeEZ/amperfy) the timed lyric interactions. The implementation and icon are original. See the [OpenSubsonic reference](https://opensubsonic.github.io/docs/) for the wire protocol.

[MIT License](LICENSE)
