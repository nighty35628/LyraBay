// Standalone integration runner. No Keychain reads/writes, listening history
// persistence or system playback controls. Reads three lines from a pipe.
import AppKit
import Foundation
import WebKit

@main
struct AppleSmoke {
    @MainActor static func main() async {
        _ = NSApplication.shared
        NSApp.setActivationPolicy(.prohibited)
        guard isatty(STDIN_FILENO) == 0, let address = readLine(), let user = readLine(), let password = readLine()
        else { exit(2) }
        do {
            let account = try Account(address: address, user: user, password: password)
            let service = Service(account)
            defer { service.cancel() }
            let player = Player(muted: true)
            player.reportPlays = false
            let bundle = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
                .appendingPathComponent("out/web", isDirectory: true)
            let bridge = Bridge(player: player, resources: bundle, ephemeral: service)
            let view = bridge.webView()
            let win = NSWindow(
                contentRect: NSRect(x: 0, y: 0, width: 1250, height: 825), styleMask: [.borderless],
                backing: .buffered, defer: false)
            win.contentView = view
            win.alphaValue = 0
            win.orderBack(nil)

            func check(_ script: String) async -> Bool {
                do { return try await view.evaluateJavaScript(script) as? Bool ?? false } catch { return false }
            }
            func wait(_ title: String, until test: () async -> Bool) async throws {
                for _ in 0..<150 {
                    if await test() {
                        print("PASS \(title)")
                        return
                    }
                    try await Task.sleep(for: .milliseconds(200))
                }
                print("FAIL \(title)")
                throw ServiceError.unexpectedReply
            }
            try await wait("WebKit shell and native bridge") {
                await check("!!window.webkit.messageHandlers.lyra && !!document.querySelector('.workspace')")
            }
            try await wait("Server albums and image decoding") {
                await check("document.querySelector('.jacket img')?.naturalWidth > 0")
            }
            try await wait("Library to player event") {
                await check("!!document.querySelector('.spot-copy .primary')")
            }
            _ = await check("document.querySelector('.spot-copy .primary').click();true")
            try await wait("AVFoundation playback") { player.played && player.elapsed > 0.4 }
            try await wait("Queue delivered to renderer") {
                await check("!!document.querySelector('.dock.has-song')")
            }
            _ = await check("document.querySelector('.dock-left .track').click();true")
            try await wait("Cover expands into listening view") {
                await check("document.querySelector('.stage .main-art img')?.naturalWidth > 0")
            }
            if CommandLine.arguments.contains("--styles") {
                try await wait("AVPlayer sample window") {
                    player.spectrum()?.pcm.count == 2048
                }
                _ = try await bridge.handle([
                    "action": "windows", "mini": true, "lyrics": true, "main": "Example", "sub": "LyraBay",
                ])
                try await wait("Floating panels") {
                    NSApp.windows.filter { $0.title.hasPrefix("LyraBay ") && $0.isVisible }.count == 2
                }
                _ = try await bridge.handle(["action": "windows", "mini": false, "lyrics": false])
                player.setSleep(-1)
                let initialID = player.queue.currentID
                player.next(automatic: true)
                guard player.queue.currentID == initialID, player.sleep == 0, !player.active else {
                    throw ServiceError.unexpectedReply
                }
                player.resume()
                try await wait("Resume after end-of-track timer") { player.played }
                player.setSleep(Date().timeIntervalSince1970 * 1000 + 400)
                try await wait("Native sleep timer") { player.sleep == 0 && player.phase == .paused }
                player.resume()
                try await wait("Playback after timer") { player.played }
            }
            bridge.send("queue")
            try await wait("Queue renders") { await check("!!document.querySelector('.queue-item')") }
            _ = await check("document.querySelector('.stage .play').click();true")
            try await wait("Pause from WebKit") { player.phase == .paused }
            bridge.send("escape")
            try await wait("Return to library") { await check("!document.querySelector('.stage')") }
            if CommandLine.arguments.contains("--formats") {
                let songs = try await service.search("", count: 500, songsOnly: true).song ?? []
                for ext in ["mp3", "m4a", "flac", "ogg"] {
                    guard
                        let song = songs.first(where: { $0.format.lowercased() == ext && ($0.duration ?? 0) > 45 })
                    else { continue }
                    let data = try JSONEncoder().encode([song])
                    let items = try JSONSerialization.jsonObject(with: data)
                    _ = try await bridge.handle(["action": "command", "kind": "play", "songs": items])
                    try await wait(ext + " audio") { player.elapsed > 0.45 && player.played }
                    _ = try await bridge.handle(["action": "command", "kind": "seek", "value": 16.0])
                    try await wait(ext + " seek") { player.elapsed > 16.3 && player.elapsed < 25 && player.played }
                    player.pause()
                }
            }
            win.orderOut(nil)
            player.reset()
            print("PASS muted native integration")
            exit(0)
        } catch {
            print("Integration failed (\(Bridge.message(error))).")
            exit(1)
        }
    }
}
