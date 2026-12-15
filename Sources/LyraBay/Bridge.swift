import AVKit
import CryptoKit
import Foundation
import WebKit

#if os(macOS)
    import SwiftUI
#endif

#if SWIFT_PACKAGE
    import HarborKit
#endif

/// Only the bundled document may talk to the player. The renderer never receives
/// a saved password, an authenticated URL or an unrestricted networking primitive.
@MainActor
final class Bridge: NSObject, WKScriptMessageHandlerWithReply, WKNavigationDelegate {
    let player: Player
    private(set) var service: Service?
    private var version: String?
    private weak var view: WKWebView?
    #if os(macOS)
        private lazy var floating = FloatManager(player: player) { [weak self] key in self?.send(key) }
    #endif
    private var picker: AVRoutePickerView?
    private let root: URL
    private let document: URL
    private let allowed = Set([
        "ping", "getAlbumList2", "getArtists", "getArtist", "getAlbum", "getStarred2",
        "search3", "getRandomSongs", "getPlaylists", "getPlaylist", "getLyricsBySongId",
        "getLyrics", "createPlaylist", "updatePlaylist", "star", "unstar", "scrobble",
    ])
    private let fields = Set([
        "id", "albumId", "artistId", "name", "type", "offset", "size", "artist", "title", "songCount",
        "songOffset",
        "albumCount", "albumOffset", "artistCount", "artistOffset", "query", "songId", "playlistId",
        "songIdToAdd", "submission",
    ])

    init(player: Player = Player(), resources: URL? = nil, ephemeral: Service? = nil) {
        self.player = player
        let dir = resources ?? Bundle.main.resourceURL!.appendingPathComponent("web", isDirectory: true)
        root = dir
        document = dir.appendingPathComponent("index.html")
        super.init()
        if let ephemeral {
            service = ephemeral
            player.connect(ephemeral, persist: false)
        }
    }

