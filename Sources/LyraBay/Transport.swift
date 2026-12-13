import AVKit
import HarborKit
import SwiftUI

struct TransportBar: View {
    @Environment(Library.self) private var library
    var body: some View {
        let player = library.player
        let t = library.t
        GeometryReader { geo in
            let center = min(492, geo.size.width * 0.404)
            let side = max(205, (geo.size.width - center) / 2 - 34)
            HStack(spacing: 0) {
                HStack(spacing: 12) {
                    if let song = player.song {
                        Button {
                            if player.phase == .failed { player.resume() } else { library.fullPlayer.toggle() }
                        } label: {
                            HStack(spacing: 12) {
                                Cover(id: song.coverArt, size: 112, radius: 7)
                                    .frame(width: 55, height: 55)
                                    .shadow(color: .black.opacity(0.1), radius: 3, y: 1)
                                VStack(alignment: .leading, spacing: 5) {
                                    Text(song.title).font(.system(size: 14, weight: .semibold)).foregroundStyle(
                                        Color.ink)
                                    if player.phase == .failed {
                                        Text(t("Playback failed · Retry", "播放失败 · 重试")).font(.system(size: 12))
                                            .foregroundStyle(Color.sun)
                                    } else {
                                        Text(song.byline).font(.system(size: 12)).foregroundStyle(Color.muted)
                                    }
                                }.lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
                            }.contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .contextMenu { SongMenu(song: song) }
                        .help(t("Show or hide Now Playing", "展开或收起播放页"))
                        SongHeart(song: song, alwaysVisible: true)
                    } else {
                        ZStack {
                            RoundedRectangle(cornerRadius: 7).fill(Color.soft)
                            Image(systemName: "music.note").font(.system(size: 21, weight: .medium))
                                .foregroundStyle(Color.muted)
                        }.frame(width: 54, height: 54)
                        VStack(alignment: .leading, spacing: 4) {
                            Text(t("Not playing", "暂无播放")).font(.system(size: 14, weight: .semibold))
                                .foregroundStyle(Color.ink)
                            Text(t("Play a song or start a mix", "选择歌曲，或点播放随心听")).font(.system(size: 12))
                                .foregroundStyle(Color.muted)
                        }.lineLimit(1)
                    }
                }.frame(width: side, alignment: .leading)
                Spacer(minLength: 5)
                VStack(spacing: 3) {
                    PlaybackButtons()
                    Timeline()
                }.frame(width: center)
                Spacer(minLength: 5)
                HStack(spacing: 4) {
                    AirPlayPicker(player: player.outputPlayer).frame(width: 29, height: 28).help("AirPlay")
                    IconButton(
                        player.volume == 0
                            ? "speaker.slash.fill"
                            : (player.volume < 0.45 ? "speaker.wave.1.fill" : "speaker.wave.2.fill"),
                        player.volume == 0 ? t("Unmute", "取消静音") : t("Mute", "静音"),
                        size: 14, edge: 25, tint: .muted
                    ) { player.mute() }
                    VolumeBar().frame(width: min(92, side - 163))
                    Hairline(vertical: true).frame(height: 20).padding(.horizontal, 6)
                    IconButton(
                        "quote.bubble", t("Lyrics", "歌词"), size: 16, edge: 31, tint: .muted,
                        active: library.panel == .lyrics
                    ) {
                        library.show(.lyrics)
                    }
                    IconButton(
                        "list.bullet", t("Queue", "播放队列"), size: 17, edge: 31, tint: .muted,
                        active: library.queueOpen
                    ) {
                        library.show(.queue)
                    }
                }.frame(width: side, alignment: .trailing)
            }.padding(.horizontal, 21).frame(maxWidth: .infinity, maxHeight: .infinity)
        }.frame(height: 87).background(Color.playerBar)
    }
}

struct PlaybackButtons: View {
    @Environment(Library.self) private var library
    @State private var hover = false
    var body: some View {
        let player = library.player
        let t = library.t
        HStack(spacing: 13) {
            IconButton(
                "shuffle", t("Shuffle", "随机播放"), size: 15, edge: 28, tint: .muted, active: player.queue.shuffled
            ) {
                player.shuffle()
            }.disabled(player.queue.items.count < 2)
            IconButton("backward.end.fill", t("Previous", "上一首"), size: 18, edge: 31, weight: .semibold) {
                player.previous()
            }
            .disabled(player.song == nil)
            Button {
                if player.song != nil {
                    player.toggle()
                } else if !library.mix.isEmpty {
                    player.play(library.mix)
                } else {
                    library.newMix(play: true)
                }
            } label: {
                ZStack {
                    Circle().fill(Color.ink)
                    if player.phase == .loading || (player.song == nil && library.mixLoading) {
                        ProgressView().controlSize(.small).colorScheme(.dark)
                    } else {
                        Image(
                            systemName: player.played
                                ? "pause.fill" : (player.phase == .failed ? "arrow.clockwise" : "play.fill")
                        )
                        .font(.system(size: 17, weight: .bold))
                        .foregroundStyle(Color.paper).offset(x: player.active || player.phase == .failed ? 0 : 1)
                    }
                }.frame(width: 39, height: 39).contentShape(Circle())
            }
            .buttonStyle(.plain).onHover { hover = $0 }
            .scaleEffect(hover ? 1.05 : 1)
            .animation(.easeOut(duration: 0.12), value: hover)
            .accessibilityLabel(player.active ? t("Pause", "暂停") : t("Play", "播放"))
            .help(player.active ? t("Pause (Space)", "暂停（空格）") : t("Play (Space)", "播放（空格）"))
            IconButton("forward.end.fill", t("Next", "下一首"), size: 18, edge: 31, weight: .semibold) {
                player.next()
            }
            .disabled(!player.queue.hasNext)
            IconButton(
                player.queue.repeatMode == .one ? "repeat.1" : "repeat",
                repeatTitle(player.queue.repeatMode, t), size: 15, edge: 28, tint: .muted,
                active: player.queue.repeatMode != .off
            ) {
                player.cycleRepeat()
            }.disabled(player.song == nil)
        }
    }
    private func repeatTitle(_ mode: RepeatMode, _ t: Language) -> String {
        switch mode {
        case .off: t("Repeat off", "顺序播放")
        case .all: t("Repeat all", "列表循环")
        case .one: t("Repeat one", "单曲循环")
        }
    }
}

struct Timeline: View {
    @Environment(Library.self) private var library
    @State private var preview: Double?
    var body: some View {
        let player = library.player
        let value = preview ?? player.elapsed
        HStack(spacing: 9) {
            Text(clockText(value)).frame(minWidth: 33, alignment: .trailing)
            ScrubBar(
                value: value, maximum: player.duration, tint: .sun, changing: { preview = $0 },
                commit: { seconds in
                    preview = nil
                    player.seek(to: seconds)
                }
            )
            .accessibilityLabel(library.t("Playback position", "播放进度"))
            .accessibilityValue(clockText(value))
            Text(clockText(player.duration)).frame(minWidth: 33, alignment: .leading)
        }
        .font(.system(size: 11, weight: .regular)).monospacedDigit().foregroundStyle(Color.muted)
    }
}

struct VolumeBar: View {
    @Environment(Library.self) private var library
    var body: some View {
        let player = library.player
        ScrubBar(
            value: player.volume, maximum: 1, tint: .muted,
            changing: { player.volume = $0 }, commit: { player.volume = $0 }
        )
        .accessibilityLabel(library.t("Volume", "音量"))
        .accessibilityValue("\(Int(player.volume*100))%")
    }
}

private struct ScrubBar: View {
    let value: Double
    let maximum: Double
    let tint: Color
    let changing: (Double) -> Void
    let commit: (Double) -> Void
    @State private var hovered = false
    @GestureState private var dragging = false

