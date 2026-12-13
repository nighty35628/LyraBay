import HarborKit
import SwiftUI

struct AlbumCard: View {
    let album: Album
    @Environment(Library.self) private var library
    @State private var hover = false
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ZStack(alignment: .bottomTrailing) {
                Button {
                    library.navigate(.album(album.id))
                } label: {
                    Cover(id: album.coverArt)
                        .aspectRatio(1, contentMode: .fit)
                        .shadow(color: .black.opacity(0.12), radius: 5, y: 2)
                        .overlay {
                            RoundedRectangle(cornerRadius: 9, style: .continuous)
                                .fill(Color.black.opacity(hover ? 0.15 : 0))
                        }
                }.buttonStyle(.plain).accessibilityLabel(album.name)
                if hover || library.albumLoading == album.id {
                    Button {
                        library.playAlbum(album)
                    } label: {
                        ZStack {
                            Circle().fill(.white).shadow(color: .black.opacity(0.2), radius: 4, y: 2)
                            if library.albumLoading == album.id {
                                ProgressView().controlSize(.small).colorScheme(.light)
                            } else {
                                Image(systemName: "play.fill").font(.system(size: 14, weight: .semibold)).offset(
                                    x: 1
                                )
                                .foregroundStyle(Color(hex: 0x202025))
                            }
                        }.frame(width: 34, height: 34)
                    }.buttonStyle(.plain).padding(9).help(library.t("Play album", "播放专辑"))
                }
            }
            Button(album.name) { library.navigate(.album(album.id)) }
                .buttonStyle(.plain).foregroundStyle(Color.ink)
                .font(.system(size: 13, weight: .semibold)).padding(.top, 10)
            Button(album.byline) {
                if let id = album.artistId {
                    library.navigate(.artist(id))
                } else {
                    library.navigate(.album(album.id))
                }
            }.buttonStyle(.plain).foregroundStyle(Color.muted)
                .font(.system(size: 12)).padding(.top, 3)
        }
        .lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(Rectangle())
        .onHover { hover = $0 }
        .help(album.name + " — " + album.byline)
        .contextMenu { AlbumMenu(album: album) }
    }
}

struct AlbumMenu: View {
    let album: Album
    @Environment(Library.self) private var library
    var body: some View {
        let t = library.t
        Button(t("Play album", "播放专辑"), systemImage: "play.fill") { library.playAlbum(album) }
        Button(t("Shuffle", "随机播放"), systemImage: "shuffle") { library.playAlbum(album, shuffle: true) }
        Button(t("Add to queue", "加入播放队列"), systemImage: "text.append") { library.playAlbum(album, append: true) }
        Divider()
        Button(
            library.starred(album) ? t("Remove from favorites", "取消收藏") : t("Add to favorites", "收藏专辑"),
            systemImage: "heart"
        ) { library.star(album) }
        if let artistID = album.artistId {
            Button(t("Go to artist", "查看艺人"), systemImage: "music.mic") { library.navigate(.artist(artistID)) }
        }
    }
}

struct ArtistCard: View {
    let artist: Artist
    @Environment(Library.self) private var library
    @State private var hover = false
    var body: some View {
        Button {
            library.navigate(.artist(artist.id))
        } label: {
            VStack(spacing: 0) {
                Cover(id: artist.coverArt, size: 384, radius: 600, symbol: "person.fill")
                    .aspectRatio(1, contentMode: .fit).clipShape(Circle()).padding(.horizontal, 7)
                    .shadow(color: .black.opacity(0.13), radius: 5, y: 2)
                Text(artist.name).font(.system(size: 14, weight: .semibold)).foregroundStyle(
                    hover ? Color.sun : .ink
                )
                .padding(.top, 11).lineLimit(1)
                if let count = artist.albumCount {
                    Text(library.t.albums(count)).font(.system(size: 12)).foregroundStyle(Color.muted).padding(
                        .top, 3)
                }
            }
            .frame(maxWidth: .infinity)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain).onHover { hover = $0 }
        .contextMenu {
            Button(
                library.starred(artist)
                    ? library.t("Remove from favorites", "取消收藏") : library.t("Add to favorites", "收藏艺人"),
                systemImage: "heart"
            ) { library.star(artist) }
        }
    }
}

struct PlaylistCard: View {
    let list: Playlist
    @Environment(Library.self) private var library
    var body: some View {
        Button {
            library.navigate(.playlist(list.id))
        } label: {
            VStack(alignment: .leading, spacing: 0) {
                Cover(id: list.coverArt, symbol: "music.note.list")
                    .aspectRatio(1, contentMode: .fit)
                Text(list.name).font(.system(size: 14, weight: .semibold)).foregroundStyle(Color.ink)
                    .lineLimit(1).padding(.top, 10)
                Text(library.t.tracks(list.songCount ?? 0)).font(.system(size: 12)).foregroundStyle(Color.muted)
                    .padding(.top, 3)
            }.frame(maxWidth: .infinity, alignment: .leading)
        }.buttonStyle(.plain)
    }
}

struct MediaGrid<Content: View>: View {
    var minimum: CGFloat = 146
    @ViewBuilder var content: () -> Content
    var body: some View {
        LazyVGrid(
            columns: [GridItem(.adaptive(minimum: minimum), spacing: 19, alignment: .top)],
            alignment: .leading, spacing: 25
        ) { content() }
    }
}

