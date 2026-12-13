import HarborKit
import SwiftUI

enum Page: Hashable {
    case home, albums, songs, artists, playlists, favorites, recent
    case artist(String)
    case album(String)
    case playlist(String)
    case search(String)

    func title(_ t: Language) -> String {
        switch self {
        case .home: t("Listen Now", "现在就听")
        case .albums: t("Albums", "专辑")
        case .songs: t("Songs", "歌曲")
        case .artists: t("Artists", "艺人")
        case .playlists: t("Playlists", "歌单")
        case .favorites: t("Favorites", "我的收藏")
        case .recent: t("History", "播放历史")
        case .artist: t("Artist", "艺人")
        case .album: t("Album", "专辑")
        case .playlist: t("Playlist", "歌单")
        case .search: t("Search", "搜索")
        }
    }

    var isSearch: Bool {
        if case .search = self { return true }
        return false
    }

    var isDetail: Bool {
        switch self {
        case .album, .artist, .playlist: true
        default: false
        }
    }

    var symbol: String {
        switch self {
        case .home: "house"
        case .albums, .album: "square.stack"
        case .artists, .artist: "music.mic"
        case .songs: "music.note"
        case .playlists, .playlist: "music.note.list"
        case .favorites: "heart"
        case .recent: "clock.arrow.circlepath"
        case .search: "magnifyingglass"
        }
    }
}

enum Panel { case queue, lyrics }
enum Sheet: Identifiable {
    case settings
    case playlist(Song?)
    var id: String {
        switch self {
        case .settings: "settings"
        case .playlist: "playlist"
        }
    }
}

@MainActor @Observable
final class Library {
    var t = Language(rawValue: UserDefaults.standard.string(forKey: "language") ?? "") ?? .system {
        didSet { UserDefaults.standard.set(t.rawValue, forKey: "language") }
    }
    var appearance = Appearance(rawValue: UserDefaults.standard.string(forKey: "theme") ?? "") ?? .system {
        didSet { UserDefaults.standard.set(appearance.rawValue, forKey: "theme") }
    }

    let player = Player()
    private(set) var service: Service?
    private(set) var version = ""
    var initialLoading = true
    var formError: String?
    var connecting = false
    var refreshing = false
    var online = false
    var homeError: String?
    var newest: [Album] = []
    var spotlight: [Album] = []
    var mix: [Song] = []
    var mixLoading = false
    var playlists: [Playlist] = []
    var favorites = CollectionResult()
    var starsLoaded = false
    var busyStars = Set<String>()
    var toast: String?
    var panel: Panel?
    var fullPlayer = false
    var sheet: Sheet?
    var refreshID = UUID()
    var albumOrder = AlbumOrder.newest
    var route = Page.home
    var backStack: [Page] = []
    var forwardStack: [Page] = []
    var searchText = ""
    var searchFocus = 0
    var albumLoading: String?
    var queueOpen: Bool { panel == .queue }
    var canGoBack: Bool { !backStack.isEmpty || fullPlayer }
    @ObservationIgnored private var noticeTask: Task<Void, Never>?
    @ObservationIgnored private var refreshTask: Task<Void, Never>?
    @ObservationIgnored private var albumTask: Task<Void, Never>?
    @ObservationIgnored private var loadedVault = false

    func startup() async {
        guard !loadedVault else { return }
        loadedVault = true
        defer { initialLoading = false }
        do {
            guard let account = try await Task.detached(operation: { try Vault.load() }).value else { return }
            activate(Service(account))
        } catch { formError = t.error(error) }
    }

    func signIn(address: String, user: String, password: String) async {
        guard !connecting else { return }
        connecting = true
        formError = nil
        defer { connecting = false }
        do {
            var secret = password
            if password.isEmpty, let old = service?.account,
                old.server == (try Account.normalize(address)), user == old.user
            {
                secret = old.password
            }
            let account = try Account(address: address, user: user, password: secret)
            let client = Service(account)
            do {
                let version = try await client.ping()
                try await Task.detached { try Vault.save(account) }.value
                if service?.account == account {
                    client.cancel()
                    refresh()
                } else {
                    activate(client, version: version)
                }
                sheet = nil
            } catch {
                client.cancel()
                throw error
            }
        } catch { formError = t.error(error) }
    }

    private func activate(_ client: Service, version: String = "") {
        clearLibrary()
        service = client
        self.version = version
        online = !version.isEmpty
        player.connect(client)
        refresh()
    }

