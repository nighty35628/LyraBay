import HarborKit
import SwiftUI

enum Language: String, CaseIterable {
    case system, english, chinese

    var isChinese: Bool {
        switch self {
        case .system: Locale.preferredLanguages.first?.hasPrefix("zh") ?? false
        case .english: false
        case .chinese: true
        }
    }

    func callAsFunction(_ en: String, _ zh: String) -> String { isChinese ? zh : en }
    func tracks(_ n: Int) -> String { self(n == 1 ? "1 song" : "\(n) songs", "\(n) 首歌曲") }
    func albums(_ n: Int) -> String { self(n == 1 ? "1 album" : "\(n) albums", "\(n) 张专辑") }
    func minutes(_ seconds: Double) -> String {
        guard seconds.isFinite, seconds < Double(Int.max) else { return "—" }
        let n = Int(max(0, seconds) / 60)
        return n == 0 ? clockText(seconds) : self("\(n) min", "\(n) 分钟")
    }
    func order(_ value: AlbumOrder) -> String {
        switch value {
        case .newest: self("Recently added", "最近添加")
        case .recent: self("Recently played", "最近播放")
        case .frequent: self("Most played", "常听专辑")
        case .alphabeticalByName: self("Album title", "专辑名称")
        case .alphabeticalByArtist: self("Artist name", "艺人名称")
        case .random: self("Random picks", "随机推荐")
        }
    }
    func error(_ e: Error) -> String {
        guard let e = e as? ServiceError else {
            return self("Something went wrong. Please try again.", "操作未完成，请重试。")
        }
        switch e {
        case .invalidAddress:
            return self("Enter a server URL without credentials or query parameters.", "请输入服务器地址，不要包含账号、密码或查询参数。")
        case .missingCredentials: return self("Enter a username and password.", "请填写用户名和密码。")
        case .invalidLogin: return self("Sign-in failed. Check your username and password.", "登录失败，请检查用户名和密码。")
        case .unsupported: return self("This server does not support this API version.", "服务器不支持此接口版本。")
        case .unexpectedReply:
            return self("Unexpected reply. Check your Navidrome base URL.", "服务器返回格式异常，请检查 Navidrome 地址及路径。")
        case .noAccess: return self("Your account does not have access.", "当前账号没有访问权限。")
        case .http(let status):
            return self("Server returned HTTP \(status). Check the address.", "服务器返回 HTTP \(status)，请检查地址。")
        case .server(let code):
            return self(
                "Navidrome could not complete the request (code \(code)).", "Navidrome 未能完成请求（错误码 \(code)）。")
        case .offline: return self("Connection lost. Check your network and try again.", "网络连接已断开，请检查网络后重试。")
        case .timedOut: return self("Server timed out. Try again.", "连接超时，请稍后重试。")
        case .connection:
            return self("Cannot reach the server. Check the address and connection.", "无法连接服务器，请检查地址和网络。")
        case .tls: return self("Secure connection failed. Check the HTTPS setup.", "安全连接失败，请检查服务器的 HTTPS 配置。")
        case .keychain(let status): return self("Cannot access the Keychain (\(status)).", "无法访问钥匙串（\(status)）。")
        case .playback:
            return self(
                "Couldn’t play this song. Check the connection and server transcoder.", "播放失败，请检查网络及服务器转码设置。")
        }
    }
}

enum Appearance: String, CaseIterable {
    case system, light, dark
    var scheme: ColorScheme? {
        switch self {
        case .system: nil
        case .light: .light
        case .dark: .dark
        }
    }
}
