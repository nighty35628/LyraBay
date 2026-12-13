import HarborKit
import SwiftUI

struct Preferences: View {
    @Environment(Library.self) private var library
    @State private var confirmSignOut = false
    @AppStorage("menuPlayer") private var menuPlayer = true
    var body: some View {
        @Bindable var model = library
        @Bindable var player = library.player
        let t = library.t
        VStack(alignment: .leading, spacing: 17) {
            HStack {
                Text(t("Settings", "设置")).font(.system(size: 22, weight: .bold))
                Spacer()
                Button(t("Done", "完成")) { library.sheet = nil }.keyboardShortcut(.cancelAction).disabled(
                    library.connecting)
            }
            Grid(alignment: .leading, horizontalSpacing: 23, verticalSpacing: 12) {
                GridRow {
                    Text(t("Language", "界面语言"))
                    LanguagePicker()
                }
                GridRow {
                    Text(t("Appearance", "外观"))
                    Picker(t("Appearance", "外观"), selection: $model.appearance) {
                        Text(t("System", "跟随系统")).tag(Appearance.system)
                        Text(t("Light", "浅色")).tag(Appearance.light)
                        Text(t("Dark", "深色")).tag(Appearance.dark)
                    }.pickerStyle(.segmented).labelsHidden()
                }
                GridRow {
                    Text(t("Playback", "播放"))
                    VStack(alignment: .leading, spacing: 8) {
                        Toggle(t("Show player in menu bar", "在菜单栏显示迷你播放器"), isOn: $menuPlayer)
                        Toggle(t("Request MP3 for all songs", "所有歌曲优先请求 MP3"), isOn: $player.preferMP3)
                            .help(
                                t(
                                    "Applies to the next song. Otherwise use original quality when supported.",
                                    "从下一首开始生效。关闭时，支持的格式会优先播放原文件。"))
                        Toggle(
                            t("Send playback history to Navidrome", "将播放记录同步至 Navidrome"),
                            isOn: $player.reportPlays
                        )
                        .help(t("Submit a play after half the song or four minutes.", "实际播放半首歌或 4 分钟后提交一次播放记录。"))
                    }
                }
            }
            Hairline()
            HStack {
                Text("Navidrome").font(.headline)
                if !library.version.isEmpty { Text(library.version).font(.caption).foregroundStyle(Color.muted) }
                Spacer()
                Button(t("Forget server…", "移除连接…"), role: .destructive) { confirmSignOut = true }
                    .buttonStyle(.plain).foregroundStyle(Color.red).disabled(library.connecting)
            }
            ConnectionFields(editing: true)
            HStack {
                Text(
                    "LyraBay "
                        + (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "")
                )
                .foregroundStyle(Color.muted).font(.caption)
                Spacer()
                Link("GitHub ↗", destination: URL(string: "https://github.com/nighty35628/LyraBay")!)
                    .font(.caption).foregroundStyle(Color.muted)
            }
        }
        .padding(25).frame(width: 484).background(Color.paper)
        .interactiveDismissDisabled(library.connecting)
        .confirmationDialog(t("Forget this server?", "移除此服务器？"), isPresented: $confirmSignOut) {
            Button(t("Forget server", "移除连接"), role: .destructive) { Task { await library.signOut() } }
            Button(t("Cancel", "取消"), role: .cancel) {}
        } message: {
            Text(
                t(
                    "This removes the saved login, queue and listening history on this Mac. Your server library stays intact.",
                    "将删除这台 Mac 上保存的登录信息、队列和播放历史。服务器上的曲库不会改变。"))
        }
    }
}

private struct LanguagePicker: View {
    @Environment(Library.self) private var library
    var body: some View {
        @Bindable var model = library
        Picker("Language", selection: $model.t) {
            Text(library.t("System", "跟随系统")).tag(Language.system)
            Text("简体中文").tag(Language.chinese)
            Text("English").tag(Language.english)
        }.pickerStyle(.segmented).labelsHidden()
    }
}

