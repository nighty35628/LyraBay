import Foundation
import HarborKit

/// Exercises the same request builder and response decoder as production without a network.
private final class FixtureTransport: URLProtocol, @unchecked Sendable {
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func stopLoading() {}
    override func startLoading() {
        guard let url = request.url, let client else { return }
        let fields = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
        func value(_ key: String) -> String? { fields.first { $0.name == key }?.value }
        guard let salt = value("s"), !salt.isEmpty, value("t") == Service.token(password: "fixture", salt: salt),
            value("u") == "listener", value("f") == "json", value("p") == nil
        else {
            client.urlProtocol(self, didFailWithError: URLError(.badURL))
            return
        }
        let endpoint = url.deletingPathExtension().lastPathComponent
        let payload: String
        var code = 200
        switch endpoint {
        case "ping": payload = #""status":"ok","version":"1.16.1","serverVersion":"0.62.0 (fixture)""#
        case "getAlbumList2" where value("offset") == "20" && value("size") == "7" && value("type") == "newest":
            payload = #""status":"ok","albumList2":{"album":[{"id":"a1","name":"A"}]}"#
        case "getArtists":
            payload =
                #""status":"ok","artists":{"index":[{"artist":[{"id":"ar1","name":"A"}]},{"artist":[{"id":"ar2","name":"B"}]}]}"#
        case "getAlbum" where value("id") == "invalid":
            payload = #""status":"failed","error":{"code":40,"message":"not for display"}"#
        case "getAlbum" where value("id") == "forbidden":
            code = 403
            payload = ""
        case "getAlbum" where value("id") == "bad":
            payload = "not JSON"
        case "getAlbum" where value("id") == "empty":
            payload = #""status":"ok","album":{"id":"empty","name":"An empty album"}"#
        case "getPlaylist":
            payload =
                #""status":"ok","playlist":{"id":"p1","name":"Duplicates","entry":[{"id":"s1","title":"I"},{"id":"s1","title":"I"}]}"#
        case "search3"
        where value("query") == "A + B" && value("artistCount") == "0" && value("albumCount") == "0":
            payload =
                #""status":"ok","searchResult3":{"song":[{"id":"s1","title":"I","displayArtist":"Duet","duration":93.2,"suffix":"ogg"}]}"#
        case "getLyricsBySongId": payload = #""status":"ok","lyricsList":{}"#
        case "getLyrics": payload = #""status":"ok","lyrics":{"value":"Line one\nLine two"}"#
        case "star" where value("albumId") == "album", "unstar" where value("id") == "song",
            "updatePlaylist" where value("playlistId") == "list" && value("songIdToAdd") == "s1",
            "createPlaylist" where value("name") == "A + B" && value("songId") == "s1",
            "scrobble" where value("submission") == "false" && value("id") == "s1":
            payload = #""status":"ok""#
        case "getStarred2": payload = #""status":"ok","starred2":{}"#
        case "getCoverArt":
            code = 404
            payload = ""
        default: payload = #""status":"failed","error":{"code":70}"#
        }
        let response = HTTPURLResponse(
            url: url, statusCode: code, httpVersion: "HTTP/1.1",
            headerFields: ["Content-Type": "application/json"])!
        client.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client.urlProtocol(self, didLoad: Data("{\"subsonic-response\":{\(payload)}}".utf8))
        client.urlProtocolDidFinishLoading(self)
    }
}

extension Checks {
    static func fixtureChecks() async throws {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [FixtureTransport.self]
        let account = try Account(address: "https://music.example.org/base", user: "listener", password: "fixture")
        let client = Service(account, session: URLSession(configuration: configuration))
        defer { client.cancel() }
        let version = try await client.ping()
        try expect(version == "0.62.0", "server version")
        let albums = try await client.albums(.newest, offset: 20, size: 7)
        try expect(albums.first?.id == "a1", "album list parameters")
        let artists = try await client.artists()
        try expect(artists.map(\.id) == ["ar1", "ar2"], "artist index")
        let empty = try await client.album("empty")
        try expect(empty.song == nil, "album with missing track list")
        let list = try await client.playlist("p1")
        try expect(list.entry?.count == 2, "playlist duplicates")
        let results = try await client.search("A + B", songsOnly: true)
        guard let first = results.song?.first else { throw Failure("search results") }
        try expect(first.byline == "Duet" && first.duration == 93.2, "song payload")
        let url = try client.stream(first, mp3: true, offset: 45)
        try expect(
            url.query?.contains("timeOffset=45") == true && url.query?.contains("format=mp3") == true,
            "transcoded seek")
        try expect(
            client.stream(first, mp3: false, offset: 45).query?.contains("timeOffset") == false, "raw seeking")
        let legacy = try await client.lyrics(first)
        try expect(
            legacy.first?.line.last?.value == "Line two" && legacy.first?.timed == false, "plain lyrics fallback")
        let favorites = try await client.favorites()
        try expect(favorites.isEmpty, "empty favorites")
        try await client.setStar("album", kind: .album, on: true)
        try await client.setStar("song", kind: .song, on: false)
        try await client.createPlaylist("A + B", song: "s1")
        try await client.add("s1", to: "list")
        try await client.scrobble("s1", submit: false)
        for (id, expected) in [
            ("invalid", ServiceError.invalidLogin), ("forbidden", .noAccess), ("bad", .unexpectedReply),
            ("gone", .server(70)),
        ] {
            do {
                _ = try await client.album(id)
                throw Failure("missed API error")
            } catch let actual as ServiceError { try expect(actual == expected, "error classification") }
        }
        do {
            _ = try await client.artwork("gone", size: 256)
            throw Failure("missed HTTP error")
        } catch ServiceError.http(404) {}
        print("PASS  offline API fixtures, pagination, mutations, stream URLs and error handling")
    }
}