struct SongMenu: View {
    let song: Song
    @Environment(Library.self) private var library
    var body: some View {
        let t = library.t
        Button(t("Play now", "立即播放"), systemImage: "play.fill") { library.player.play([song]) }
        if !library.mix.isEmpty {
            Button(t("Start a mix here", "从这首开始随心听"), systemImage: "waveform") { library.playMix(from: song) }
        }
        Button(t("Play next", "下一首播放"), systemImage: "text.insert") { library.enqueue([song], next: true) }
        Button(t("Add to queue", "加入播放队列"), systemImage: "text.append") { library.enqueue([song]) }
        Divider()
        Button(
            library.starred(song) ? t("Remove from favorites", "取消收藏") : t("Add to favorites", "收藏歌曲"),
            systemImage: "heart"
        ) { library.star(song) }
        Menu(t("Add to playlist", "添加到歌单"), systemImage: "plus") {
            Button(t("New playlist…", "新建歌单…")) { library.sheet = .playlist(song) }
            if !library.playlists.isEmpty {
                Divider()
                ForEach(library.playlists) { list in
                    Button(list.name) { library.add(song, to: list) }
                }
            }
        }
        if let album = song.albumId {
            Button(t("Go to album", "查看专辑"), systemImage: "square.stack") { library.navigate(.album(album)) }
        }
        if let artist = song.artistId {
            Button(t("Go to artist", "查看艺人"), systemImage: "music.mic") { library.navigate(.artist(artist)) }
        }
    }
}

struct SongHeart: View {
    let song: Song
    var alwaysVisible = false
    @Environment(Library.self) private var library
    var body: some View {
        let starred = library.starred(song)
        IconButton(
            starred ? "heart.fill" : "heart",
            starred ? library.t("Remove from favorites", "取消收藏") : library.t("Add to favorites", "收藏歌曲"),
            size: 14, edge: 27, tint: starred ? .sun : .muted
        ) { library.star(song) }
        .opacity((starred || alwaysVisible) ? 1 : 0)
        .disabled(library.busyStars.contains("id:" + song.id))
    }
}

struct SongRow: View {
    let song: Song
    var number: Int?
    var wide = true
    var showAlbum = true
    var play: () -> Void
    @Environment(Library.self) private var library
    @State private var hover = false

    var body: some View {
        let current = library.player.song?.id == song.id
        HStack(spacing: 9) {
            Button(action: play) {
                HStack(spacing: 12) {
                    ZStack {
                        if let number {
                            if !hover && !current {
                                Text(String(number)).monospacedDigit().font(.system(size: 13)).foregroundStyle(
                                    Color.muted)
                            }
                        } else {
                            Cover(id: song.coverArt, size: 112, radius: 5)
                                .frame(width: 39, height: 39)
                                .overlay {
                                    RoundedRectangle(cornerRadius: 5).fill(
                                        Color.black.opacity((hover || current) ? 0.52 : 0))
                                }
                        }
                        if hover {
                            Image(systemName: "play.fill").font(.system(size: 13)).foregroundStyle(
                                number == nil ? .white : Color.sun)
                        } else if current {
                            Equalizer(playing: library.player.played)
                        }
                    }.frame(width: number == nil ? 39 : 27, height: 39)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(song.title).font(.system(size: 13.5, weight: .medium)).foregroundStyle(
                            current ? Color.sun : .ink)
                        Text(song.byline).font(.system(size: 12)).foregroundStyle(Color.muted)
                    }.lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
                }.contentShape(Rectangle())
            }.buttonStyle(.plain).help(song.title + " — " + song.byline)
            if wide && showAlbum {
                Button {
                    if let id = song.albumId { library.navigate(.album(id)) }
                } label: {
                    Text(song.album ?? "—").lineLimit(1).foregroundStyle(Color.muted).font(.system(size: 12.5))
                        .frame(maxWidth: .infinity, alignment: .leading).contentShape(Rectangle())
                }.buttonStyle(.plain)
            }
            if wide {
                Text(song.format).font(.system(size: 10, weight: .medium, design: .rounded))
                    .foregroundStyle(Color.muted).frame(width: 42).help(song.details)
            }
            SongHeart(song: song, alwaysVisible: hover)
            Text(clockText(song.duration ?? 0)).font(.system(size: 12)).monospacedDigit()
                .foregroundStyle(Color.muted).frame(minWidth: 37, alignment: .trailing)
            Menu {
                SongMenu(song: song)
            } label: {
                Image(systemName: "ellipsis").font(.system(size: 13, weight: .bold)).frame(width: 21, height: 28)
            }.buttonStyle(.plain).menuIndicator(.hidden).fixedSize().foregroundStyle(Color.muted)
                .help(library.t("Song actions", "更多操作"))
        }
        .padding(.horizontal, 9).frame(height: 54)
        .background(hover ? Color.soft : Color.clear, in: RoundedRectangle(cornerRadius: 8))
        .contentShape(Rectangle()).onHover { hover = $0 }
        .contextMenu { SongMenu(song: song) }
    }
}

struct TrackList: View {
    let songs: [Song]
    var wide: Bool
    var album = false
    var showAlbum = true
    var limit = Int.max
    @Environment(Library.self) private var library
    var body: some View {
        LazyVStack(spacing: 1) {
            ForEach(0..<min(limit, songs.count), id: \.self) { index in
                let song = songs[index]
                SongRow(
                    song: song, number: album ? (song.track ?? (index + 1)) : nil, wide: wide,
                    showAlbum: showAlbum && !album
                ) {
                    library.player.play(songs, at: index)
                }
            }
        }.padding(.horizontal, -8)
    }
}
