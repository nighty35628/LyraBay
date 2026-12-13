import AppKit
import HarborKit
import SwiftUI

struct RootView: View {
    @Environment(Library.self) private var library
    @State private var monitor: Any?

    var body: some View {
        @Bindable var model = library
        Group {
            if library.initialLoading {
                Loading().frame(maxHeight: .infinity)
            } else if library.service == nil {
                SignIn()
            } else {
                VStack(spacing: 0) {
                    ZStack(alignment: .bottom) {
                        HStack(spacing: 0) {
                            Sidebar()
                            Hairline(vertical: true)
                            VStack(spacing: 0) {
                                Toolbar()
                                if library.route == .home {
                                    HomePage()
                                } else {
                                    Browse(page: library.route).id(library.route)
                                }
                            }
                            .frame(maxWidth: .infinity, maxHeight: .infinity)
                            if library.panel != nil {
                                Hairline(vertical: true)
                                PlayerPanel().frame(width: 288)
                            }
                        }
                        .opacity(library.fullPlayer && library.player.song != nil ? 0 : 1)
                        .allowsHitTesting(!library.fullPlayer)
                        if library.fullPlayer, library.player.song != nil { FullPlayer() }
                        if let toast = library.toast {
                            Text(toast).font(.system(size: 13, weight: .medium)).lineLimit(3)
                                .padding(.horizontal, 18).padding(.vertical, 10)
                                .background(Color.ink, in: Capsule()).foregroundStyle(Color.paper)
                                .shadow(color: .black.opacity(0.16), radius: 8, y: 3).padding(.bottom, 16)
                                .onTapGesture { library.toast = nil }
                        } else if library.player.phase == .failed {
                            HStack(spacing: 12) {
                                Text(library.t.error(ServiceError.playback))
                                Button(library.t("Retry", "重试")) { library.player.resume() }
                            }
                            .font(.callout).padding(11).background(
                                .regularMaterial, in: RoundedRectangle(cornerRadius: 10)
                            )
                            .padding(.bottom, 12)
                        }
                    }
                    Hairline()
                    TransportBar()
                }
            }
        }
        .background(Color.paper)
        .foregroundStyle(Color.ink)
        .tint(Color.sun)
        .sheet(item: $model.sheet) { sheet in
            Group {
                switch sheet {
                case .settings: Preferences()
                case .playlist(let song): NewPlaylist(song: song)
                }
            }.environment(library).tint(Color.sun)
        }
        .preferredColorScheme(library.appearance.scheme)
        .frame(minWidth: 950, minHeight: 622)
        .ignoresSafeArea(.container, edges: .top)
        .task { await library.startup() }
        .onAppear { installShortcuts() }
        .onDisappear {
            library.player.save(flush: true)
            if let monitor {
                NSEvent.removeMonitor(monitor)
                self.monitor = nil
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: NSApplication.willTerminateNotification)) { _ in
            library.player.save(flush: true)
        }
        .onChange(of: library.player.queue.currentID) { _, id in if id == nil { library.fullPlayer = false } }
    }

    private func installShortcuts() {
        guard monitor == nil else { return }
        monitor = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { event in
            guard library.service != nil, library.sheet == nil, event.window?.isKeyWindow == true,
                !(event.window?.firstResponder is NSTextView),
                event.modifierFlags.intersection([.command, .control, .option, .shift]).isEmpty
            else { return event }
            switch event.keyCode {
            case 49:
                if event.isARepeat { return nil }
                if library.player.song != nil {
                    library.player.toggle()
                } else if !library.mix.isEmpty {
                    library.player.play(library.mix)
                } else {
                    library.newMix(play: true)
                }
            case 53:
                if library.fullPlayer {
                    library.fullPlayer = false
                } else if library.panel != nil {
                    library.panel = nil
                } else {
                    return event
                }
            case 123: library.player.seek(to: library.player.elapsed - 5)
            case 124: library.player.seek(to: library.player.elapsed + 5)
            default: return event
            }
            return nil
        }
    }
}

