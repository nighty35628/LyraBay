import Foundation

package enum RepeatMode: String, Codable, CaseIterable, Sendable {
    case off, all, one
    package var next: Self {
        switch self {
        case .off: .all
        case .all: .one
        case .one: .off
        }
    }
}

/// Each occurrence has its own identity, even in a playlist with duplicate tracks.
package struct PlayQueue: Codable, Sendable {
    package struct Entry: Identifiable, Codable, Equatable, Sendable {
        package let id: UUID
        package let song: Song
        init(_ song: Song) {
            self.song = song
            id = UUID()
        }
    }

    package private(set) var items: [Entry] = []
    package private(set) var currentID: UUID?
    package var repeatMode: RepeatMode = .off
    private var linearOrder: [UUID]?

    package init() {}
    package var index: Int? { items.firstIndex { $0.id == currentID } }
    package var current: Song? { index.map { items[$0].song } }
    package var shuffled: Bool { linearOrder != nil }
    package var hasNext: Bool {
        guard let i = index else { return false }
        return i + 1 < items.count || repeatMode == .all
    }

    package mutating func replace(_ songs: [Song], at start: Int = 0, shuffle: Bool = false) {
        guard songs.indices.contains(start) else { return }
        items = songs.map(Entry.init)
        currentID = items[start].id
        linearOrder = nil
        if shuffle {
            linearOrder = items.map(\.id)
            items.shuffle()
            currentID = items.first?.id
        }
    }

    package mutating func select(_ id: UUID) {
        if items.contains(where: { $0.id == id }) { currentID = id }
    }

    package mutating func append(_ songs: [Song], next: Bool = false) {
        guard !songs.isEmpty else { return }
        guard let i = index else {
            replace(songs)
            return
        }
        let newEntries = songs.map(Entry.init)
        items.insert(contentsOf: newEntries, at: next ? i + 1 : items.endIndex)
        if let currentID, let original = linearOrder?.firstIndex(of: currentID) {
            let position = next ? original + 1 : (linearOrder?.count ?? 0)
            linearOrder?.insert(contentsOf: newEntries.map(\.id), at: position)
        }
    }

    package mutating func toggleShuffle() {
        guard let currentID else { return }
        if let order = linearOrder {
            let entries = Dictionary(uniqueKeysWithValues: items.map { ($0.id, $0) })
            items = order.compactMap { entries[$0] }
            linearOrder = nil
        } else if let i = index {
            linearOrder = items.map(\.id)
            // Keep the current song at the head. Everything else can play once.
            let now = items.remove(at: i)
            items.shuffle()
            items.insert(now, at: 0)
            self.currentID = currentID
        }
    }

    package mutating func remove(_ id: UUID) {
        guard let i = items.firstIndex(where: { $0.id == id }) else { return }
        items.remove(at: i)
        linearOrder?.removeAll { $0 == id }
        if id == currentID { currentID = items.indices.contains(i) ? items[i].id : items.last?.id }
        if items.isEmpty { linearOrder = nil }
    }

    package mutating func move(_ id: UUID, by distance: Int) {
        guard let i = items.firstIndex(where: { $0.id == id }), items.indices.contains(i + distance) else {
            return
        }
        let entry = items.remove(at: i)
        items.insert(entry, at: i + distance)
    }

    package mutating func keepCurrent() {
        if let i = index { items = [items[i]] }
        linearOrder = nil
    }

    @discardableResult
    package mutating func advance(automatic: Bool = false) -> Bool {
        guard let i = index else { return false }
        if automatic && repeatMode == .one { return true }
        if i + 1 < items.count {
            currentID = items[i + 1].id
            return true
        }
        if repeatMode == .all {
            currentID = items.first?.id
            return true
        }
        return false
    }

    @discardableResult
    package mutating func previous() -> Bool {
        guard let i = index else { return false }
        if i > 0 {
            currentID = items[i - 1].id
            return true
        }
        if repeatMode == .all {
            currentID = items.last?.id
            return true
        }
        return false
    }
}

package struct ListeningState: Codable, Sendable {
    package var queue = PlayQueue()
    package var seconds: Double = 0
    package var recent: [Song] = []
    package init() {}
    package mutating func record(_ song: Song) {
        recent.removeAll { $0.id == song.id }
        recent.insert(song, at: 0)
        if recent.count > 100 { recent.removeLast(recent.count - 100) }
    }
}

/// Measure audio actually heard. A seek must not submit a play.
package struct PlayMeter: Sendable {
    private var listened: Double = 0
    private var submitted = false
    package init() {}
    package mutating func shouldSubmit(delta: Double, duration: Double) -> Bool {
        guard !submitted, duration.isFinite, duration > 0, delta > 0, delta <= 1.5 else { return false }
        listened += delta
        if listened >= min(240, duration / 2) {
            submitted = true
            return true
        }
        return false
    }
}

/// Reorder a random sample from the server without leaking tracks to a discovery service.
/// Make room for unfamiliar songs first and space out repeat artists where possible.
package enum LibraryMix {
    package static func sequence(_ sample: [Song], recent: [Song], startingWith seed: Song? = nil) -> [Song] {
        var candidates: [Song] = []
        var seen = Set<String>()
        if let seed { seen.insert(seed.id) }
        for song in sample where seen.insert(song.id).inserted { candidates.append(song) }
        let played = Set(recent.prefix(30).map(\.id))
        var result: [Song] = seed.map { [$0] } ?? []
        func artist(_ song: Song) -> String { song.artistId?.nonempty ?? song.byline.lowercased() }
        while !candidates.isEmpty {
            let last = result.last.map(artist)
            let older = Set(result.suffix(4).map(artist))
            func score(_ track: Song) -> Int {
                let key = artist(track)
                return (key == last ? 4 : 0) + (played.contains(track.id) ? 2 : 0) + (older.contains(key) ? 1 : 0)
            }
            var best = 0
            var penalty = score(candidates[0])
            for i in candidates.indices.dropFirst() {
                if penalty == 0 { break }
                let next = score(candidates[i])
                if next < penalty {
                    best = i
                    penalty = next
                }
            }
            result.append(candidates.remove(at: best))
        }
        return result
    }
}
