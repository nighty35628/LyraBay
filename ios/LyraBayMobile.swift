import SwiftUI
import WebKit

@main
struct LyraBayMobile: App {
    @State private var bridge = Bridge()
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            MobilePlayer(bridge: bridge)
                .background(Color(red: 0.064, green: 0.064, blue: 0.078))
                .ignoresSafeArea(.container)
                .preferredColorScheme(.dark)
                .onChange(of: phase) { _, value in
                    if value != .active { bridge.player.save(flush: true) }
                }
        }
    }
}

private struct MobilePlayer: UIViewRepresentable {
    let bridge: Bridge

    func makeUIView(context: Context) -> WKWebView { bridge.webView() }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}