private struct Sidebar: View {
    @Environment(Library.self) private var library
    var body: some View {
        let t = library.t
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 6) {
                AppMark(size: 41).padding(.leading, -3)
                Text("LyraBay").font(.system(size: 20, weight: .bold, design: .rounded)).foregroundStyle(Color.ink)
            }.padding(.top, 44).padding(.bottom, 20).padding(.horizontal, 17)
            ScrollView {
                VStack(alignment: .leading, spacing: 3) {
                    item(.home)
                    item(.favorites)
                    item(.recent)
                    heading(t("LIBRARY", "音乐库"))
                    item(.albums)
                    item(.songs)
                    item(.artists)
                    HStack {
                        heading(t("PLAYLISTS", "歌单"))
                        Spacer()
                        IconButton("plus", t("New playlist", "新建歌单"), size: 13, edge: 23, tint: .muted) {
                            library.sheet = .playlist(nil)
                        }.padding(.top, 15).padding(.trailing, 7)
                    }
                    item(.playlists, name: t("All playlists", "全部歌单"))
                    ForEach(library.playlists) { list in
                        item(.playlist(list.id), name: list.name, art: list.coverArt)
                    }
                }.padding(.horizontal, 12).padding(.bottom, 15)
            }
            .scrollIndicators(.hidden)
            Spacer(minLength: 0)
            Button(action: library.showSettings) {
                HStack(spacing: 10) {
                    ZStack(alignment: .bottomTrailing) {
                        RoundedRectangle(cornerRadius: 9, style: .continuous).fill(Color.primary.opacity(0.065))
                            .frame(width: 33, height: 33)
                            .overlay {
                                Image(systemName: "server.rack").font(.system(size: 16, weight: .medium))
                                    .foregroundStyle(Color.ink)
                            }
                        Circle().fill(
                            library.online
                                ? Color(hex: 0x2FB478) : (library.refreshing ? Color.orange : Color.gray)
                        )
                        .frame(width: 10, height: 10).overlay(Circle().strokeBorder(Color.rail, lineWidth: 1.5))
                    }
                    VStack(alignment: .leading, spacing: 3) {
                        Text("Navidrome").font(.system(size: 13, weight: .semibold))
                        Text(
                            library.online
                                ? t("Connected", "已连接")
                                : (library.refreshing ? t("Connecting", "连接中") : t("Offline", "离线"))
                        )
                        .font(.system(size: 11)).foregroundStyle(Color.muted)
                    }.lineLimit(1)
                    Spacer(minLength: 0)
                    Image(systemName: "gearshape").font(.system(size: 15, weight: .medium)).foregroundStyle(
                        Color.muted)
                }.padding(9)
            }
            .buttonStyle(PlainHover()).padding(.horizontal, 10).padding(.bottom, 10).help(t("Settings", "设置"))
        }
        .frame(width: 196).frame(maxHeight: .infinity, alignment: .top)
        .background(Color.rail)
    }

    private func heading(_ text: String) -> some View {
        Text(text).font(.system(size: 11, weight: .semibold)).tracking(0.8).foregroundStyle(Color.muted)
            .padding(.leading, 13).padding(.top, 21).padding(.bottom, 6)
    }

    private func item(_ page: Page, name: String? = nil, art: String? = nil) -> some View {
        let selected = library.route == page
        return Button {
            library.navigate(page)
        } label: {
            HStack(spacing: 12) {
                if let art {
                    Cover(id: art, size: 112, radius: 3).frame(width: 19, height: 19)
                } else {
                    Image(systemName: page.symbol).symbolVariant(selected ? .fill : .none)
                        .font(.system(size: 15, weight: .medium)).frame(width: 19)
                }
                Text(name ?? page.title(library.t)).font(
                    .system(size: 13.5, weight: selected ? .semibold : .medium)
                )
                .lineLimit(1)
                Spacer(minLength: 0)
            }.padding(.horizontal, 12).frame(height: 35)
        }
        .buttonStyle(PlainHover(active: selected, radius: 8))
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

private struct Toolbar: View {
    @Environment(Library.self) private var library
    @FocusState private var focused: Bool

    var body: some View {
        @Bindable var model = library
        let t = library.t
        HStack(spacing: 4) {
            IconButton("chevron.left", t("Back", "后退"), size: 14, edge: 28, weight: .semibold) { library.back() }
                .disabled(!library.canGoBack)
            IconButton("chevron.right", t("Forward", "前进"), size: 14, edge: 28, weight: .semibold) {
                library.forward()
            }
            .disabled(library.forwardStack.isEmpty)
            if library.route == .home {
                Text(library.route.title(t)).font(.system(size: 15, weight: .semibold))
                    .lineLimit(1).padding(.leading, 9)
            }
            Spacer(minLength: 6)
            HStack(spacing: 8) {
                Image(systemName: "magnifyingglass").font(.system(size: 13, weight: .medium)).foregroundStyle(
                    Color.muted)
                TextField(t("Search music", "搜索歌曲、专辑或艺人"), text: $model.searchText)
                    .font(.system(size: 13)).textFieldStyle(.plain).focused($focused)
                    .onSubmit {
                        library.search(library.searchText)
                        focused = false
                    }
                    .onExitCommand {
                        library.searchText = ""
                        focused = false
                    }
                if !library.searchText.isEmpty {
                    Button {
                        library.searchText = ""
                        focused = false
                    } label: {
                        Image(systemName: "xmark.circle.fill").foregroundStyle(Color.muted)
                    }.buttonStyle(.plain)
                } else if !focused {
                    Text("⌘ F").font(.system(size: 10, weight: .medium)).foregroundStyle(Color.muted)
                        .padding(.horizontal, 5).padding(.vertical, 2).background(
                            Color.paper, in: RoundedRectangle(cornerRadius: 4))
                }
            }
            .padding(.horizontal, 10).frame(
                minWidth: 150, idealWidth: 256, maxWidth: 269, minHeight: 32, maxHeight: 32
            )
            .background(Color.soft.opacity(0.8), in: RoundedRectangle(cornerRadius: 9, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: 9, style: .continuous).strokeBorder(
                    focused ? Color.sun.opacity(0.75) : .clear)
            }
            .padding(.trailing, 9)
            if library.refreshing {
                ProgressView().controlSize(.small).frame(width: 28, height: 28)
            } else {
                IconButton("arrow.clockwise", t("Refresh", "刷新"), size: 15, edge: 28, tint: .muted) {
                    library.refresh()
                }
            }
        }
        .padding(.leading, 20).padding(.trailing, 25).frame(height: 64)
        .onChange(of: library.searchFocus) { _, _ in focused = true }
        .task(id: library.searchText) {
            let query = library.searchText
            if !query.isEmpty {
                do { try await Task.sleep(for: .milliseconds(280)) } catch { return }
            }
            if !Task.isCancelled && query == library.searchText { library.search(query) }
        }
    }
}
