import HarborKit
import SwiftUI

struct HomePage: View {
    @Environment(Library.self) private var library

    var body: some View {
        let t = library.t
        GeometryReader { geo in
            let pad: CGFloat = geo.size.width > 670 ? 30 : 21
            let width = max(0, geo.size.width - pad * 2)
            let columns = max(2, Int((width + 19) / 161))
            ScrollView {
                VStack(alignment: .leading, spacing: 27) {
                    if let error = library.homeError {
                        EmptyMessage(
                            icon: "wifi.exclamationmark", title: t("Couldn’t load library", "无法载入曲库"),
                            note: error, actionLabel: t("Retry", "重试"), action: library.refresh)
                    }
                    if !library.spotlight.isEmpty {
                        Spotlight(albums: library.spotlight, width: width)
                    } else if library.refreshing {
                        Loading().frame(height: 220)
                    }
                    if !library.newest.isEmpty {
                        VStack(alignment: .leading, spacing: 14) {
                            SectionTitle(title: t("Recently added", "最近添加")) {
                                InlineLink(label: t("All albums", "全部专辑")) {
                                    library.albumOrder = .newest
                                    library.navigate(.albums)
                                }
                            }
                            LazyVGrid(
                                columns: Array(
                                    repeating: GridItem(.flexible(), spacing: 19, alignment: .top), count: columns),
                                alignment: .leading, spacing: 18
                            ) {
                                ForEach(library.newest.prefix(columns)) { album in AlbumCard(album: album) }
                            }
                        }
                    }
                    if !library.mix.isEmpty {
                        VStack(alignment: .leading, spacing: 10) {
                            SectionTitle(title: t("Library mix", "随心听")) {
                                IconButton(
                                    "arrow.triangle.2.circlepath", t("Refresh mix", "换一批"), size: 14, tint: .muted
                                ) {
                                    library.newMix()
                                }.disabled(library.mixLoading)
                                InlineLink(label: t("Play mix", "播放全部")) { library.player.play(library.mix) }
                            }
                            let cols = width > 705 ? 2 : 1
                            LazyVGrid(
                                columns: Array(repeating: GridItem(.flexible(), spacing: 21), count: cols),
                                alignment: .leading, spacing: 1
                            ) {
                                ForEach(0..<min(5 * cols, library.mix.count), id: \.self) { i in
                                    SongRow(song: library.mix[i], wide: false) {
                                        library.player.play(library.mix, at: i)
                                    }
                                }
                            }.padding(.horizontal, -8)
                        }
                    }
                    if library.newest.isEmpty && library.mix.isEmpty && !library.refreshing
                        && library.homeError == nil
                    {
                        EmptyMessage(
                            icon: "music.note.house", title: t("No music yet", "曲库里还没有音乐"),
                            note: t("Add music to Navidrome and refresh.", "请先在 Navidrome 中添加音乐，再刷新曲库。"),
                            actionLabel: t("Refresh", "刷新"), action: library.refresh)
                    }
                }
                .frame(width: width, alignment: .leading)
                .padding(.top, 6).padding(.bottom, 36)
                .frame(maxWidth: .infinity)
            }
        }
    }
}

