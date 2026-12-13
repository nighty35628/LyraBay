import Foundation

package struct Account: Codable, Equatable, Sendable {
    package let server: URL
    package let user: String
    package let password: String

    package init(address: String, user: String, password: String) throws {
        self.server = try Self.normalize(address)
        self.user = user.trimmingCharacters(in: .whitespacesAndNewlines)
        self.password = password
        guard !self.user.isEmpty, !password.isEmpty else { throw ServiceError.missingCredentials }
    }

    package static func normalize(_ input: String) throws -> URL {
        var string = input.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !string.isEmpty else { throw ServiceError.invalidAddress }
        if !string.contains("://") { string = "https://" + string }
        guard var c = URLComponents(string: string),
            let scheme = c.scheme?.lowercased(), ["https", "http"].contains(scheme),
            let host = c.host, !host.isEmpty, !host.contains(where: \.isWhitespace),
            c.user == nil, c.password == nil, c.query == nil, c.fragment == nil,
            (1...65535).contains(c.port ?? 443)
        else { throw ServiceError.invalidAddress }
        c.scheme = scheme
        while c.percentEncodedPath.hasSuffix("/") { c.percentEncodedPath.removeLast() }
        if c.percentEncodedPath.hasSuffix("/rest") { c.percentEncodedPath.removeLast(5) }
        guard let url = c.url else { throw ServiceError.invalidAddress }
        return url
    }
}

package struct Song: Identifiable, Codable, Hashable, Sendable {
    package let id: String
    package let title: String
    package let album: String?
    package let albumId: String?
    package let artist: String?
    package let displayArtist: String?
    package let artistId: String?
    package let coverArt: String?
    package let duration: Double?
    package let track: Int?
    package let discNumber: Int?
    package let year: Int?
    package let suffix: String?
    package let bitRate: Int?
    package let samplingRate: Int?
    package let bitDepth: Int?
    package let starred: String?

    package var byline: String { displayArtist?.nonempty ?? artist?.nonempty ?? "—" }
    package var format: String { (suffix ?? "").uppercased() }
    package var details: String {
        var parts = [format]
        if let bitDepth, bitDepth > 0 { parts.append("\(bitDepth) bit") }
        if let samplingRate, samplingRate > 0 {
            parts.append(String(format: "%g kHz", Double(samplingRate) / 1000))
        }
        if let bitRate, bitRate > 0 { parts.append("\(bitRate) kbps") }
        return parts.filter { !$0.isEmpty }.joined(separator: " · ")
    }
    package var needsTranscoding: Bool {
        !["MP3", "M4A", "MP4", "ALAC", "FLAC", "AAC", "WAV", "AIF", "AIFF", "CAF", ""].contains(format)
    }
}

package struct Album: Identifiable, Codable, Hashable, Sendable {
    package let id: String
    package let name: String
    package let artist: String?
    package let displayArtist: String?
    package let artistId: String?
    package let coverArt: String?
    package let year: Int?
    package let songCount: Int?
    package let duration: Double?
    package let starred: String?
    package let song: [Song]?
    package var byline: String { displayArtist?.nonempty ?? artist?.nonempty ?? "—" }
}

package struct Artist: Identifiable, Codable, Hashable, Sendable {
    package let id: String
    package let name: String
    package let albumCount: Int?
    package let coverArt: String?
    package let album: [Album]?
    package let starred: String?
}

package struct Playlist: Identifiable, Codable, Hashable, Sendable {
    package let id: String
    package let name: String
    package let coverArt: String?
    package let songCount: Int?
    package let duration: Double?
    package let owner: String?
    package let entry: [Song]?
}

extension String {
    package var nonempty: String? { isEmpty ? nil : self }
}

package enum AlbumOrder: String, CaseIterable, Sendable {
    case newest, recent, frequent, alphabeticalByName, alphabeticalByArtist, random
}

package enum StarKind: String, Sendable {
    case song = "id"
    case album = "albumId"
    case artist = "artistId"
}

package struct CollectionResult: Decodable, Sendable {
    package var song: [Song]?
    package var album: [Album]?
    package var artist: [Artist]?

    package init(song: [Song]? = nil, album: [Album]? = nil, artist: [Artist]? = nil) {
        self.song = song
        self.album = album
        self.artist = artist
    }
    package var isEmpty: Bool {
        (song ?? []).isEmpty && (album ?? []).isEmpty && (artist ?? []).isEmpty
    }
}

package struct Lyric: Decodable, Sendable, Equatable {
    package struct Line: Decodable, Sendable, Equatable {
        package let start: Int?
        package let value: String
    }
    package let lang: String?
    package let synced: Bool?
    package let offset: Int?
    package let line: [Line]
    package var timed: Bool { synced != false && line.contains { $0.start != nil } }

    package func seconds(for index: Int) -> Double? {
        guard timed, line.indices.contains(index), let time = line[index].start else { return nil }
        return max(0, (Double(time) - Double(offset ?? 0)) / 1000)
    }

    package func active(at elapsed: Double) -> Int? {
        guard timed, elapsed.isFinite else { return nil }
        let target = elapsed * 1000 + Double(offset ?? 0)
        return line.lastIndex { item in
            guard let start = item.start else { return false }
            return Double(start) <= target
        }
    }
}

package func clockText(_ seconds: Double) -> String {
    guard seconds.isFinite, seconds >= 0, seconds < Double(Int.max) else { return "0:00" }
    let n = Int(seconds)
    if n >= 3600 { return String(format: "%d:%02d:%02d", n / 3600, n / 60 % 60, n % 60) }
    return String(format: "%d:%02d", n / 60, n % 60)
}