    var body: some View {
        GeometryReader { geo in
            let width = max(1, geo.size.width)
            let fraction = maximum > 0 ? min(1, max(0, value / maximum)) : 0
            let active = (hovered || dragging) && maximum > 0
            ZStack(alignment: .leading) {
                Capsule().fill(Color.primary.opacity(0.13)).frame(height: 4)
                Capsule().fill(tint).frame(width: width * fraction, height: 4)
                if active {
                    Circle().fill(tint).frame(width: 10, height: 10)
                        .shadow(color: .black.opacity(0.13), radius: 1, y: 1).offset(x: width * fraction - 5)
                }
            }
            .frame(height: 20).contentShape(Rectangle())
            .onHover { hovered = $0 }
            .gesture(
                DragGesture(minimumDistance: 0).updating($dragging) { _, dragging, _ in dragging = true }
                    .onChanged { if maximum > 0 { changing(maximum * min(1, max(0, $0.location.x / width))) } }
                    .onEnded { if maximum > 0 { commit(maximum * min(1, max(0, $0.location.x / width))) } })
        }
        .frame(height: 20)
        .accessibilityElement()
        .accessibilityAdjustableAction { direction in
            let step: Double = maximum > 1 ? 5 : 0.05
            commit(min(maximum, max(0, value + (direction == .increment ? step : -step))))
        }
    }
}

private struct AirPlayPicker: NSViewRepresentable {
    let player: AVPlayer
    func makeNSView(context: Context) -> AVRoutePickerView {
        let view = AVRoutePickerView()
        view.isRoutePickerButtonBordered = false
        view.player = player
        view.setRoutePickerButtonColor(.secondaryLabelColor, for: .normal)
        return view
    }
    func updateNSView(_ view: AVRoutePickerView, context: Context) { view.player = player }
}

struct MenuPlayer: View {
    @Environment(Library.self) private var library
    @Environment(\.openWindow) private var openWindow
    var body: some View {
        let t = library.t
        let player = library.player
        VStack(spacing: 13) {
            HStack(spacing: 13) {
                Cover(id: player.song?.coverArt, size: 112, radius: 8).frame(width: 51, height: 51)
                VStack(alignment: .leading, spacing: 4) {
                    Text(player.song?.title ?? "LyraBay").font(.headline)
                    Text(player.song?.byline ?? t("Not playing", "暂无播放")).foregroundStyle(Color.muted)
                }.lineLimit(1)
                Spacer(minLength: 0)
                if let song = player.song { SongHeart(song: song, alwaysVisible: true) }
            }
            if library.service != nil {
                Timeline()
                PlaybackButtons()
                HStack(spacing: 9) {
                    IconButton(player.volume == 0 ? "speaker.slash" : "speaker.wave.2", t("Mute", "静音"), edge: 23)
                    { player.mute() }
                    VolumeBar()
                    AirPlayPicker(player: player.outputPlayer).frame(width: 26, height: 26)
                }
            }
            Divider()
            HStack {
                Button(t("Open LyraBay", "打开 LyraBay")) {
                    openWindow(id: "main")
                    NSApplication.shared.activate(ignoringOtherApps: true)
                }
                Spacer()
                Button(t("Quit", "退出")) { NSApplication.shared.terminate(nil) }
            }.buttonStyle(.plain)
        }
        .foregroundStyle(Color.ink).padding(18).frame(width: 304).background(Color.playerBar)
    }
}
