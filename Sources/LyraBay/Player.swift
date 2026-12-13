import AVFoundation
import Foundation
import MediaPlayer
import Observation

#if os(macOS)
    import AppKit
#else
    import UIKit
#endif
#if SWIFT_PACKAGE
    import HarborKit
#endif

@MainActor @Observable
final class Player {
    enum Phase: String { case idle, loading, playing, paused, failed }
    private(set) var revision = 0
    private(set) var queue = PlayQueue() { didSet { revision &+= 1 } }
    private(set) var recent: [Song] = [] { didSet { revision &+= 1 } }
    private(set) var phase = Phase.idle
    private(set) var elapsed: Double = 0
    private(set) var duration: Double = 0
    private(set) var transcoding = false
    var reportPlays = UserDefaults.standard.bool(forKey: "reportPlays") {
        didSet { UserDefaults.standard.set(reportPlays, forKey: "reportPlays") }
    }
    var preferMP3 = UserDefaults.standard.bool(forKey: "preferMP3") {
        didSet { UserDefaults.standard.set(preferMP3, forKey: "preferMP3") }
    }
    var volume: Double = (UserDefaults.standard.object(forKey: "volume") as? Double) ?? 0.68 {
        didSet {
            av.volume = Float(volume)
            UserDefaults.standard.set(volume, forKey: "volume")
        }
    }

    var song: Song? { queue.current }
    var active: Bool { phase == .playing || phase == .loading }
    var played: Bool { phase == .playing }

    @ObservationIgnored private let av = AVPlayer()
    var outputPlayer: AVPlayer { av }
    @ObservationIgnored private var service: Service?
    @ObservationIgnored private var file: SessionFile?
    @ObservationIgnored private var meter = PlayMeter()
    @ObservationIgnored private var hasStarted = false
    @ObservationIgnored private var didEnd: NSObjectProtocol?
    @ObservationIgnored private var didFail: NSObjectProtocol?
    @ObservationIgnored private var ticker: Task<Void, Never>?
    @ObservationIgnored private var artTask: Task<Void, Never>?
    @ObservationIgnored private var art: MPMediaItemArtwork?
    @ObservationIgnored private var generation = UUID()
    @ObservationIgnored private var baseTime: Double = 0
    @ObservationIgnored private var pendingSeek: Double?
    @ObservationIgnored private var seekVersion: Int = 0
    @ObservationIgnored private var seeking = false
    @ObservationIgnored private var lastProgress = Date()
    @ObservationIgnored private var lastSave = Date()
    @ObservationIgnored private var controlsEnabled = false
    @ObservationIgnored private var lastTick: Double?
    @ObservationIgnored private var previousVolume = 0.68

    init(muted: Bool = false) {
        av.isMuted = muted
        av.volume = Float(volume)
        av.actionAtItemEnd = .pause
        av.automaticallyWaitsToMinimizeStalling = true
        #if os(iOS)
            av.allowsExternalPlayback = true
            monitorAudioSession()
        #endif
    }
    #if os(iOS)
        @ObservationIgnored private var interruptions: NSObjectProtocol?
        @ObservationIgnored private var routes: NSObjectProtocol?
        @ObservationIgnored private var interrupted = false
        private func monitorAudioSession() {
            let session = AVAudioSession.sharedInstance()
            try? session.setCategory(.playback, mode: .default, options: [])
            interruptions = NotificationCenter.default.addObserver(
                forName: AVAudioSession.interruptionNotification, object: session, queue: .main
            ) { [weak self] note in
                let type = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
                let options = note.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0
                Task { @MainActor in
                    guard let self else { return }
                    if type == AVAudioSession.InterruptionType.began.rawValue {
                        self.interrupted = self.active
                        self.pause()
                    } else if self.interrupted {
                        self.interrupted = false
                        if AVAudioSession.InterruptionOptions(rawValue: options).contains(.shouldResume) {
                            self.resume()
                        }
                    }
                }
            }
            routes = NotificationCenter.default.addObserver(
                forName: AVAudioSession.routeChangeNotification, object: session, queue: .main
            ) { [weak self] note in
                guard let value = note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
                    value == AVAudioSession.RouteChangeReason.oldDeviceUnavailable.rawValue
                else { return }
                Task { @MainActor in self?.pause() }
            }
        }
    #endif

