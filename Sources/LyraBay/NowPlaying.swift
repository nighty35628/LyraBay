import HarborKit
import SwiftUI

struct PlayerPanel: View {
    @Environment(Library.self) private var library
    var body: some View {
        let t = library.t
        VStack(spacing: 0) {
            HStack(spacing: 11) {
                ForEach([Panel.queue, .lyrics], id: \.self) { tab in
                    Button {
                        library.panel = tab
                    } label: {
                        Text(tab == .queue ? t("Queue", "播放队列") : t("Lyrics", "歌词"))
                            .font(.system(size: 14, weight: .semibold))
                            .foregroundStyle(library.panel == tab ? Color.ink : Color.muted)
                            .padding(.vertical, 8)
                            .overlay(alignment: .bottom) {
                                if tab == library.panel { Capsule().fill(Color.sun).frame(width: 24, height: 2.5) }
                            }
                    }.buttonStyle(.plain)
                }
                Spacer()
                IconButton("xmark", t("Close", "关闭"), size: 12, edge: 26, tint: .muted) { library.panel = nil }
            }.padding(.horizontal, 16).frame(height: 59)
            Hairline()
            if library.panel == .queue { QueueView() } else { LyricsView(expanded: false) }
        }.background(Color.playerBar)
    }
}

private struct QueueView: View {
    @Environment(Library.self) private var library
    var body: some View {
        let player = library.player
        let t = library.t
        if player.queue.items.isEmpty {
            EmptyMessage(
                icon: "text.append", title: t("Your queue is empty", "播放队列为空"),
                note: t("Play a song or choose Add to queue.", "播放一首歌曲，或从菜单选择「加入播放队列」。")
            )
            .frame(maxHeight: .infinity)
        } else {
            HStack {
                Text(t.tracks(player.queue.items.count)).font(.system(size: 12, weight: .medium)).foregroundStyle(
                    Color.muted)
                Spacer()
                if player.queue.items.count > 1 {
                    Button(t("Keep current only", "仅保留当前歌曲")) { player.clearUpcoming() }
                        .font(.system(size: 11.5)).buttonStyle(.plain).foregroundStyle(Color.muted)
                }
            }.padding(.horizontal, 17).padding(.vertical, 13)
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(spacing: 3) {
                        ForEach(player.queue.items) { entry in
                            QueueRow(entry: entry).id(entry.id)
                        }
                    }.padding(.horizontal, 9).padding(.bottom, 14)
                }
                .onChange(of: player.queue.currentID, initial: true) { _, id in
                    if let id { proxy.scrollTo(id, anchor: .center) }
                }
            }
        }
    }
}

private struct QueueRow: View {
    let entry: PlayQueue.Entry
    @Environment(Library.self) private var library
    @State private var hover = false
    var body: some View {
        let player = library.player
        let current = player.queue.currentID == entry.id
        let t = library.t
        HStack(spacing: 8) {
            Button {
                player.playItem(entry.id)
            } label: {
                HStack(spacing: 10) {
                    Cover(id: entry.song.coverArt, size: 112, radius: 4)
                        .frame(width: 36, height: 36)
                        .overlay {
                            if current {
                                RoundedRectangle(cornerRadius: 4).fill(.black.opacity(0.53))
                                Equalizer(playing: player.played)
                            }
                        }
                    VStack(alignment: .leading, spacing: 4) {
                        Text(entry.song.title).foregroundStyle(current ? Color.sun : Color.ink)
                            .font(.system(size: 13, weight: .medium))
                        Text(entry.song.byline).foregroundStyle(Color.muted).font(.system(size: 11.5))
                    }.lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
                }.contentShape(Rectangle())
            }.buttonStyle(.plain)
            if hover {
                IconButton("xmark", t("Remove from queue", "移出播放队列"), size: 11, edge: 22, tint: .muted) {
                    player.remove(entry.id)
                }
            } else {
                Text(clockText(entry.song.duration ?? 0)).font(.system(size: 11)).monospacedDigit()
                    .foregroundStyle(Color.muted)
            }
        }.padding(7)
            .background((current || hover) ? Color.soft : .clear, in: RoundedRectangle(cornerRadius: 8))
            .contentShape(Rectangle()).onHover { hover = $0 }
            .contextMenu {
                Button(t("Move up", "上移"), systemImage: "arrow.up") { player.move(entry.id, by: -1) }
                    .disabled(player.queue.items.first?.id == entry.id)
                Button(t("Move down", "下移"), systemImage: "arrow.down") { player.move(entry.id, by: 1) }
                    .disabled(player.queue.items.last?.id == entry.id)
                Button(t("Remove from queue", "移出播放队列"), systemImage: "minus.circle") { player.remove(entry.id) }
                Divider()
                SongMenu(song: entry.song)
            }
    }
}

