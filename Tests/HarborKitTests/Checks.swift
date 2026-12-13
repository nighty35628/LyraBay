import Foundation
import HarborKit

struct Failure: Error, CustomStringConvertible {
    let description: String
    init(_ message: String) { description = message }
}

@main
struct Checks {
    static func main() async {
        do {
            try offline()
            try await fixtureChecks()
            if CommandLine.arguments.contains("--live") { try await integration() }
            print("All checks passed")
        } catch {
            print("Check failed:", error is Failure || error is ServiceError ? "\(error)" : "Unexpected error")
            exit(1)
        }
    }

    static func expect(_ value: @autoclosure () throws -> Bool, _ message: String) throws {
        guard try value() else { throw Failure(message) }
    }

    static func offline() throws {
        let account = try Account(address: " https://example.org/audio/rest/ ", user: "a+b", password: "test+密")
        let service = Service(account)
        defer { service.cancel() }
        try expect(account.server.absoluteString == "https://example.org/audio", "base path")
        try expect(Account.normalize("example.org").scheme == "https", "default TLS")
        for input in [
            "", "file:///music", "http://", "ftp://example.org", "https://user:pass@example.org",
            "https://example.org?q=x", "example.org:0", "https://example.org#part",
        ] {
            do {
                _ = try Account.normalize(input)
                throw Failure("accepted an invalid address")
            } catch ServiceError.invalidAddress {}
        }
        let url = try service.url("search3", [("query", "a+b & 你好")])
        try expect(url.path == "/audio/rest/search3.view", "proxy path")
        try expect(url.absoluteString.contains("a%2Bb%20%26"), "query escaping")
        try expect(
            !url.absoluteString.contains("test") && !url.absoluteString.contains("?p="), "password isolation")
        try expect(url != service.url("search3", [("query", "a+b & 你好")]), "salt reuse")
        try expect(
            Service.token(password: "ab", salt: "c") == "900150983cd24fb0d6963f7d28e17f72", "protocol digest")
        print("PASS  connection validation, escaping and authentication")
        let songs = try JSONDecoder().decode(
            [Song].self,
            from: Data(
                #"[{"id":"a","title":"One","suffix":"ogg"},{"id":"b","title":"Two","suffix":"flac"},{"id":"a","title":"One"}]"#
                    .utf8))
        try expect(songs[0].needsTranscoding && !songs[1].needsTranscoding, "codec choice")
        var q = PlayQueue()
        q.replace(songs, at: 1)
        let ids = q.items.map(\.id)
        try expect(Set(ids).count == 3, "distinct occurrences")
        q.toggleShuffle()
        try expect(q.index == 0 && q.currentID == ids[1], "shuffle anchor")
        q.append([songs[0]], next: true)
        let added = q.items[1].id
        q.remove(ids[0])
        q.toggleShuffle()
        try expect(q.items.map(\.id) == [ids[1], added, ids[2]], "restore order after editing")
        q.move(added, by: 1)
        try expect(q.items.last?.id == added, "move queue")
        q.repeatMode = .one
        try expect(q.advance(automatic: true) && q.currentID == ids[1], "repeat one")
        try expect(q.advance() && q.currentID == ids[2], "manual skip")
        q.select(added)
        try expect(!q.advance(), "stop at end")
        q.repeatMode = .all
        try expect(q.advance() && q.index == 0, "repeat all")
        try expect(q.previous() && q.currentID == added, "reverse wrap")
        q.remove(added)
        try expect(q.currentID == ids[2], "remove last item")
        q.keepCurrent()
        try expect(q.items.count == 1, "clear upcoming")
        q.remove(ids[2])
        try expect(q.current == nil && !q.shuffled, "empty queue")
        var state = ListeningState()
        state.queue.replace(songs, at: 2)
        state.record(songs[0])
        state.record(songs[1])
        state.record(songs[0])
        let saved = try JSONEncoder().encode(state)
        let restored = try JSONDecoder().decode(ListeningState.self, from: saved)
        try expect(restored.queue.index == 2 && restored.recent.map(\.id) == ["a", "b"], "session restore")
        let sample = try JSONDecoder().decode(
            [Song].self,
            from: Data(
                #"[{"id":"0","title":"A","artist":"A"},{"id":"1","title":"B","artist":"A"},{"id":"2","title":"C","artist":"B"},{"id":"3","title":"D","artist":"C"}]"#
                    .utf8))
        let mix = LibraryMix.sequence(sample + sample, recent: [sample[2]], startingWith: sample[0])
        try expect(
            mix.count == 4 && mix[0] == sample[0] && mix[1] == sample[3],
            "mix deduplication, artist spacing and history")
        try expect(LibraryMix.sequence([], recent: []).isEmpty, "empty library mix")
        print("PASS  local library mix")
        print("PASS  queue edits, shuffle, repeat and saved session")
        let lyric = try JSONDecoder().decode(
            Lyric.self,
            from: Data(
                #"{"synced":true,"offset":200,"line":[{"start":1000,"value":"A"},{"start":2000,"value":"B"}]}"#
                    .utf8))
        try expect(
            lyric.seconds(for: 0) == 0.8 && lyric.active(at: 0.799) == nil && lyric.active(at: 1.8) == 1,
            "synchronized lyrics")
        try expect(clockText(3659) == "1:00:59" && clockText(.nan) == "0:00", "duration")
        var meter = PlayMeter()
        try expect(!meter.shouldSubmit(delta: 60, duration: 4), "seek must not count")
        try expect(
            !meter.shouldSubmit(delta: 1, duration: 4) && meter.shouldSubmit(delta: 1, duration: 4),
            "play threshold")
        try expect(!meter.shouldSubmit(delta: 1, duration: 4), "repeat submission")
        print("PASS  timestamps, lyrics and play counting")
    }

    // Read only. No server URL, user input or media titles are printed.
    static func integration() async throws {
        guard let address = readLine(), let user = readLine(), let password = readLine() else {
            throw Failure("missing input")
        }
        let service = Service(try Account(address: address, user: user, password: password))
        defer { service.cancel() }
        try await service.ping()
        let albums = try await service.albums(.newest, size: 12)
        if let album = albums.first { _ = try await service.album(album.id) }
        let artists = try await service.artists()
        if let artist = artists.first { _ = try await service.artist(artist.id) }
        let songs = try await service.search("", count: 500, songsOnly: true).song ?? []
        _ = try await service.mix()
        _ = try await service.favorites()
        let playlists = try await service.playlists()
        if let playlist = playlists.first { _ = try await service.playlist(playlist.id) }
        if let first = songs.first {
            _ = try await service.search(first.title)
            let lyrics = try await service.lyrics(first)
            if let art = first.coverArt {
                let data = try await service.artwork(art, size: 320)
                try expect(!data.isEmpty, "empty image")
            }
            print("Live song sample:", songs.count, "lyric tracks:", lyrics.count)
        }
        print("PASS  live read-only library operations")
    }
}
