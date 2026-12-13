import HarborKit
import SwiftUI

private struct LoadKey: Equatable {
    let page: Page
    let order: AlbumOrder
    let refresh: UUID
}

private enum Category: String, CaseIterable {
    case all, songs, albums, artists
    func title(_ t: Language) -> String {
        switch self {
        case .all: t("All", "全部")
        case .songs: t("Songs", "歌曲")
        case .albums: t("Albums", "专辑")
        case .artists: t("Artists", "艺人")
        }
    }
}

struct Browse: View {
    let page: Page
    @Environment(Library.self) private var library
    @State private var songs: [Song] = []
    @State private var albums: [Album] = []
    @State private var artists: [Artist] = []
    @State private var album: Album?
    @State private var artist: Artist?
    @State private var playlist: Playlist?
    @State private var loading = false
    @State private var error: String?
    @State private var nextOffset: Int?
    @State private var generation = UUID()
    @State private var category = Category.all
    @State private var filter = ""
    @State private var confirmClear = false

    var body: some View {
        let t = library.t
        let key = LoadKey(page: page, order: library.albumOrder, refresh: library.refreshID)
        GeometryReader { geo in
            let pad: CGFloat = geo.size.width > 670 ? 30 : 21
            let width = max(0, geo.size.width - pad * 2)
            ScrollView {
                VStack(alignment: .leading, spacing: 21) {
                    if !page.isDetail {
                        header(width: width)
                    }
                    if loading && songs.isEmpty && albums.isEmpty && artists.isEmpty {
                        Loading()
                    } else {
                        content(width: width)
                    }
                    if let error {
                        EmptyMessage(
                            icon: "exclamationmark.circle", title: t("Couldn’t load this page", "无法载入此页"),
                            note: error, actionLabel: t("Retry", "重试")
                        ) {
                            Task { await load(reset: nextOffset == nil) }
                        }
                    } else if let offset = nextOffset {
                        if loading {
                            Loading()
                        } else {
                            Button(t("Load more", "载入更多")) { Task { await load(reset: false) } }
                                .buttonStyle(.plain).foregroundStyle(Color.sun)
                                .frame(maxWidth: .infinity).padding(12)
                                .id(offset)
                                .onAppear {
                                    if page == .songs || page == .albums { Task { await load(reset: false) } }
                                }
                        }
                    }
                }
                .frame(width: width, alignment: .leading).padding(.top, 11).padding(.bottom, 38)
                .frame(maxWidth: .infinity)
            }
            .id(key.order)
        }
        .task(id: key) { await load(reset: true) }
        .confirmationDialog(t("Clear local listening history?", "清空本机播放历史？"), isPresented: $confirmClear) {
            Button(t("Clear history", "清空历史"), role: .destructive) { library.player.clearHistory() }
            Button(t("Cancel", "取消"), role: .cancel) {}
        }
    }

    @ViewBuilder
    private func header(width: CGFloat) -> some View {
        let t = library.t
        HStack(spacing: 12) {
            Text(page.title(t)).font(.system(size: 28, weight: .bold)).foregroundStyle(Color.ink)
            if width > 580 {
                switch page {
                case .songs: countText(songs.count)
                case .albums: countText(albums.count)
                case .artists: countText(artists.count)
                case .playlists: countText(library.playlists.count)
                case .recent: countText(library.player.recent.count)
                case .search(let query): Text("“\(query)”").font(.title3).foregroundStyle(Color.muted).lineLimit(1)
                default: EmptyView()
                }
            }
            Spacer(minLength: 5)
            switch page {
            case .albums:
                Menu {
                    ForEach(AlbumOrder.allCases, id: \.self) { order in
                        Button {
                            library.albumOrder = order
                            if order == .random { library.refreshID = UUID() }
                        } label: {
                            if order == library.albumOrder {
                                Label(t.order(order), systemImage: "checkmark")
                            } else {
                                Text(t.order(order))
                            }
                        }
                    }
                } label: {
                    Label(t.order(library.albumOrder), systemImage: "arrow.up.arrow.down")
                        .font(.system(size: 13, weight: .medium)).foregroundStyle(Color.muted)
                        .padding(.horizontal, 13).frame(height: 30).background(Color.soft, in: Capsule())
                }.buttonStyle(.plain).menuIndicator(.hidden).fixedSize()
            case .songs:
                Pill(text: t("Shuffle", "随机播放"), icon: "shuffle") {
                    if nextOffset == nil && !songs.isEmpty {
                        library.player.play(songs, shuffle: true)
                    } else {
                        library.newMix(play: true)
                    }
                }
                .disabled(library.mixLoading)
            case .artists:
                HStack {
                    Image(systemName: "line.3.horizontal.decrease").foregroundStyle(Color.muted)
                    TextField(t("Filter artists", "筛选艺人"), text: $filter)
                        .textFieldStyle(.plain).frame(width: 134)
                }.padding(.horizontal, 10).frame(height: 30).background(
                    Color.soft, in: RoundedRectangle(cornerRadius: 8))
            case .playlists:
                Pill(text: t("New playlist", "新建歌单"), icon: "plus") { library.sheet = .playlist(nil) }
            case .recent:
                if !library.player.recent.isEmpty {
                    Button(t("Clear history", "清空历史")) { confirmClear = true }
                        .buttonStyle(.plain).foregroundStyle(Color.muted)
                }
            default: EmptyView()
            }
        }
    }