struct FullPlayer: View {
    @Environment(Library.self) private var library
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let player = library.player
        let t = library.t
        if let song = player.song {
            GeometryReader { geo in
                let edge = min(428, geo.size.width * 0.38, max(180, (geo.size.height - 176) * 0.88))
                ZStack {
                    Color.paper
                    Cover(id: song.coverArt, size: 768, radius: 0, showSymbol: false)
                        .scaleEffect(1.28).blur(radius: 65).saturation(1.18).opacity(scheme == .dark ? 0.36 : 0.25)
                        .allowsHitTesting(false)
                    HStack(alignment: .center, spacing: max(40, geo.size.width * 0.074)) {
                        VStack(alignment: .leading, spacing: 0) {
                            Cover(id: song.coverArt, size: 768, radius: 15)
                                .aspectRatio(1, contentMode: .fit)
                                .shadow(color: .black.opacity(0.29), radius: 23, x: 0, y: 13)
                                .contextMenu { SongMenu(song: song) }
                            HStack(spacing: 12) {
                                Text(song.title).font(.system(size: 24, weight: .bold)).foregroundStyle(Color.ink)
                                    .lineLimit(2).minimumScaleFactor(0.85)
                                Spacer(minLength: 0)
                                SongHeart(song: song, alwaysVisible: true)
                            }.padding(.top, 25)
                            Button {
                                if let id = song.albumId { library.navigate(.album(id)) }
                            } label: {
                                Text([song.byline, song.album].compactMap { $0 }.joined(separator: " · "))
                                    .font(.system(size: 14, weight: .medium)).foregroundStyle(
                                        Color.ink.opacity(0.7)
                                    ).lineLimit(1)
                            }.buttonStyle(.plain).padding(.top, 5)
                            HStack(spacing: 7) {
                                Image(systemName: "waveform")
                                Text(song.details + (player.transcoding ? " → MP3" : ""))
                            }
                            .font(.system(size: 11, weight: .medium, design: .rounded)).foregroundStyle(
                                Color.ink.opacity(0.65)
                            )
                            .padding(.top, 13)
                        }.frame(width: edge)
                        LyricsView(expanded: true)
                            .frame(maxWidth: 510)
                            .frame(height: geo.size.height * 0.81)
                    }.padding(.horizontal, geo.size.width * 0.075)
                }
                .overlay(alignment: .topLeading) {
                    IconButton("chevron.down", t("Collapse", "收起"), size: 17, edge: 36, weight: .semibold) {
                        library.fullPlayer = false
                    }
                    .padding(.leading, 23).padding(.top, 43)
                }
                .overlay(alignment: .top) {
                    Text(t("NOW PLAYING", "正在播放"))
                        .font(.system(size: 11, weight: .semibold)).tracking(t.isChinese ? 3 : 1.5)
                        .foregroundStyle(Color.ink.opacity(0.6)).padding(.top, 22)
                }
                .frame(width: geo.size.width, height: geo.size.height)
                .clipped()
            }
        }
    }
}

