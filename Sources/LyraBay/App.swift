import AppKit
import HarborKit
import SwiftUI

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
                    guard try Vault.load() == account else { throw ServiceError.keychain(-1) }
                    print("Saved verified connection to Keychain.")
                }
                print("Navidrome \(version) connected. Album query succeeded. Sample count \(albums.count).")
                exit(0)
            } catch {
                print(Language.english.error(error))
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
    @State private var library = Library()
    @AppStorage("menuPlayer") private var menuPlayer = true
    var body: some Scene {
        Window("LyraBay", id: "main") {
            RootView().environment(library)
        }
        .defaultSize(width: 1180, height: 790)
        .windowStyle(.hiddenTitleBar)
        .windowResizability(.contentMinSize)
        .commands { LyraCommands(library: library) }
        MenuBarExtra("LyraBay", systemImage: "waveform", isInserted: $menuPlayer) {
            MenuPlayer().environment(library).preferredColorScheme(library.appearance.scheme)
        }
        .menuBarExtraStyle(.window)
    }
}

struct LyraCommands: Commands {
    let library: Library
    var body: some Commands {
        let t = library.t
        let player = library.player
        CommandGroup(replacing: .appSettings) {
            Button(t("Settings…", "设置…")) { library.showSettings() }
                .keyboardShortcut(",", modifiers: .command)
                .disabled(library.service == nil || library.sheet != nil)
        }
        CommandGroup(after: .textEditing) {
            Button(t("Search", "搜索")) {
                library.fullPlayer = false
                library.searchFocus += 1
            }.keyboardShortcut("f", modifiers: .command).disabled(library.service == nil || library.sheet != nil)
        }
        CommandMenu(t("Playback", "播放")) {
            Button(player.active ? t("Pause", "暂停") : t("Play", "播放")) { player.toggle() }
                .keyboardShortcut("p", modifiers: .command).disabled(player.song == nil)
            Button(t("Previous", "上一首")) { player.previous() }
                .keyboardShortcut(.leftArrow, modifiers: .command).disabled(player.song == nil)
            Button(t("Next", "下一首")) { player.next() }
                .keyboardShortcut(.rightArrow, modifiers: .command).disabled(!player.queue.hasNext)
            Divider()
            Button(t("Shuffle", "随机播放")) { player.shuffle() }
                .keyboardShortcut("s", modifiers: [.command, .shift]).disabled(player.queue.items.count < 2)
            Button(t("Change repeat mode", "切换循环模式")) { player.cycleRepeat() }
                .keyboardShortcut("r", modifiers: [.command, .shift]).disabled(player.song == nil)
            Button(t("Toggle favorite", "切换收藏")) { if let song = player.song { library.star(song) } }
                .keyboardShortcut("d", modifiers: .command).disabled(player.song == nil)
            Divider()
            Button(t("Now Playing", "正在播放")) { library.fullPlayer.toggle() }
                .keyboardShortcut("l", modifiers: .command).disabled(player.song == nil)
            Button(t("Queue", "播放队列")) { library.show(.queue) }
                .keyboardShortcut("j", modifiers: .command).disabled(library.service == nil)
            Button(t("Lyrics", "歌词")) { library.show(.lyrics) }
                .keyboardShortcut("y", modifiers: .command).disabled(library.service == nil)
        }
        CommandMenu(t("Library", "音乐库")) {
            Button(t("Back", "后退")) { library.back() }.keyboardShortcut("[", modifiers: .command).disabled(
                !library.canGoBack)
            Button(t("Forward", "前进")) { library.forward() }.keyboardShortcut("]", modifiers: .command).disabled(
                library.forwardStack.isEmpty)
            Button(t("Refresh", "刷新")) { library.refresh() }
                .keyboardShortcut("r", modifiers: .command).disabled(library.service == nil)
            Divider()
            ForEach([Page.home, .albums, .songs, .artists, .playlists, .favorites, .recent], id: \.self) { page in
                Button(page.title(t)) { library.navigate(page) }.disabled(library.service == nil)
            }
        }
    }
}