    private func countText(_ number: Int) -> some View {
        Text(String(number) + (nextOffset == nil ? "" : "+"))
            .font(.system(size: 15, weight: .medium, design: .rounded)).foregroundStyle(Color.muted)
            .padding(.top, 6)
    }

    @ViewBuilder
    private func content(width: CGFloat) -> some View {
        let t = library.t
        let wide = width > 630
        switch page {
        case .albums:
            MediaGrid { ForEach(albums) { AlbumCard(album: $0) } }
            if albums.isEmpty && error == nil {
                EmptyMessage(
                    icon: "square.stack", title: t("No albums here yet", "暂无专辑"),
                    note: t("Try a different list from the top right.", "可以在右上方切换专辑列表。"))
            }
        case .artists:
            let visible = filter.isEmpty ? artists : artists.filter { $0.name.localizedStandardContains(filter) }
            MediaGrid(minimum: 126) { ForEach(visible) { ArtistCard(artist: $0) } }
            if visible.isEmpty && error == nil {
                EmptyMessage(icon: "music.mic", title: t("No artists found", "没有找到艺人"))
            }
        case .songs:
            TrackList(songs: songs, wide: wide)
            if songs.isEmpty && error == nil {
                EmptyMessage(icon: "music.note", title: t("No songs found", "没有找到歌曲"))
            }
        case .recent:
            if library.player.recent.isEmpty {
                EmptyMessage(
                    icon: "clock.arrow.circlepath", title: t("No listening history yet", "暂无播放历史"),
                    note: t("Songs you play on this Mac will appear here.", "在这台 Mac 上播放过的歌曲会出现在这里。"))
            } else {
                TrackList(songs: library.player.recent, wide: wide)
            }
        case .album:
            if let album {
                DetailHeader(
                    title: album.name, artistName: album.byline, artistID: album.artistId,
                    year: album.year, cover: album.coverArt, songs: album.song ?? [], width: width, album: album)
                TrackList(songs: album.song ?? [], wide: wide, album: true)
            }
        case .playlist:
            if let playlist {
                DetailHeader(
                    title: playlist.name, artistName: playlist.owner, cover: playlist.coverArt,
                    songs: playlist.entry ?? [], width: width)
                TrackList(songs: playlist.entry ?? [], wide: wide)
                if (playlist.entry ?? []).isEmpty {
                    EmptyMessage(
                        icon: "music.note.list", title: t("No songs in this playlist", "歌单暂无歌曲"),
                        note: t("Use a song’s … menu to add it here.", "从歌曲的「…」菜单将歌曲加入这份歌单。"))
                }
            }
        case .artist:
            if let artist {
                HStack(spacing: 22) {
                    Cover(id: artist.coverArt, size: 384, radius: 90, symbol: "person.fill")
                        .frame(width: 125, height: 125).clipShape(Circle())
                    VStack(alignment: .leading, spacing: 10) {
                        Text(artist.name).font(.system(size: 27, weight: .bold)).foregroundStyle(Color.ink)
                            .lineLimit(2)
                        HStack(spacing: 9) {
                            Text(t.albums(artist.albumCount ?? artist.album?.count ?? 0)).foregroundStyle(
                                Color.muted)
                            IconButton(
                                library.starred(artist) ? "heart.fill" : "heart",
                                library.starred(artist)
                                    ? t("Remove from favorites", "取消收藏") : t("Favorite artist", "收藏艺人"),
                                tint: .sun
                            ) { library.star(artist) }
                        }
                    }
                }
                MediaGrid { ForEach(artist.album ?? []) { AlbumCard(album: $0) } }
            }
        case .playlists:
            if library.playlists.isEmpty {
                EmptyMessage(
                    icon: "music.note.list", title: t("No playlists yet", "还没有歌单"),
                    note: t("Create one here, or add a song from its … menu.", "可在这里新建歌单，也可以从歌曲的「…」菜单添加。"))
            } else {
                MediaGrid { ForEach(library.playlists) { PlaylistCard(list: $0) } }
            }
        case .favorites:
            resultView(library.favorites, width: width, favorites: true)
        case .search:
            resultView(
                CollectionResult(song: songs, album: albums, artist: artists), width: width, favorites: false)
        case .home: EmptyView()
        }
    }