    func signOut() async {
        do {
            try await Task.detached { try Vault.erase() }.value
            player.reset(erase: true)
            clearLibrary()
            sheet = nil
        } catch { formError = t.error(error) }
    }

    private func clearLibrary() {
        service?.cancel()
        service = nil
        noticeTask?.cancel()
        toast = nil
        refreshTask?.cancel()
        albumTask?.cancel()
        ArtworkStore.shared.clear()
        newest = []
        spotlight = []
        mix = []
        playlists = []
        favorites = CollectionResult()
        busyStars = []
        starsLoaded = false
        route = .home
        searchText = ""
        backStack = []
        forwardStack = []
        panel = nil
        fullPlayer = false
        homeError = nil
        formError = nil
        online = false
        version = ""
        mixLoading = false
        albumLoading = nil
    }

    func refresh() {
        guard let client = service else { return }
        refreshTask?.cancel()
        refreshing = true
        homeError = nil
        refreshID = UUID()
        refreshTask = Task {
            defer { if !Task.isCancelled { refreshing = false } }
            do {
                let server = try await client.ping()
                try Task.checkCancellation()
                online = true
                version = server
                async let additions = client.albums(.newest, size: 18)
                async let spotlightAlbums = client.albums(.random, size: 24)
                async let shuffle = client.mix()
                async let lists = client.playlists()
                async let starred = client.favorites()
                let current = try await additions
                try Task.checkCancellation()
                newest = current
                let picks = (try? await spotlightAlbums) ?? []
                if !Task.isCancelled {
                    let shown = Set(current.prefix(6).map(\.id))
                    let alternatives = picks.filter { !shown.contains($0.id) }
                    let options = alternatives.isEmpty ? picks : alternatives
                    let longer = options.filter { ($0.songCount ?? 0) > 1 }
                    let focus = longer.first.map { [$0] } ?? []
                    spotlight = options.isEmpty ? current : focus + options.filter { $0.id != focus.first?.id }
                }
                if let songs = try? await shuffle, !Task.isCancelled {
                    mix = LibraryMix.sequence(songs, recent: player.recent)
                }
                if let fresh = try? await lists, !Task.isCancelled { playlists = fresh }
                if let all = try? await starred, !Task.isCancelled {
                    favorites = all
                    starsLoaded = true
                }
            } catch {
                if !Task.isCancelled {
                    online = false
                    homeError = t.error(error)
                    if route != .home { notify(t.error(error)) }
                }
            }
        }
    }

    func navigate(_ page: Page) {
        fullPlayer = false
        guard route != page else { return }
        // Keep one history entry while the query is being edited.
        if !route.isSearch || !page.isSearch {
            backStack.append(route)
            if backStack.count > 60 { backStack.removeFirst() }
        }
        forwardStack = []
        updateRoute(page)
    }

    private func updateRoute(_ page: Page) {
        route = page
        if case .search(let query) = page { searchText = query } else { searchText = "" }
    }

    func back() {
        if fullPlayer {
            fullPlayer = false
            return
        }
        guard let page = backStack.popLast() else { return }
        forwardStack.append(route)
        updateRoute(page)
    }

    func forward() {
        guard let page = forwardStack.popLast() else { return }
        backStack.append(route)
        updateRoute(page)
    }

    func search(_ query: String) {
        let text = query.trimmingCharacters(in: .whitespacesAndNewlines)
        if !text.isEmpty { navigate(.search(text)) } else if case .search = route { back() }
    }

    func showSettings() {
        formError = nil
        sheet = .settings
    }
    func show(_ item: Panel) {
        if fullPlayer {
            fullPlayer = false
            panel = item
        } else {
            panel = panel == item ? nil : item
        }
    }

    func notify(_ message: String) {
        noticeTask?.cancel()
        toast = message
        noticeTask = Task {
            try? await Task.sleep(for: .seconds(3))
            if !Task.isCancelled { toast = nil }
        }
    }

    func newMix(play: Bool = false) {
        guard let client = service, !mixLoading else { return }
        mixLoading = true
        Task {
            defer { if service?.id == client.id { mixLoading = false } }
            do {
                let result = try await client.mix()
                guard service?.id == client.id else { return }
                mix = LibraryMix.sequence(result, recent: player.recent)
                if play { player.play(mix) }
            } catch { if service?.id == client.id { notify(t.error(error)) } }
        }
    }

