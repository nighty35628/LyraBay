import CryptoKit
import Foundation

package enum ServiceError: Error, Sendable, Equatable {
    case invalidAddress, missingCredentials, unexpectedReply, invalidLogin, unsupported, noAccess
    case http(Int)
    case server(Int)
    case offline, timedOut, connection, tls
    case keychain(Int32)
    case playback
}

private struct Response: Decodable {
    let body: Payload
    enum CodingKeys: String, CodingKey { case body = "subsonic-response" }

    struct Payload: Decodable {
        struct Failure: Decodable { let code: Int }
        struct AllArtists: Decodable { let index: [CollectionResult]? }
        struct AllPlaylists: Decodable { let playlist: [Playlist]? }
        struct LyricsList: Decodable { let structuredLyrics: [Lyric]? }
        struct LegacyLyrics: Decodable { let value: String? }

        let status: String
        let error: Failure?
        let serverVersion: String?
        let version: String?
        let albumList2: CollectionResult?
        let searchResult3: CollectionResult?
        let starred2: CollectionResult?
        let randomSongs: CollectionResult?
        let artists: AllArtists?
        let artist: Artist?
        let album: Album?
        let playlists: AllPlaylists?
        let playlist: Playlist?
        let lyricsList: LyricsList?
        let lyrics: LegacyLyrics?
    }
}

// Authenticated API requests should only go to the configured endpoint.
private final class NoRedirect: NSObject, URLSessionTaskDelegate, Sendable {
    func urlSession(
        _ session: URLSession, task: URLSessionTask,
        willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
        completionHandler: @escaping @Sendable (URLRequest?) -> Void
    ) {
        completionHandler(nil)
    }
}

