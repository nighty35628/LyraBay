// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "LyraBay",
    platforms: [.macOS(.v14)],
    targets: [
        .target(name: "HarborKit"),
        .executableTarget(name: "LyraBay", dependencies: ["HarborKit"]),
        // A command-line test runner also works on Macs without the full Xcode app.
        .executableTarget(
            name: "LyraChecks", dependencies: ["HarborKit"], path: "Tests/HarborKitTests"
        ),
    ]
)