    @ViewBuilder
    private func resultView(_ result: CollectionResult, width: CGFloat, favorites: Bool) -> some View {
        let t = library.t
        let columnCount = max(2, Int((width + 19) / 165))
        let tracks = result.song ?? []
        let discs = result.album ?? []
        let people = result.artist ?? []
        if result.isEmpty && error == nil {
            if favorites && library.refreshing {
                Loading()
            } else if favorites && !library.starsLoaded {
                EmptyMessage(
                    icon: "wifi.exclamationmark", title: t("Favorites unavailable", "无法载入收藏"),
                    actionLabel: t("Retry", "重试"), action: library.refresh)
            } else {
                EmptyMessage(
                    icon: favorites ? "heart" : "magnifyingglass",
                    title: favorites ? t("Nothing saved yet", "还没有收藏") : t("No results", "没有找到结果"),
                    note: favorites
                        ? t("Use the heart to save songs, albums and artists.", "点按爱心即可收藏歌曲、专辑和艺人。")
                        : t("Try another title or artist.", "试试其他歌名或艺人名。"))
            }
        } else {
            HStack(spacing: 6) {
                ForEach(Category.allCases, id: \.self) { item in
                    Button {
                        category = item
                    } label: {
                        Text(item.title(t)).font(.system(size: 12.5, weight: .medium))
                            .padding(.horizontal, 14).frame(height: 28)
                            .foregroundStyle(category == item ? Color.paper : .muted)
                            .background(category == item ? Color.ink : Color.soft, in: Capsule())
                    }.buttonStyle(.plain)
                }
            }
            if category == .all || category == .songs {
                if !tracks.isEmpty {
                    let limit = category == .all && (!people.isEmpty || !discs.isEmpty) ? 5 : tracks.count
                    SectionTitle(title: t("Songs", "歌曲")) {
                        if tracks.count > limit {
                            InlineLink(label: t("See all", "查看全部")) { category = .songs }
                        }
                        Pill(text: t("Play all", "播放全部"), icon: "play.fill") { library.player.play(tracks) }
                    }
                    TrackList(songs: tracks, wide: width > 630, limit: limit)
                } else if category == .songs {
                    EmptyMessage(icon: "music.note", title: t("No songs", "没有歌曲"))
                }
            }
            if category == .all || category == .artists {
                if !people.isEmpty {
                    groupTitle(.artists, count: people.count, limit: columnCount)
                    MediaGrid {
                        ForEach(people.prefix(category == .all ? columnCount : people.count)) {
                            ArtistCard(artist: $0)
                        }
                    }
                } else if category == .artists {
                    EmptyMessage(icon: "music.mic", title: t("No artists", "没有艺人"))
                }
            }
            if category == .all || category == .albums {
                if !discs.isEmpty {
                    groupTitle(.albums, count: discs.count, limit: columnCount)
                    MediaGrid {
                        ForEach(discs.prefix(category == .all ? columnCount : discs.count)) {
                            AlbumCard(album: $0)
                        }
                    }
                } else if category == .albums {
                    EmptyMessage(icon: "square.stack", title: t("No albums", "没有专辑"))
                }
            }
        }
    }

    private func groupTitle(_ kind: Category, count: Int, limit: Int) -> some View {
        SectionTitle(title: kind.title(library.t)) {
            if category == .all && count > limit {
                InlineLink(label: library.t("See all", "查看全部")) { category = kind }
            }
        }
    }