struct LyricsView: View {
    let expanded: Bool
    @Environment(Library.self) private var library
    @State private var selected = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        let player = library.player
        let t = library.t
        VStack(alignment: .leading, spacing: 0) {
            if !expanded, let song = player.song {
                HStack(spacing: 10) {
                    Cover(id: song.coverArt, size: 112, radius: 6).frame(width: 44, height: 44)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(song.title).font(.headline).foregroundStyle(Color.ink)
                        Text(song.byline).font(.callout).foregroundStyle(Color.muted)
                    }.lineLimit(1)
                    Spacer()
                }.padding(16)
            }
            if player.lyricsLoading {
                Loading().frame(maxHeight: .infinity)
            } else if let error = player.lyricsError {
                EmptyMessage(
                    icon: "quote.bubble", title: t.error(error), actionLabel: t("Retry", "重试"),
                    action: player.fetchLyrics
                )
                .frame(maxHeight: .infinity)
            } else if player.lyrics.isEmpty {
                EmptyMessage(
                    icon: "quote.bubble",
                    title: player.song == nil ? t("Not playing", "暂无播放") : t("No lyrics available", "暂无歌词")
                )
                .frame(maxHeight: .infinity)
            } else {
                if player.lyrics.count > 1 {
                    Picker(t("Lyrics", "歌词"), selection: $selected) {
                        ForEach(player.lyrics.indices, id: \.self) { i in
                            Text("\(i+1)  " + (player.lyrics[i].lang ?? t("Lyrics", "歌词"))).tag(i)
                        }
                    }.labelsHidden().pickerStyle(.segmented).padding(.horizontal, 16).padding(.bottom, 10)
                }
                let index = player.lyrics.indices.contains(selected) ? selected : 0
                lines(player.lyrics[index], player: player).id("\(player.song?.id ?? "")/\(index)")
            }
        }
        .onChange(of: player.queue.currentID) { _, _ in selected = 0 }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private func lines(_ lyric: Lyric, player: Player) -> some View {
        let current = lyric.active(at: player.elapsed)
        return GeometryReader { geo in
            ScrollViewReader { proxy in
                ScrollView {
                    VStack(alignment: .leading, spacing: expanded ? 24 : 18) {
                        ForEach(lyric.line.indices, id: \.self) { index in
                            let isCurrent = current == index
                            let line = lyric.line[index].value
                            let time = lyric.seconds(for: index)
                            Text(line.isEmpty ? "♪" : line)
                                .font(.system(size: expanded ? 24 : 16, weight: expanded ? .bold : .semibold))
                                .lineSpacing(4)
                                .foregroundStyle(isCurrent && !expanded ? Color.sun : Color.ink)
                                .opacity(isCurrent || !lyric.timed ? 1 : (expanded ? 0.44 : 0.6))
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .fixedSize(horizontal: false, vertical: true)
                                .contentShape(Rectangle())
                                .onTapGesture { if let time { player.seek(to: time) } }
                                .help(time.map(clockText) ?? "")
                                .id(index)
                        }
                    }
                    .padding(.horizontal, expanded ? 10 : 18)
                    .padding(.vertical, lyric.timed ? geo.size.height * 0.4 : 22)
                }
                .scrollIndicators(.hidden)
                .mask(
                    LinearGradient(
                        stops: [
                            .init(color: .clear, location: 0), .init(color: .black, location: 0.1),
                            .init(color: .black, location: 0.9), .init(color: .clear, location: 1),
                        ],
                        startPoint: .top, endPoint: .bottom)
                )
                .onChange(of: current, initial: true) { old, new in
                    if let new {
                        withAnimation(old == nil || reduceMotion ? nil : .easeInOut(duration: 0.34)) {
                            proxy.scrollTo(new, anchor: .center)
                        }
                    }
                }
            }
        }
    }
}