struct SignIn: View {
    @Environment(Library.self) private var library
    var body: some View {
        let t = library.t
        HStack(spacing: 0) {
            GeometryReader { geo in
                ZStack(alignment: .bottomLeading) {
                    LinearGradient(
                        colors: [Color(hex: 0x26324B), Color(hex: 0x132034)], startPoint: .topLeading,
                        endPoint: .bottom)
                    Circle().fill(
                        LinearGradient(
                            colors: [Color(hex: 0xFFCD78), Color(hex: 0xF04D2C)], startPoint: .top,
                            endPoint: .bottom)
                    )
                    .frame(width: geo.size.width * 0.72)
                    .overlay {
                        ForEach(0..<14, id: \.self) { index in
                            Circle().strokeBorder(.white.opacity(0.19), lineWidth: 1.1)
                                .padding(CGFloat(index + 1) * geo.size.width * 0.015)
                        }
                        Circle().fill(Color(hex: 0xFFF1C6)).frame(width: geo.size.width * 0.21)
                        Circle().fill(Color(hex: 0x22314A)).frame(width: geo.size.width * 0.063)
                    }
                    .offset(x: geo.size.width * 0.28, y: -geo.size.height * 0.095)
                    ForEach(0..<4, id: \.self) { i in
                        Wave(step: i).fill(
                            [
                                Color(hex: 0xFFF1D4), Color(hex: 0x82CEC6), Color(hex: 0x467E9E),
                                Color(hex: 0x15233B),
                            ][i]
                        )
                        .frame(height: geo.size.height * 0.42)
                    }
                }
                .overlay(alignment: .topLeading) {
                    VStack(alignment: .leading, spacing: 10) {
                        Text("LyraBay").font(.system(size: 42, weight: .bold, design: .rounded))
                        Text(t("Your music, on your Mac.", "在 Mac 上聆听你的音乐。"))
                            .font(.system(size: 16, weight: .medium)).foregroundStyle(.white.opacity(0.78))
                    }.foregroundStyle(.white).padding(.top, geo.size.height * 0.15).padding(
                        .leading, geo.size.width * 0.12)
                }
                .clipped()
            }.frame(minWidth: 310, maxWidth: .infinity, maxHeight: .infinity)
            VStack(alignment: .leading, spacing: 21) {
                Spacer()
                AppMark(size: 72).padding(.leading, -8)
                Text(t("Connect to Navidrome", "连接 Navidrome")).font(.system(size: 24, weight: .bold))
                ConnectionFields(editing: false)
                Spacer()
                LanguagePicker().frame(maxWidth: 285).frame(maxWidth: .infinity)
            }.padding(.horizontal, 58).padding(.vertical, 29).frame(
                minWidth: 475, maxWidth: 549, maxHeight: .infinity
            )
            .background(Color.paper)
        }
    }
}

private struct Wave: Shape {
    let step: Int
    func path(in rect: CGRect) -> Path {
        var path = Path()
        let w = rect.width
        let h = rect.height
        let y = CGFloat(step) * h * 0.19 + h * 0.14
        path.move(to: CGPoint(x: 0, y: y))
        path.addCurve(
            to: CGPoint(x: w, y: y), control1: CGPoint(x: w * 0.34, y: y - h * 0.39),
            control2: CGPoint(x: w * 0.63, y: y + h * 0.3))
        path.addLine(to: CGPoint(x: w, y: h))
        path.addLine(to: CGPoint(x: 0, y: h))
        path.closeSubpath()
        return path
    }
}

