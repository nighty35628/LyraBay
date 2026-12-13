import UIKit
import WebKit
import XCTest

final class PlaybackTests: XCTestCase {
    @MainActor
    func testPlayback() async throws {
        #if targetEnvironment(simulator)
            func webView(_ view: UIView) -> WKWebView? {
                if let result = view as? WKWebView { return result }
                for child in view.subviews {
                    if let result = webView(child) { return result }
                }
                return nil
            }
            func page() -> WKWebView? {
                for case let scene as UIWindowScene in UIApplication.shared.connectedScenes {
                    for window in scene.windows {
                        if let result = webView(window) { return result }
                    }
                }
                return nil
            }
            let testURL = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "play", withExtension: "js"))
            let script = try String(contentsOf: testURL, encoding: .utf8)
            var launched = false
            var step = "launch"
            for _ in 0..<360 {
                try await Task.sleep(for: .milliseconds(350))
                guard let view = page(), !view.isLoading else { continue }
                if !launched {
                    guard let ready = try? await view.evaluateJavaScript("!!document.querySelector('form .primary')"),
                        ready as? Bool == true
                    else { continue }
                    _ = try await view.evaluateJavaScript(script)
                    launched = true
                }
                let value = try await view.evaluateJavaScript("window.testStep || 'wait'")
                let next = value as? String ?? "wait"
                if next != step { print("iPhone UI", next) }
                step = next
                if step.hasPrefix("FAIL") {
                    XCTFail(step)
                    return
                }
                if step == "PASS" {
                    let screenshot = try await view.takeSnapshot(configuration: nil)
                    let url = URL.documentsDirectory.appending(path: "iphone.png")
                    try XCTUnwrap(screenshot.pngData()).write(to: url)
                    return
                }
            }
            XCTFail("Timed out during \(step)")
        #else
            throw XCTSkip("This test is for an empty simulator with the local fixture running.")
        #endif
    }
}