    func connect(_ client: Service, persist: Bool = true) {
        reset()
        service = client
        file = persist ? SessionFile(client.account) : nil
        if let state = file?.load() {
            queue = state.queue
            recent = state.recent
            if let song {
                elapsed = state.seconds
                duration = song.duration ?? 0
                if duration > 0 && elapsed >= duration - 0.5 { elapsed = 0 }
                transcoding = preferMP3 || song.needsTranscoding
                phase = .paused
            }
        }
    }

    func reset(erase: Bool = false) {
        stopItem()
        if erase { file?.erase() } else { save(flush: true) }
        file = nil
        service = nil
        queue = PlayQueue()
        recent = []
        elapsed = 0
        duration = 0
        phase = .idle
        art = nil
        artTask?.cancel()
        hasStarted = false
        clearMediaInfo()
    }

    func save(flush: Bool = false) {
        var state = ListeningState()
        state.queue = queue
        state.seconds = elapsed
        state.recent = recent
        file?.save(state, flush: flush)
        lastSave = Date()
    }

    func play(_ songs: [Song], at index: Int = 0, shuffle: Bool = false) {
        guard songs.indices.contains(index) else { return }
        queue.replace(songs, at: index, shuffle: shuffle)
        start()
    }

    func enqueue(_ songs: [Song], next: Bool = false) {
        guard !songs.isEmpty else { return }
        let empty = queue.currentID == nil
        queue.append(songs, next: next)
        if empty {
            phase = .paused
            duration = song?.duration ?? 0
            transcoding = preferMP3 || (song?.needsTranscoding ?? false)
        }
        save()
    }

    func playItem(_ id: UUID) {
        if queue.currentID == id {
            toggle()
            return
        }
        queue.select(id)
        start()
    }

    func remove(_ id: UUID) {
        let current = queue.currentID == id
        let resume = active
        queue.remove(id)
        if current {
            if resume && song != nil {
                start()
                return
            }
            stopItem()
            clearMediaInfo()
            hasStarted = false
            artTask?.cancel()
            art = nil
            phase = song == nil ? .idle : .paused
            elapsed = 0
            duration = song?.duration ?? 0
            transcoding = preferMP3 || (song?.needsTranscoding ?? false)
        }
        save()
    }

    func move(_ id: UUID, by step: Int) {
        queue.move(id, by: step)
        save()
    }
    func clearUpcoming() {
        queue.keepCurrent()
        save()
    }
    func shuffle() {
        queue.toggleShuffle()
        save()
    }
    func cycleRepeat() {
        queue.repeatMode = queue.repeatMode.next
        save()
    }
    func clearHistory() {
        recent = []
        save()
    }

    func toggle() { active ? pause() : resume() }

    func pause() {
        guard active else { return }
        av.pause()
        ticker?.cancel()
        phase = .paused
        lastTick = nil
        publish()
        save()
    }

    func resume() {
        guard !active, song != nil else { return }
        #if os(iOS)
            try? AVAudioSession.sharedInstance().setActive(true)
        #endif
        if av.currentItem == nil || phase == .failed {
            start(at: elapsed)
        } else {
            phase = .loading
            lastProgress = Date()
            av.play()
            observeProgress()
        }
    }

    func next(automatic: Bool = false) {
        if queue.advance(automatic: automatic) {
            start()
        } else if automatic {
            stopItem()
            elapsed = 0
            phase = .paused
            publish()
            save()
        }
    }

    func previous() {
        if elapsed > 3 || !queue.previous() { seek(to: 0) } else { start() }
    }

    func mute() {
        if volume > 0 {
            previousVolume = volume
            volume = 0
        } else {
            volume = previousVolume
        }
    }

    private func stopItem() {
        generation = UUID()
        ticker?.cancel()
        if let didEnd { NotificationCenter.default.removeObserver(didEnd) }
        if let didFail { NotificationCenter.default.removeObserver(didFail) }
        didEnd = nil
        didFail = nil
        av.pause()
        av.replaceCurrentItem(with: nil)
        pendingSeek = nil
        seeking = false
        seekVersion += 1
        lastTick = nil
    }