    func playMix(from song: Song) {
        let tracks = LibraryMix.sequence(mix.shuffled(), recent: player.recent, startingWith: song)
        player.play(tracks)
        if tracks.count > 1 {
            notify(t("Mix started · " + t.tracks(tracks.count), "已开始随心听 · " + t.tracks(tracks.count)))
        }
    }

    func playAlbum(_ album: Album, append: Bool = false, shuffle: Bool = false, startMix: Bool = false) {
        guard let service else { return }
        albumTask?.cancel()
        albumLoading = album.id
        albumTask = Task {
            defer { if !Task.isCancelled { albumLoading = nil } }
            do {
                let tracks: [Song]
                if let songs = album.song {
                    tracks = songs
                } else {
                    tracks = try await service.album(album.id).song ?? []
                }
                try Task.checkCancellation()
                guard !tracks.isEmpty else {
                    notify(t("This album is empty.", "这张专辑暂无歌曲。"))
                    return
                }
                if startMix, let first = tracks.first {
                    playMix(from: first)
                } else if append {
                    enqueue(tracks)
                } else {
                    player.play(tracks, shuffle: shuffle)
                }
            } catch { if !Task.isCancelled { notify(t.error(error)) } }
        }
    }

    func enqueue(_ songs: [Song], next: Bool = false) {
        player.enqueue(songs, next: next)
        notify(next ? t("Playing next", "已设为下一首") : t("Added to queue", "已加入播放队列"))
    }

    func starred(_ song: Song) -> Bool {
        starsLoaded ? favorites.song?.contains { $0.id == song.id } == true : song.starred != nil
    }
    func starred(_ album: Album) -> Bool {
        starsLoaded ? favorites.album?.contains { $0.id == album.id } == true : album.starred != nil
    }
    func starred(_ artist: Artist) -> Bool {
        starsLoaded ? favorites.artist?.contains { $0.id == artist.id } == true : artist.starred != nil
    }
    func star(_ song: Song) {
        changeStar(song.id, kind: .song, adding: !starred(song)) { adding in
            var entries = self.favorites.song ?? []
            entries.removeAll { $0.id == song.id }
            if adding { entries.insert(song, at: 0) }
            self.favorites.song = entries
        }
    }
    func star(_ album: Album) {
        changeStar(album.id, kind: .album, adding: !starred(album)) { adding in
            var entries = self.favorites.album ?? []
            entries.removeAll { $0.id == album.id }
            if adding { entries.insert(album, at: 0) }
            self.favorites.album = entries
        }
    }
    func star(_ artist: Artist) {
        changeStar(artist.id, kind: .artist, adding: !starred(artist)) { adding in
            var entries = self.favorites.artist ?? []
            entries.removeAll { $0.id == artist.id }
            if adding { entries.insert(artist, at: 0) }
            self.favorites.artist = entries
        }
    }
    private func changeStar(_ id: String, kind: StarKind, adding: Bool, update: @escaping (Bool) -> Void) {
        let key = kind.rawValue + ":" + id
        guard let client = service, !busyStars.contains(key) else { return }
        busyStars.insert(key)
        Task {
            defer { busyStars.remove(key) }
            do {
                try await client.setStar(id, kind: kind, on: adding)
                guard service?.id == client.id else { return }
                if !starsLoaded, let stars = try? await client.favorites(), service?.id == client.id {
                    favorites = stars
                }
                guard service?.id == client.id else { return }
                starsLoaded = true
                update(adding)
            } catch { if service?.id == client.id { notify(t.error(error)) } }
        }
    }

    func createPlaylist(_ name: String, with song: Song?) async throws {
        guard let client = service else { return }
        try await client.createPlaylist(name, song: song?.id)
        guard service?.id == client.id else { return }
        sheet = nil
        notify(t("Playlist created", "歌单已创建"))
        await reloadPlaylists(client)
    }

    func add(_ song: Song, to list: Playlist) {
        guard let client = service else { return }
        Task {
            do {
                try await client.add(song.id, to: list.id)
                guard service?.id == client.id else { return }
                notify(t("Added to \(list.name)", "已加入「\(list.name)」"))
                await reloadPlaylists(client)
                if route == .playlist(list.id) { refreshID = UUID() }
            } catch { if service?.id == client.id { notify(t.error(error)) } }
        }
    }

    private func reloadPlaylists(_ client: Service) async {
        do {
            let lists = try await client.playlists()
            if service?.id == client.id { playlists = lists }
        } catch { if service?.id == client.id { notify(t.error(error)) } }
    }
}
