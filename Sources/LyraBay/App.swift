import AppKit
import HarborKit
import SwiftUI
import WebKit

@main
struct EntryPoint {
    @MainActor static func main() async {
        let args = CommandLine.arguments
        let configure = args.contains("--configure-stdin")
        if configure || args.contains("--check-connection") {
            do {
                let account: Account
                if configure {
                    guard isatty(STDIN_FILENO) == 0 else {
                        print("Use the app’s login window or pipe three lines on standard input.")
                        exit(2)
                    }
                    guard let address = readLine(), let user = readLine(), let secret = readLine() else {
                        throw ServiceError.missingCredentials
                    }
                    account = try Account(address: address, user: user, password: secret)
                } else {
                    guard let saved = try Vault.load() else { throw ServiceError.missingCredentials }
                    account = saved
                }
                let client = Service(account)
                defer { client.cancel() }
                let version = try await client.ping()
                let albums = try await client.albums(.newest, size: 1)
                if configure {
                    try Vault.save(account)
                    if args.contains("--import-queue") { try SessionFile(account).importPreviousIfNeeded() }
                    guard try Vault.load() == account else { throw ServiceError.keychain(-1) }
                    print("Saved verified connection to Keychain.")
                }
                print("Navidrome \(version) connected. Album query succeeded. Sample count \(albums.count).")
                exit(0)
            } catch {
                print("Connection check failed (\(Bridge.message(error))).")
                exit(1)
            }
        }
        LyraBayApp.main()
    }
}

@MainActor final class AppDelegate: NSObject, NSApplicationDelegate {
    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.regular)
        NSApp.activate(ignoringOtherApps: true)
        for window in NSApp.windows where window.title == "LyraBay" {
            window.titleVisibility = .hidden
            window.isMovableByWindowBackground = true
        }
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !flag, let window = sender.windows.first(where: { $0.title == "LyraBay" }) {
            window.makeKeyAndOrderFront(nil)
        }
        return true
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false }
}

struct LyraBayApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var delegate
    @State private var bridge = Bridge()
    @AppStorage("menuPlayer") private var menuPlayer = true
    var body: some Scene {
        Window("LyraBay", id: "main") {
            MacSurface(bridge: bridge)
                .ignoresSafeArea()
                .frame(minWidth: 780, minHeight: 575)
                .background(Color(red: 0.064, green: 0.064, blue: 0.078))
                .onReceive(NotificationCenter.default.publisher(for: NSApplication.willTerminateNotification)) {
                    _ in
                    bridge.player.save(flush: true)
                }
        }
        .defaultSize(width: 1240, height: 832)
        .windowStyle(.hiddenTitleBar)
        .windowResizability(.contentMinSize)
        .commands { LyraCommands(bridge: bridge) }
        MenuBarExtra("LyraBay", systemImage: "waveform", isInserted: $menuPlayer) {
            MenuControls(bridge: bridge)
        }
        .menuBarExtraStyle(.window)
    }
}

struct MacSurface: NSViewRepresentable {
    let bridge: Bridge
    func makeNSView(context: Context) -> WKWebView { bridge.webView() }
    func updateNSView(_ view: WKWebView, context: Context) {}
}

struct MenuControls: View {
    @Environment(\.openWindow) private var openWindow
    let bridge: Bridge
    private var p: Player { bridge.player }
    var body: some View {
        VStack(spacing: 16) {
            HStack(spacing: 12) {
                Image(nsImage: NSApp.applicationIconImage).resizable().frame(width: 48, height: 48)
                VStack(alignment: .leading, spacing: 3) {
                    Text(p.song?.title ?? "LyraBay").font(.headline).lineLimit(1)
                    Text(p.song?.byline ?? "Navidrome").foregroundStyle(.secondary).lineLimit(1)
                }
                Spacer()
                Button {
                    openWindow(id: "main")
                    NSApp.activate(ignoringOtherApps: true)
                } label: {
                    Image(systemName: "arrow.up.forward.app")
                }
            }
            if p.song != nil {
                HStack(spacing: 36) {
                    Button {
                        p.previous()
                    } label: {
                        Image(systemName: "backward.fill")
                    }
                    Button {
                        p.toggle()
                    } label: {
                        Image(systemName: p.active ? "pause.circle.fill" : "play.circle.fill").font(
                            .system(size: 32))
                    }
                    Button {
                        p.next()
                    } label: {
                        Image(systemName: "forward.fill")
                    }.disabled(!p.queue.hasNext)
                }.font(.title3)
                HStack {
                    Image(systemName: "speaker.fill")
                    Slider(value: Binding(get: { p.volume }, set: { p.volume = $0 }), in: 0...1)
                    Image(systemName: "speaker.wave.3.fill")
                }.foregroundStyle(.secondary)
            }
        }.buttonStyle(.plain).frame(width: 260).padding(19)
    }
}

struct LyraCommands: Commands {
    let bridge: Bridge
    private var p: Player { bridge.player }
    func t(_ en: String, _ zh: String) -> String {
        let tag = Locale.preferredLanguages.first ?? "en"
        return tag.hasPrefix("zh") || tag.hasSuffix("-CN") ? zh : en
    }
    var body: some Commands {
        CommandGroup(replacing: .appSettings) {
            Button(t("Settings…", "设置…")) { bridge.send("settings") }.keyboardShortcut(",")
        }
        CommandGroup(after: .textEditing) {
            Button(t("Search", "搜索")) { bridge.send("search") }.keyboardShortcut("f")
        }
        CommandMenu(t("Playback", "播放")) {
            Button(p.active ? t("Pause", "暂停") : t("Play", "播放")) { bridge.send("toggle") }.keyboardShortcut("p")
            Button(t("Previous", "上一首")) { p.previous() }.keyboardShortcut(.leftArrow)
            Button(t("Next", "下一首")) { p.next() }.keyboardShortcut(.rightArrow).disabled(!p.queue.hasNext)
            Divider()
            Button(t("Shuffle", "随机播放")) { p.shuffle() }.keyboardShortcut("s", modifiers: [.command, .shift])
            Button(t("Change repeat mode", "切换循环模式")) { p.cycleRepeat() }.keyboardShortcut(
                "r", modifiers: [.command, .shift])
            Button(t("Toggle favorite", "切换收藏")) { bridge.send("star") }.keyboardShortcut("d")
            Divider()
            Button(t("Now Playing", "正在播放")) { bridge.send("focus") }.keyboardShortcut("l")
            Button(t("Queue", "播放队列")) { bridge.send("queue") }.keyboardShortcut("j")
            Button(t("Lyrics", "歌词")) { bridge.send("lyrics") }.keyboardShortcut("y")
        }
        CommandMenu(t("Library", "音乐库")) {
            Button(t("Back", "后退")) { bridge.send("back") }.keyboardShortcut("[")
            Button(t("Forward", "前进")) { bridge.send("forward") }.keyboardShortcut("]")
            Button(t("Refresh", "刷新")) { bridge.send("refresh") }.keyboardShortcut("r")
        }
    }
}