    private func start(at seconds: Double = 0, retryMP3: Bool = false, autoplay: Bool = true) {
        guard let service, let song else { return }
        #if os(iOS)
            if autoplay { try? AVAudioSession.sharedInstance().setActive(true) }
        #endif
        if !controlsEnabled && !av.isMuted {
            installControls()
            controlsEnabled = true
        }
        stopItem()
        let token = generation
        transcoding = preferMP3 || retryMP3 || song.needsTranscoding
        // Live MP3 transcodes may have no byte ranges. Let Navidrome start them
        // at the requested timestamp, then translate the player clock back to song time.
        let useServerSeek = transcoding && song.format != "MP3"
        baseTime = useServerSeek ? min(Double(Int32.max), max(0, seconds.rounded(.down))) : 0
        guard let stream = try? service.stream(song, mp3: transcoding, offset: Int(baseTime)) else {
            phase = .failed
            return
        }
        let item = AVPlayerItem(url: stream)
        item.preferredForwardBufferDuration = 8
        elapsed = seconds
        duration = song.duration ?? 0
        phase = autoplay ? .loading : .paused
        if seconds > 0 && !useServerSeek { pendingSeek = seconds }
        if !retryMP3 {
            meter = PlayMeter()
            hasStarted = false
            art = nil
            loadArtwork()
        }
        didEnd = NotificationCenter.default.addObserver(
            forName: AVPlayerItem.didPlayToEndTimeNotification,
            object: item, queue: .main
        ) { [weak self] _ in
            Task { @MainActor in
                guard let self, self.generation == token else { return }
                self.finishItem()
            }
        }
        didFail = NotificationCenter.default.addObserver(
            forName: AVPlayerItem.failedToPlayToEndTimeNotification,
            object: item, queue: .main
        ) { [weak self] _ in
            Task { @MainActor in
                guard let self, self.generation == token else { return }
                self.fail()
            }
        }
        av.replaceCurrentItem(with: item)
        if autoplay && pendingSeek == nil { av.play() }
        lastProgress = Date()
        if autoplay { observeProgress() } else { publish() }
        save()
    }

    // Some remote FLACs without usable seek tables signal end-of-item at the
    // seek target. Recover the position via the server instead of skipping ahead.
    private func finishItem() {
        let end = av.currentTime().seconds
        let expected = av.currentItem?.duration.seconds ?? .nan
        if expected.isFinite, end.isFinite, expected - end > 3 {
            elapsed = max(elapsed, baseTime + end)
            fail()
        } else {
            next(automatic: true)
        }
    }

    private func fail() {
        if !transcoding && (active || phase == .paused) {
            start(at: elapsed, retryMP3: true, autoplay: active)
        } else {
            stopItem()
            phase = .failed
            publish()
        }
    }

    private func observeProgress() {
        ticker?.cancel()
        ticker = Task { [weak self] in
            while !Task.isCancelled {
                guard let self, self.active else { return }
                self.tick()
                try? await Task.sleep(for: .milliseconds(200))
            }
        }
    }

    private func tick() {
        guard let item = av.currentItem, let song else { return }
        if item.status == .failed || av.status == .failed || Date().timeIntervalSince(lastProgress) > 30 {
            fail()
            return
        }
        guard item.status == .readyToPlay, !seeking else { return }
        if item.duration.seconds.isFinite && item.duration.seconds > 0 {
            let measured = item.duration.seconds + baseTime
            if measured != duration { duration = measured }
        }
        if let pendingSeek {
            seek(to: pendingSeek)
            return
        }
        let time = av.currentTime().seconds + baseTime
        guard time.isFinite, time >= 0 else { return }
        let progressing = av.timeControlStatus == .playing
        if progressing {
            if phase != .playing {
                phase = .playing
                if !hasStarted {
                    hasStarted = true
                    var state = ListeningState()
                    state.recent = recent
                    state.record(song)
                    recent = state.recent
                    save()
                    if reportPlays, let service { Task { try? await service.scrobble(song.id, submit: false) } }
                }
                publish()
            }
            if let lastTick, meter.shouldSubmit(delta: time - lastTick, duration: duration), reportPlays,
                let service
            {
                Task { try? await service.scrobble(song.id, submit: true) }
            }
            if time != lastTick { lastProgress = Date() }
            lastTick = time
        } else {
            if phase != .loading {
                phase = .loading
                publish()
            }
            lastTick = nil
        }
        elapsed = time
        if Date().timeIntervalSince(lastSave) > 12 { save() }
    }