struct ConnectionFields: View {
    let editing: Bool
    @Environment(Library.self) private var library
    @State private var address = ""
    @State private var username = ""
    @State private var secret = ""
    @FocusState private var focus: Field?
    private enum Field { case address, username, password }
    var body: some View {
        let t = library.t
        VStack(alignment: .leading, spacing: 12) {
            input("server.rack") {
                TextField("https://music.example.org", text: $address).focused($focus, equals: .address)
                    .accessibilityLabel(t("Server URL", "服务器地址"))
                    .onSubmit { focus = .username }
            }
            input("person") {
                TextField(t("Username", "用户名"), text: $username).focused($focus, equals: .username)
                    .onSubmit { focus = .password }
            }
            input("lock") {
                SecureField(
                    editing ? t("Leave blank to keep current password", "留空以保留原密码") : t("Password", "密码"),
                    text: $secret
                )
                .focused($focus, equals: .password).onSubmit(connect)
            }
            if address.trimmingCharacters(in: .whitespacesAndNewlines).lowercased().hasPrefix("http://") {
                Label(
                    t("HTTP is unencrypted. Use HTTPS when available.", "HTTP 传输未加密，建议优先使用 HTTPS。"),
                    systemImage: "exclamationmark.triangle"
                )
                .foregroundStyle(Color.sun).font(.caption)
            }
            if let error = library.formError {
                Text(error).font(.callout).foregroundStyle(.red).fixedSize(horizontal: false, vertical: true)
                    .textSelection(.enabled)
            }
            Button(action: connect) {
                HStack(spacing: 10) {
                    if library.connecting { ProgressView().controlSize(.small).colorScheme(.dark) }
                    Text(
                        library.connecting
                            ? t("Connecting…", "正在连接…")
                            : (editing ? t("Test & save", "测试并保存") : t("Connect", "连接"))
                    )
                    .font(.system(size: 14, weight: .semibold))
                }.foregroundStyle(.white).frame(maxWidth: .infinity, minHeight: 38)
                    .background(Color.action, in: RoundedRectangle(cornerRadius: 9)).contentShape(Rectangle())
            }.buttonStyle(.plain).disabled(library.connecting)
            Label(
                t("Your connection is stored in macOS Keychain.", "连接信息保存在 macOS 钥匙串中。"),
                systemImage: "lock.shield"
            )
            .font(.caption).foregroundStyle(Color.muted)
        }
        .onAppear {
            if editing, let account = library.service?.account {
                address = account.server.absoluteString
                username = account.user
            } else {
                focus = .address
            }
        }
    }

    private func input<FieldView: View>(_ icon: String, @ViewBuilder _ field: () -> FieldView) -> some View {
        HStack(spacing: 11) {
            Image(systemName: icon).font(.system(size: 14)).foregroundStyle(Color.muted).frame(width: 18)
            field().textFieldStyle(.plain).font(.system(size: 14)).disabled(library.connecting)
        }
        .padding(.horizontal, 12).frame(height: 39)
        .background(Color.playerBar, in: RoundedRectangle(cornerRadius: 8))
        .overlay { RoundedRectangle(cornerRadius: 8).strokeBorder(Color.fineLine) }
    }
    private func connect() {
        Task { await library.signIn(address: address, user: username, password: secret) }
    }
}

struct NewPlaylist: View {
    let song: Song?
    @Environment(Library.self) private var library
    @State private var name = ""
    @State private var error: String?
    @State private var saving = false
    var body: some View {
        let t = library.t
        VStack(alignment: .leading, spacing: 14) {
            Text(t("New playlist", "新建歌单")).font(.title2.bold())
            if let song {
                Text(t("Include “\(song.title)”", "添加「\(song.title)」")).lineLimit(2).foregroundStyle(Color.muted)
            }
            TextField(t("Playlist name", "歌单名称"), text: $name).textFieldStyle(.roundedBorder)
            if let error { Text(error).foregroundStyle(.red) }
            HStack {
                Spacer()
                Button(t("Cancel", "取消")) { library.sheet = nil }.keyboardShortcut(.cancelAction)
                Button(t("Create", "创建")) {
                    saving = true
                    Task {
                        do {
                            try await library.createPlaylist(
                                name.trimmingCharacters(in: .whitespacesAndNewlines), with: song)
                        } catch { self.error = library.t.error(error) }
                        saving = false
                    }
                }.keyboardShortcut(.defaultAction).disabled(
                    name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
        }.disabled(saving).padding(24).frame(width: 385).background(Color.paper)
    }
}