    func webView() -> WKWebView {
        if let view { return view }
        let config = WKWebViewConfiguration()
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "lyra")
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = self
        view.allowsBackForwardNavigationGestures = false
        #if os(macOS)
            view.underPageBackgroundColor = .init(white: 0.07, alpha: 1)
        #else
            view.isOpaque = false
            view.backgroundColor = .clear
            view.scrollView.contentInsetAdjustmentBehavior = .never
            view.scrollView.bounces = false
        #endif
        self.view = view
        view.loadFileURL(document, allowingReadAccessTo: root)
        return view
    }

    func webView(
        _ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void
    ) {
        guard navigationAction.targetFrame?.isMainFrame == true,
            navigationAction.request.url?.standardizedFileURL == document.standardizedFileURL
        else {
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.loadFileURL(document, allowingReadAccessTo: root)
    }

    func send(_ action: String) {
        view?.callAsyncJavaScript(
            "window.lyraAction?.(action)", arguments: ["action": action],
            in: nil, in: .page, completionHandler: nil)
    }

    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage,
        replyHandler: @escaping @MainActor (Any?, String?) -> Void
    ) {
        guard message.frameInfo.isMainFrame, message.webView === view,
            message.frameInfo.request.url?.standardizedFileURL == document.standardizedFileURL,
            let args = message.body as? [String: Any]
        else {
            replyHandler(nil, "denied")
            return
        }
        Task {
            do { replyHandler(try await handle(args), nil) } catch { replyHandler(nil, Self.message(error)) }
        }
    }

    static func message(_ error: Error) -> String {
        switch error as? ServiceError {
        case .invalidLogin, .missingCredentials: return "login"
        case .noAccess: return "denied"
        case .keychain: return "keychain"
        case .unsupported: return "unsupported"
        case .invalidAddress: return "address"
        case .unexpectedReply: return "reply"
        case .http(404): return "missing"
        default: return "connection"
        }
    }

    private func encode<T: Encodable>(_ value: T) throws -> String {
        String(decoding: try JSONEncoder().encode(value), as: UTF8.self)
    }
    private func profile(_ account: Account) throws -> String {
        struct Profile: Encodable {
            let address, user, identity: String
            let version: String?
            let persistent = true
        }
        let address = account.server.absoluteString
        let hash = SHA256.hash(data: Data((address + "\n" + account.user).utf8))
            .map { String(format: "%02x", $0) }.joined()
        return try encode(Profile(address: address, user: account.user, identity: hash, version: version))
    }

    func handle(_ args: [String: Any]) async throws -> String {
        let action = args["action"] as? String
        switch action {
        case "session":
            if let service { return try profile(service.account) }
            guard let account = try Vault.load() else { return "null" }
            let client = Service(account)
            player.connect(client)
            service = client
            return try profile(account)
        case "login":
            guard let address = args["address"] as? String, let user = args["user"] as? String,
                let password = args["password"] as? String
            else { throw ServiceError.missingCredentials }
            let account = try Account(address: address, user: user, password: password)
            let client = Service(account)
            do {
                let info = try await client.ping()
                try Vault.save(account)
                service?.cancel()
                version = info
                player.connect(client)
                service = client
                return try profile(account)
            } catch {
                client.cancel()
                throw error
            }
        case "logout":
            try Vault.erase()
            #if os(macOS)
                floating.update([:])
            #endif
            player.reset(erase: true)
            service?.cancel()
            service = nil
            version = nil
            ArtworkStore.shared.clear()
            return "null"
        case "request":
            guard let service, let method = args["method"] as? String, allowed.contains(method) else {
                throw ServiceError.noAccess
            }
            let params = (args["params"] as? [String: Any] ?? [:]).compactMap { key, value -> (String, String)? in
                guard fields.contains(key) else { return nil }
                if let v = value as? String { return (key, v) }
                if let n = value as? NSNumber {
                    if CFGetTypeID(n) == CFBooleanGetTypeID() { return (key, n.boolValue ? "true" : "false") }
                    return (key, n.stringValue)
                }
                return nil
            }
            let data = try await service.data(method, params)
            guard self.service?.id == service.id else { throw ServiceError.noAccess }
            return String(decoding: data, as: UTF8.self)
        case "art":
            guard let service, let id = args["id"] as? String else { throw ServiceError.noAccess }
            let size = max(32, min(args["size"] as? Int ?? 384, 1200))
            let data = try await service.artwork(id, size: size)
            guard service.id == self.service?.id, data.count <= 12 * 1024 * 1024 else {
                throw ServiceError.unexpectedReply
            }
            return "\"" + data.base64EncodedString() + "\""
        case "command", "player":
            if action == "command" { try command(args) }
            return try state(since: args["revision"] as? Int)
        case "spectrum": return try encode(player.spectrum())
        case "airplay":
            showPicker(args)
            return "null"
        #if os(macOS)
            case "windows":
                floating.update(args)
                return "null"
            case "menu":
                if let value = args["on"] as? Bool { UserDefaults.standard.set(value, forKey: "menuPlayer") }
                return (UserDefaults.standard.object(forKey: "menuPlayer") as? Bool ?? true) ? "true" : "false"
        #endif
        default: throw ServiceError.unsupported
        }
    }

    private func command(_ args: [String: Any]) throws {
        let id = (args["id"] as? String).flatMap(UUID.init(uuidString:))
        let on = args["on"] as? Bool ?? false
        let value = args["value"] as? Double ?? 0
        switch args["kind"] as? String {
        case "play", "enqueue":
            guard let items = args["songs"] as? [[String: Any]] else { throw ServiceError.unexpectedReply }
            let songs = try JSONDecoder().decode([Song].self, from: JSONSerialization.data(withJSONObject: items))
            if args["kind"] as? String == "play" {
                player.play(songs, at: args["index"] as? Int ?? 0, shuffle: args["shuffle"] as? Bool ?? false)
            } else {
                player.enqueue(songs, next: args["next"] as? Bool ?? false)
            }
        case "toggle": player.toggle()
        case "pause": player.smoothPause()
        case "sleep": player.setSleep(value)
        case "fade": player.fade = on
        case "resume": player.resume()
        case "next": player.next()
        case "previous": player.previous()
        case "mute": player.mute()
        case "shuffle": player.shuffle()
        case "repeat": player.cycleRepeat()
        case "clearHistory": player.clearHistory()
        case "clear": player.clearUpcoming()
        case "volume": player.volume = min(1, max(0, value))
        case "seek": player.seek(to: value)
        case "reportPlays": player.reportPlays = on
        case "preferMP3": player.preferMP3 = on
        case "select": if let id { player.playItem(id) }
        case "remove": if let id { player.remove(id) }
        case "move":
            if let id, let by = args["by"] as? Int, by == 1 || by == -1 { player.move(id, by: by) }
        default: throw ServiceError.unsupported
        }
    }

    // The frequently requested playhead never retransmits an unchanged library.
    private func state(since revision: Int?) throws -> String {
        struct State: Encodable {
            let revision: Int
            let items: [PlayQueue.Entry]?
            let currentID: String
            let shuffled: Bool
            let repeatMode, phase: String
            let elapsed, duration, volume: Double
            let transcoding, reportPlays, preferMP3: Bool
            let sleep: Double
            let fade: Bool
            let recent: [Song]?
        }
        let p = player
        let changed = p.revision != revision
        return try encode(
            State(
                revision: p.revision, items: changed ? p.queue.items : nil,
                currentID: p.queue.currentID?.uuidString ?? "",
                shuffled: p.queue.shuffled, repeatMode: p.queue.repeatMode.rawValue, phase: p.phase.rawValue,
                elapsed: p.elapsed, duration: p.duration, volume: p.volume, transcoding: p.transcoding,
                reportPlays: p.reportPlays, preferMP3: p.preferMP3, sleep: p.sleep, fade: p.fade,
                recent: changed ? p.recent : nil))
    }

    private func showPicker(_ args: [String: Any]) {
        guard let view else { return }
        picker?.removeFromSuperview()
        var frame = CGRect(
            x: args["x"] as? Double ?? 0, y: args["y"] as? Double ?? 0,
            width: args["width"] as? Double ?? 36, height: args["height"] as? Double ?? 36)
        #if os(macOS)
            if !view.isFlipped { frame.origin.y = view.bounds.height - frame.maxY }
        #endif
        let route = AVRoutePickerView(frame: frame)
        #if os(macOS)
            route.player = player.outputPlayer
        #endif
        view.addSubview(route)
        picker = route
        #if os(macOS)
            route.layoutSubtreeIfNeeded()
            route.subviews.compactMap { $0 as? NSButton }.first?.performClick(nil)
        #else
            route.layoutIfNeeded()
            route.subviews.compactMap { $0 as? UIButton }.first?.sendActions(for: .touchUpInside)
        #endif
        Task { [weak route] in
            try? await Task.sleep(for: .seconds(1))
            route?.removeFromSuperview()
        }
    }
}