    func seek(to seconds: Double) {
        guard song != nil, seconds.isFinite else { return }
        let target = min(max(0, seconds), max(0, duration - 0.1))
        elapsed = target
        lastTick = nil
        lastProgress = Date()
        guard let item = av.currentItem else {
            save()
            return
        }
        if transcoding, song?.format != "MP3", target < baseTime || item.seekableTimeRanges.isEmpty {
            start(at: target, retryMP3: true, autoplay: active)
            return
        }
        guard item.status == .readyToPlay else {
            pendingSeek = target
            return
        }
        pendingSeek = nil
        seeking = true
        seekVersion += 1
        let version = seekVersion
        let stamp = CMTime(seconds: target - baseTime, preferredTimescale: 1000)
        let tolerance = CMTime(seconds: 0.08, preferredTimescale: 1000)
        av.seek(to: stamp, toleranceBefore: tolerance, toleranceAfter: tolerance) { [weak self] _ in
            Task { @MainActor in
                guard let self, self.seekVersion == version else { return }
                self.seeking = false
                if self.active { self.av.play() }
                self.publish()
                self.save()
            }
        }
    }

    private func loadArtwork() {
        artTask?.cancel()
        let id = song?.coverArt
        let source = service
        artTask = Task { [weak self] in
            guard let image = await ArtworkStore.shared.image(id, size: 768, from: source), !Task.isCancelled
            else { return }
            #if os(iOS)
                self?.art = MPMediaItemArtwork(boundsSize: image.size) { @Sendable _ in image }
            #else
                // MediaPlayer asks for the image on its own queue, outside the main actor.
                guard let cg = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else { return }
                let size = image.size
                self?.art = MPMediaItemArtwork(boundsSize: size) { @Sendable _ in
                    NSImage(cgImage: cg, size: size)
                }
            #endif
            self?.publish()
        }
    }

    private func clearMediaInfo() {
        guard controlsEnabled else { return }
        let center = MPNowPlayingInfoCenter.default()
        #if os(macOS)
            center.playbackState = .stopped
        #endif
        center.nowPlayingInfo = nil
    }

    private func publish() {
        guard let song, hasStarted, controlsEnabled else { return }
        let center = MPNowPlayingInfoCenter.default()
        var info: [String: Any] = [
            MPMediaItemPropertyTitle: song.title,
            MPMediaItemPropertyArtist: song.byline,
            MPMediaItemPropertyAlbumTitle: song.album ?? "",
            MPMediaItemPropertyPlaybackDuration: duration,
            MPNowPlayingInfoPropertyElapsedPlaybackTime: elapsed,
            MPNowPlayingInfoPropertyPlaybackRate: played ? 1.0 : 0.0,
        ]
        if let art { info[MPMediaItemPropertyArtwork] = art }
        center.nowPlayingInfo = info
        #if os(macOS)
            center.playbackState = played ? .playing : .paused
        #endif
    }

    private func installControls() {
        let commands = MPRemoteCommandCenter.shared()
        func bind(_ command: MPRemoteCommand, action: @escaping @MainActor @Sendable (Player) -> Void) {
            command.isEnabled = true
            command.addTarget { @Sendable [weak self] _ in
                Task { @MainActor in if let self { action(self) } }
                return .success
            }
        }
        bind(commands.playCommand) { $0.resume() }
        bind(commands.pauseCommand) { $0.pause() }
        bind(commands.togglePlayPauseCommand) { $0.toggle() }
        bind(commands.nextTrackCommand) { $0.next() }
        bind(commands.previousTrackCommand) { $0.previous() }
        commands.changePlaybackPositionCommand.isEnabled = true
        commands.changePlaybackPositionCommand.addTarget { @Sendable [weak self] event in
            guard let seek = event as? MPChangePlaybackPositionCommandEvent else { return .commandFailed }
            let position = seek.positionTime
            Task { @MainActor in self?.seek(to: position) }
            return .success
        }
    }
}