package struct Service: Sendable {
    package let account: Account
    package let id = UUID()
    private let session: URLSession

    package init(_ account: Account, session: URLSession? = nil) {
        self.account = account
        if let session {
            self.session = session
        } else {
            let config = URLSessionConfiguration.ephemeral
            config.urlCache = nil
            config.urlCredentialStorage = nil
            config.httpCookieStorage = nil
            config.timeoutIntervalForRequest = 18
            config.timeoutIntervalForResource = 60
            config.httpMaximumConnectionsPerHost = 6
            self.session = URLSession(configuration: config, delegate: NoRedirect(), delegateQueue: nil)
        }
    }

    package func cancel() { session.invalidateAndCancel() }

    // The legacy Subsonic protocol defines this digest as MD5(UTF8(password + salt)).
    package static func token(password: String, salt: String) -> String {
        Insecure.MD5.hash(data: Data((password + salt).utf8)).map { String(format: "%02x", $0) }.joined()
    }

    package func url(_ method: String, _ parameters: [(String, String)] = []) throws -> URL {
        let base = account.server.appendingPathComponent("rest").appendingPathComponent(method + ".view")
        guard var c = URLComponents(url: base, resolvingAgainstBaseURL: false) else {
            throw ServiceError.invalidAddress
        }
        let salt = UUID().uuidString.replacingOccurrences(of: "-", with: "")
        let auth = [
            ("u", account.user), ("s", salt), ("t", Self.token(password: account.password, salt: salt)),
            ("v", "1.16.1"), ("c", "LyraBay"), ("f", "json"),
        ]
        c.queryItems = (auth + parameters).map { URLQueryItem(name: $0.0, value: $0.1) }
        c.percentEncodedQuery = c.percentEncodedQuery?.replacingOccurrences(of: "+", with: "%2B")
        guard let url = c.url else { throw ServiceError.invalidAddress }
        return url
    }

    private func data(_ method: String, _ parameters: [(String, String)]) async throws -> Data {
        try Task.checkCancellation()
        let url = try url(method, parameters)
        do {
            let (data, response) = try await session.data(from: url)
            try Task.checkCancellation()
            guard let http = response as? HTTPURLResponse else { throw ServiceError.unexpectedReply }
            switch http.statusCode {
            case 200..<300: return data
            case 401: throw ServiceError.invalidLogin
            case 403: throw ServiceError.noAccess
            default: throw ServiceError.http(http.statusCode)
            }
        } catch let error as URLError {
            switch error.code {
            case .cancelled: throw CancellationError()
            case .notConnectedToInternet, .networkConnectionLost: throw ServiceError.offline
            case .timedOut: throw ServiceError.timedOut
            case .secureConnectionFailed, .serverCertificateHasBadDate, .serverCertificateUntrusted,
                .serverCertificateHasUnknownRoot, .serverCertificateNotYetValid:
                throw ServiceError.tls
            default: throw ServiceError.connection
            }
        }
    }

    private func request(_ method: String, _ parameters: [(String, String)] = []) async throws -> Response.Payload
    {
        let bytes = try await data(method, parameters)
        guard let decoded = try? JSONDecoder().decode(Response.self, from: bytes) else {
            throw ServiceError.unexpectedReply
        }
        let body = decoded.body
        guard body.status == "ok" else {
            switch body.error?.code {
            case 40, 41, 42, 43, 44: throw ServiceError.invalidLogin
            case 50: throw ServiceError.noAccess
            case 20, 30: throw ServiceError.unsupported
            default: throw ServiceError.server(body.error?.code ?? 0)
            }
        }
        return body
    }

    @discardableResult
    package func ping() async throws -> String {
        let result = try await request("ping")
        return result.serverVersion?.components(separatedBy: " ").first ?? result.version ?? ""
    }

    package func albums(_ order: AlbumOrder, offset: Int = 0, size: Int = 60) async throws -> [Album] {
        try await request(
            "getAlbumList2",
            [
                ("type", order.rawValue), ("offset", String(offset)),
                ("size", String(size)),
            ]
        ).albumList2?.album ?? []
    }

    package func album(_ id: String) async throws -> Album {
        guard let result = try await request("getAlbum", [("id", id)]).album else {
            throw ServiceError.unexpectedReply
        }
        return result
    }

    package func artists() async throws -> [Artist] {
        try await request("getArtists").artists?.index?.flatMap { $0.artist ?? [] } ?? []
    }

    package func artist(_ id: String) async throws -> Artist {
        guard let result = try await request("getArtist", [("id", id)]).artist else {
            throw ServiceError.unexpectedReply
        }
        return result
    }

    package func search(_ query: String, offset: Int = 0, count: Int = 80, songsOnly: Bool = false) async throws
        -> CollectionResult
    {
        let others = songsOnly ? "0" : String(count)
        return try await request(
            "search3",
            [
                ("query", query), ("songCount", String(count)), ("songOffset", String(offset)),
                ("albumCount", others), ("albumOffset", String(offset)),
                ("artistCount", others), ("artistOffset", String(offset)),
            ]
        ).searchResult3 ?? CollectionResult()
    }

    package func mix(size: Int = 40) async throws -> [Song] {
        try await request("getRandomSongs", [("size", String(size))]).randomSongs?.song ?? []
    }

    package func favorites() async throws -> CollectionResult {
        try await request("getStarred2").starred2 ?? CollectionResult()
    }

    package func setStar(_ id: String, kind: StarKind, on: Bool) async throws {
        _ = try await request(on ? "star" : "unstar", [(kind.rawValue, id)])
    }

    package func playlists() async throws -> [Playlist] {
        try await request("getPlaylists").playlists?.playlist ?? []
    }

    package func playlist(_ id: String) async throws -> Playlist {
        guard let result = try await request("getPlaylist", [("id", id)]).playlist else {
            throw ServiceError.unexpectedReply
        }
        return result
    }

    package func createPlaylist(_ name: String, song: String?) async throws {
        var parameters = [("name", name)]
        if let song { parameters.append(("songId", song)) }
        _ = try await request("createPlaylist", parameters)
    }

    package func add(_ song: String, to playlist: String) async throws {
        _ = try await request("updatePlaylist", [("playlistId", playlist), ("songIdToAdd", song)])
    }

    package func lyrics(_ song: Song) async throws -> [Lyric] {
        do {
            let list = try await request("getLyricsBySongId", [("id", song.id)]).lyricsList?.structuredLyrics ?? []
            let valid = list.filter { $0.line.contains { !$0.value.isEmpty } }
            if !valid.isEmpty { return valid.filter(\.timed) + valid.filter { !$0.timed } }
        } catch ServiceError.server(_) {
        } catch ServiceError.http(404) {
        } catch ServiceError.unsupported {}
        let plain = try await request("getLyrics", [("artist", song.artist ?? ""), ("title", song.title)]).lyrics?
            .value
        guard let plain = plain?.nonempty else { return [] }
        return [
            Lyric(
                lang: nil, synced: false, offset: nil,
                line: plain.components(separatedBy: .newlines).map { Lyric.Line(start: nil, value: $0) })
        ]
    }

    package func scrobble(_ id: String, submit: Bool) async throws {
        _ = try await request("scrobble", [("id", id), ("submission", String(submit))])
    }

    package func artwork(_ id: String, size: Int) async throws -> Data {
        try await data("getCoverArt", [("id", id), ("size", String(size))])
    }

    package func stream(_ song: Song, mp3: Bool, offset: Int = 0) throws -> URL {
        var parameters = [("id", song.id), ("format", mp3 ? "mp3" : "raw")]
        if mp3 && offset > 0 { parameters.append(("timeOffset", String(offset))) }
        return try url("stream", parameters)
    }
}