#if os(macOS)
    @MainActor @Observable
    final class FloatManager {
        let player: Player
        let send: (String) -> Void
        var lyric = ""
        var secondary = ""
        var chinese = false
        @ObservationIgnored private var panels: [String: NSPanel] = [:]
        init(player: Player, send: @escaping (String) -> Void) {
            self.player = player
            self.send = send
        }

        func update(_ args: [String: Any]) {
            chinese = args["chinese"] as? Bool ?? false
            lyric = args["main"] as? String ?? ""
            secondary = args["sub"] as? String ?? ""
            for kind in ["mini", "lyrics"] {
                let show = args[kind] as? Bool ?? false
                if show {
                    let panel = panels[kind] ?? make(kind)
                    panel.ignoresMouseEvents = kind == "lyrics" && args["locked"] as? Bool == true
                    if !panel.isVisible { panel.orderFrontRegardless() }
                } else {
                    panels[kind]?.orderOut(nil)
                }
            }
        }
        private func make(_ kind: String) -> NSPanel {
            let mini = kind == "mini"
            let screen = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1280, height: 720)
            let w = mini ? 348 : min(780, screen.width * 0.82)
            let rect = NSRect(
                x: mini ? screen.maxX - w - 20 : screen.midX - w / 2, y: screen.minY + (mini ? 125 : 22), width: w,
                height: mini ? 78 : 96)
            let panel = NSPanel(
                contentRect: rect, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
            panel.title = mini ? "LyraBay Mini" : "LyraBay Lyrics"
            panel.hidesOnDeactivate = false
            panel.isReleasedWhenClosed = false
            panel.isFloatingPanel = true
            panel.level = .floating
            panel.backgroundColor = .clear
            panel.isOpaque = false
            panel.hasShadow = mini
            panel.isMovableByWindowBackground = true
            panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
            panel.contentView = NSHostingView(rootView: FloatingContent(state: self, mini: mini))
            panel.setFrameAutosaveName("LyraBay." + kind)
            panels[kind] = panel
            return panel
        }
        func dismiss(_ kind: String) {
            panels[kind]?.orderOut(nil)
            send(kind + "Closed")
        }
        func lock() {
            panels["lyrics"]?.ignoresMouseEvents = true
            send("lyricsLocked")
        }
    }
    private struct FloatingContent: View {
        let state: FloatManager
        let mini: Bool
        @State private var over = false
        private var p: Player { state.player }
        private func label(_ en: String, _ zh: String) -> String { state.chinese ? zh : en }
        var body: some View {
            Group {
                if mini {
                    HStack(spacing: 12) {
                        Image(systemName: "waveform.circle.fill").font(.system(size: 28)).foregroundStyle(.orange)
                        VStack(alignment: .leading, spacing: 3) {
                            Text(p.song?.title ?? "LyraBay").fontWeight(.semibold)
                            Text(p.song?.byline ?? "Navidrome").font(.caption).foregroundStyle(.secondary)
                        }.lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
                        Button {
                            p.previous()
                        } label: {
                            Image(systemName: "backward.fill")
                        }.help(label("Previous", "上一首"))
                        Button {
                            p.toggle()
                        } label: {
                            Image(systemName: p.active ? "pause.circle.fill" : "play.circle.fill").font(.title)
                        }.help(label("Play / Pause", "播放或暂停"))
                        Button {
                            p.next()
                        } label: {
                            Image(systemName: "forward.fill")
                        }.help(label("Next", "下一首"))
                        Button {
                            state.dismiss("mini")
                        } label: {
                            Image(systemName: "xmark")
                        }.help(label("Close", "关闭"))
                    }.padding(16).frame(maxWidth: .infinity, maxHeight: .infinity).background(
                        .ultraThinMaterial, in: RoundedRectangle(cornerRadius: 17))
                } else {
                    VStack(spacing: 5) {
                        Text(state.lyric).font(.system(size: 28, weight: .bold)).foregroundStyle(.white)
                        if !state.secondary.isEmpty {
                            Text(state.secondary).font(.system(size: 17, weight: .medium)).foregroundStyle(
                                Color(red: 1, green: 0.85, blue: 0.66))
                        }
                    }
                    .minimumScaleFactor(0.53).lineLimit(1).shadow(color: .black, radius: 3, y: 1).shadow(
                        color: .black, radius: 2
                    )
                    .padding(.horizontal, 66).frame(maxWidth: .infinity, maxHeight: .infinity)
                    .background(.black.opacity(over ? 0.64 : 0.001), in: RoundedRectangle(cornerRadius: 16))
                    .overlay(alignment: .topTrailing) {
                        if over {
                            HStack(spacing: 10) {
                                Button {
                                    state.lock()
                                } label: {
                                    Image(systemName: "lock")
                                }.help(label("Lock · Unlock in Settings", "锁定，在设置里解锁"))
                                Button {
                                    state.dismiss("lyrics")
                                } label: {
                                    Image(systemName: "xmark")
                                }.help(label("Close", "关闭"))
                            }.padding(12)
                        }
                    }
                    .contentShape(Rectangle()).onHover { over = $0 }
                }
            }.buttonStyle(.plain).preferredColorScheme(.dark)
        }
    }
#endif
