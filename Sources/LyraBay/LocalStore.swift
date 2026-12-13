import CryptoKit
import Foundation
import Security

#if SWIFT_PACKAGE
    import HarborKit
#endif

enum Vault {
    private static var identity: [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "io.github.lyrabay.LyraBay2.connection",
            kSecAttrAccount as String: "Navidrome",
        ]
    }

    static func load() throws -> Account? {
        var query = identity
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let data = result as? Data else { throw ServiceError.keychain(status) }
        let saved = try JSONDecoder().decode(Account.self, from: data)
        return try Account(address: saved.server.absoluteString, user: saved.user, password: saved.password)
    }

    static func save(_ account: Account) throws {
        let data = try JSONEncoder().encode(account)
        let values: [String: Any] = [
            kSecValueData as String: data, kSecAttrLabel as String: "LyraBay 2 — Navidrome",
        ]
        var status = SecItemUpdate(identity as CFDictionary, values as CFDictionary)
        if status == errSecItemNotFound {
            var add = identity.merging(values) { _, next in next }
            add[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
            status = SecItemAdd(add as CFDictionary, nil)
        }
        guard status == errSecSuccess else { throw ServiceError.keychain(status) }
    }

    static func erase() throws {
        let status = SecItemDelete(identity as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else { throw ServiceError.keychain(status) }
    }
}

struct SessionFile: Sendable {
    private static let work = DispatchQueue(label: "LyraBay.session", qos: .utility)
    private let directory: URL
    private let url: URL

    init(_ account: Account) {
        let data = Data((account.server.absoluteString + "\n" + account.user).utf8)
        let key = SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
        directory = URL.applicationSupportDirectory.appending(path: "LyraBay 2", directoryHint: .isDirectory)
        url = directory.appending(path: key + ".json")
    }

    #if os(macOS)
        func importPreviousIfNeeded() throws {
            let previous = URL.applicationSupportDirectory.appending(path: "LyraBay")
                .appending(path: url.lastPathComponent)
            guard !FileManager.default.fileExists(atPath: url.path),
                FileManager.default.fileExists(atPath: previous.path)
            else { return }
            try FileManager.default.createDirectory(
                at: directory, withIntermediateDirectories: true,
                attributes: [.posixPermissions: 0o700])
            try FileManager.default.copyItem(at: previous, to: url)
        }
    #endif

    func load() -> ListeningState {
        Self.work.sync {
            guard let data = try? Data(contentsOf: url),
                let state = try? JSONDecoder().decode(ListeningState.self, from: data),
                state.seconds >= 0, state.seconds <= Double(Int32.max),
                Set(state.queue.items.map(\.id)).count == state.queue.items.count
            else { return ListeningState() }
            return state
        }
    }

    func save(_ state: ListeningState, flush: Bool) {
        let op: @Sendable () -> Void = {
            do {
                try FileManager.default.createDirectory(
                    at: directory, withIntermediateDirectories: true,
                    attributes: [.posixPermissions: 0o700])
                try JSONEncoder().encode(state).write(to: url, options: .atomic)
                try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: url.path)
            } catch {
                NSLog("LyraBay could not save playback state.")
            }
        }
        if flush { Self.work.sync(execute: op) } else { Self.work.async(execute: op) }
    }

    func erase() { Self.work.sync { try? FileManager.default.removeItem(at: url) } }
}