    private func load(reset: Bool) async {
        guard let service = library.service else { return }
        if reset {
            generation = UUID()
            songs = []
            albums = []
            artists = []
            album = nil
            artist = nil
            playlist = nil
            nextOffset = nil
        } else if loading || nextOffset == nil {
            return
        }
        let token = generation
        let offset = nextOffset ?? 0
        loading = true
        error = nil
        defer { if token == generation { loading = false } }
        do {
            switch page {
            case .albums:
                let order = library.albumOrder
                let more = try await service.albums(order, offset: offset, size: 100)
                guard token == generation, !Task.isCancelled else { return }
                albums.append(contentsOf: more)
                nextOffset = more.count == 100 && order != .random ? offset + 100 : nil
            case .songs:
                let more = try await service.search("", offset: offset, count: 500, songsOnly: true).song ?? []
                guard token == generation, !Task.isCancelled else { return }
                songs.append(contentsOf: more)
                nextOffset = more.count == 500 ? offset + 500 : nil
            case .artists:
                let data = try await service.artists()
                if token == generation && !Task.isCancelled { artists = data }
            case .album(let id):
                let data = try await service.album(id)
                if token == generation && !Task.isCancelled { album = data }
            case .artist(let id):
                let data = try await service.artist(id)
                if token == generation && !Task.isCancelled { artist = data }
            case .playlist(let id):
                let data = try await service.playlist(id)
                if token == generation && !Task.isCancelled { playlist = data }
            case .search(let query):
                let results = try await service.search(query, offset: offset, count: 100)
                guard token == generation, !Task.isCancelled else { return }
                let discs = results.album ?? []
                let people = results.artist ?? []
                let tracks = results.song ?? []
                albums.append(contentsOf: discs)
                artists.append(contentsOf: people)
                songs.append(contentsOf: tracks)
                nextOffset = max(discs.count, people.count, tracks.count) == 100 ? offset + 100 : nil
            default: break
            }
        } catch {
            if !Task.isCancelled && token == generation { self.error = library.t.error(error) }
        }
    }
}

private struct DetailHeader: View {
    let title: String
    var artistName: String?
    var artistID: String?
    var year: Int?
    let cover: String?
    let songs: [Song]
    let width: CGFloat
    var album: Album?
    @Environment(Library.self) private var library
    private var info: String {
        var details: [String] = []
        if let year, year > 0 { details.append(String(year)) }
        details.append(library.t.tracks(songs.count))
        if !songs.isEmpty { details.append(library.t.minutes(songs.reduce(0) { $0 + ($1.duration ?? 0) })) }
        return details.joined(separator: " · ")
    }
    var body: some View {
        let t = library.t
        let edge: CGFloat = min(188, max(110, width * 0.23))
        HStack(alignment: .center, spacing: width > 620 ? 27 : 16) {
            Cover(id: cover, size: 768, radius: 12)
                .frame(width: edge, height: edge).shadow(color: .black.opacity(0.18), radius: 11, y: 5)
            VStack(alignment: .leading, spacing: 8) {
                Text(title).font(.system(size: width > 620 ? 30 : 22, weight: .bold))
                    .foregroundStyle(Color.ink).lineLimit(2).minimumScaleFactor(0.8)
                if let name = artistName?.nonempty {
                    if let artistID {
                        Button(name) { library.navigate(.artist(artistID)) }
                            .buttonStyle(.plain).font(.system(size: 15, weight: .medium)).lineLimit(1)
                            .foregroundStyle(Color.sun)
                    } else {
                        Text(name).font(.system(size: 14, weight: .medium)).lineLimit(1).foregroundStyle(Color.ink)
                    }
                }
                Text(info).font(.system(size: 12.5)).foregroundStyle(Color.muted).lineLimit(1)
                HStack(spacing: 7) {
                    Pill(text: t("Play", "播放"), icon: "play.fill") { library.player.play(songs) }
                        .disabled(songs.isEmpty)
                    if width > 555 {
                        Pill(text: t("Shuffle", "随机播放"), icon: "shuffle", filled: false) {
                            library.player.play(songs, shuffle: true)
                        }
                        .disabled(songs.isEmpty)
                    } else {
                        IconButton("shuffle", t("Shuffle", "随机播放")) { library.player.play(songs, shuffle: true) }
                            .disabled(songs.isEmpty)
                    }
                    IconButton("text.append", t("Add to queue", "加入播放队列")) { library.enqueue(songs) }
                        .disabled(songs.isEmpty)
                    if let album {
                        IconButton(
                            library.starred(album) ? "heart.fill" : "heart",
                            library.starred(album)
                                ? t("Remove from favorites", "取消收藏") : t("Favorite album", "收藏专辑"),
                            tint: .sun
                        ) { library.star(album) }
                    }
                }.padding(.top, 8)
            }
            Spacer(minLength: 0)
        }.padding(.bottom, 6)
    }
}