private struct Spotlight: View {
    let albums: [Album]
    let width: CGFloat
    @Environment(Library.self) private var library
    @State private var index = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        let picks = Array(albums.prefix(5))
        let selected = picks.indices.contains(index) ? index : 0
        let album = picks[selected]
        let compact = width < 615
        let single = album.songCount == 1 && !library.mix.isEmpty
        let edge: CGFloat = min(209, max(124, width * 0.218))
        let height: CGFloat = max(compact ? 205 : 234, edge + 52)
        let margin: CGFloat = compact ? 21 : 31
        let t = library.t
        ZStack(alignment: .leading) {
            Color(hex: 0x243449)
                .overlay {
                    Cover(id: album.coverArt, size: 768, radius: 0, showSymbol: false)
                        .scaleEffect(1.33).blur(radius: 34).saturation(1.27)
                }
                .overlay(
                    LinearGradient(
                        colors: [.black.opacity(0.69), .black.opacity(0.52), .black.opacity(0.16)],
                        startPoint: .leading, endPoint: .trailing)
                )
                .overlay(
                    LinearGradient(colors: [.clear, .black.opacity(0.18)], startPoint: .top, endPoint: .bottom)
                )
                .id(album.id)
            HStack(spacing: 0) {
                Spacer(minLength: 0)
                ZStack {
                    Record(edge: edge * 0.97, id: album.coverArt)
                        .offset(x: edge * 0.44)
                    Button {
                        library.navigate(.album(album.id))
                    } label: {
                        Cover(id: album.coverArt, size: 768, radius: 6)
                            .frame(width: edge, height: edge)
                            .shadow(color: .black.opacity(0.35), radius: 12, x: 1, y: 7)
                    }.buttonStyle(.plain).accessibilityLabel(album.name)
                }
                .id(album.id).transition(.opacity)
                .padding(.trailing, compact ? edge * 0.23 : edge * 0.44 + margin * 1.36)
            }
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 7) {
                    Image(systemName: "opticaldisc").font(.system(size: 14, weight: .medium))
                    Text(single ? t("TRACK SPOTLIGHT", "精选单曲") : t("ALBUM SPOTLIGHT", "精选唱片")).font(
                        .system(size: 11.5, weight: .bold)
                    ).tracking(t.isChinese ? 2 : 1.5)
                }.foregroundStyle(.white.opacity(0.84))
                Spacer(minLength: 9)
                Button {
                    library.navigate(.album(album.id))
                } label: {
                    Text(album.name).font(.system(size: compact ? 25 : 35, weight: .bold))
                        .lineLimit(2).minimumScaleFactor(0.71).multilineTextAlignment(.leading)
                        .fixedSize(horizontal: false, vertical: true).foregroundStyle(.white)
                }.buttonStyle(.plain)
                HStack(spacing: 9) {
                    Text(album.byline).lineLimit(1)
                    if let year = album.year, year > 0, !compact {
                        Circle().fill(.white.opacity(0.7)).frame(width: 3, height: 3)
                        Text(String(year)).fixedSize()
                    }
                }.font(.system(size: compact ? 13 : 15, weight: .medium)).foregroundStyle(.white.opacity(0.8))
                    .padding(.top, 6)
                Spacer(minLength: 12)
                HStack(spacing: 11) {
                    Button {
                        library.playAlbum(album, startMix: single)
                    } label: {
                        HStack(spacing: 8) {
                            if library.albumLoading == album.id {
                                ProgressView().controlSize(.small).colorScheme(.light)
                            } else {
                                Image(systemName: "play.fill").font(.system(size: 12, weight: .bold))
                            }
                            Text(single ? t("Start a mix", "从这首听起") : t("Play album", "播放专辑")).font(
                                .system(size: 13, weight: .semibold))
                        }
                        .foregroundStyle(Color(hex: 0x1D1D22)).padding(.horizontal, 17).frame(height: 35)
                        .background(.white, in: Capsule()).contentShape(Capsule())
                    }.buttonStyle(.plain).fixedSize()
                    Button {
                        library.star(album)
                    } label: {
                        Image(systemName: library.starred(album) ? "heart.fill" : "heart")
                            .font(.system(size: 15, weight: .medium))
                            .frame(width: 35, height: 35)
                            .foregroundStyle(.white)
                            .background(.white.opacity(0.16), in: Circle())
                            .overlay(Circle().strokeBorder(.white.opacity(0.18)))
                    }.buttonStyle(.plain)
                        .help(
                            library.starred(album)
                                ? t("Remove from favorites", "取消收藏") : t("Add to favorites", "收藏专辑"))
                    if !compact {
                        Menu {
                            AlbumMenu(album: album)
                        } label: {
                            Image(systemName: "ellipsis").font(.system(size: 14, weight: .bold))
                                .frame(width: 35, height: 35).foregroundStyle(.white)
                                .background(.white.opacity(0.16), in: Circle())
                                .overlay(Circle().strokeBorder(.white.opacity(0.18)))
                        }.buttonStyle(.plain).menuIndicator(.hidden).fixedSize()
                    }
                }
            }
            .padding(.leading, margin).padding(.vertical, compact ? 21 : 27)
            .frame(
                maxWidth: max(170, width - edge * (compact ? 1.23 : 1.44) - margin * (compact ? 1 : 2.1)),
                alignment: .leading)
            if picks.count > 1 {
                HStack(spacing: 2) {
                    ForEach(picks.indices, id: \.self) { i in
                        Button {
                            withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.26)) { index = i }
                        } label: {
                            Capsule().fill(.white.opacity(i == selected ? 0.97 : 0.46))
                                .frame(width: i == selected ? 16 : 5, height: 5)
                                .frame(minWidth: 10, minHeight: 20).contentShape(Rectangle())
                        }.buttonStyle(.plain).help(picks[i].name).accessibilityLabel(picks[i].name)
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topTrailing)
                .padding(.top, 9).padding(.trailing, 14)
            }
        }
        .frame(width: width, height: height, alignment: .leading)
        .clipShape(RoundedRectangle(cornerRadius: 17, style: .continuous))
        .contextMenu { AlbumMenu(album: album) }
        .onChange(of: albums.map(\.id)) { _, _ in index = 0 }
    }
}

struct Record: View {
    let edge: CGFloat
    let id: String?
    var body: some View {
        ZStack {
            Circle().fill(
                AngularGradient(
                    colors: [
                        Color(hex: 0x19191A), Color(hex: 0x48484A), Color(hex: 0x151516),
                        Color(hex: 0x050506), Color(hex: 0x39393B), Color(hex: 0x161618),
                        Color(hex: 0x080809), Color(hex: 0x19191A),
                    ], center: .center, angle: .degrees(25))
            )
            .shadow(color: .black.opacity(0.38), radius: 9, x: 5, y: 6)
            Canvas { context, size in
                let rect = CGRect(origin: .zero, size: size)
                for i in 1...36 {
                    let inset = size.width * (0.012 + CGFloat(i) * 0.0084)
                    let p = Path(ellipseIn: rect.insetBy(dx: inset, dy: inset))
                    context.stroke(
                        p, with: .color(.white.opacity(i % 9 == 0 ? 0.14 : 0.066)), lineWidth: i % 9 == 0 ? 1 : 0.5
                    )
                }
            }
            Cover(id: id, size: 112, radius: 0, showSymbol: false)
                .frame(width: edge * 0.32, height: edge * 0.32).clipShape(Circle())
            Circle().fill(.black).frame(width: edge * 0.045, height: edge * 0.045)
        }.frame(width: edge, height: edge).accessibilityHidden(true)
    }
}
