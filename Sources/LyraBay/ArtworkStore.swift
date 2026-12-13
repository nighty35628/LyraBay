import ImageIO

#if os(macOS)
    import AppKit
    typealias PlatformImage = NSImage
#else
    import UIKit
    typealias PlatformImage = UIImage
#endif
#if SWIFT_PACKAGE
    import HarborKit
#endif

/// Downsample native artwork for the menu bar and system media controls.
@MainActor
final class ArtworkStore {
    static let shared = ArtworkStore()
    private let cache = NSCache<NSString, PlatformImage>()
    // NSImage is not Sendable in older SDKs. Keep each decoded image on the main
    // actor while concurrent callers share only the completion of the load.
    private var pending: [String: Task<Void, Never>] = [:]

    private init() {
        cache.countLimit = 340
        cache.totalCostLimit = 100 * 1024 * 1024
    }

    func image(_ artID: String?, size: Int, from service: Service?) async -> PlatformImage? {
        guard let artID = artID?.nonempty, let service else { return nil }
        let key = "\(service.id)/\(size)/\(artID)"
        if let image = cache.object(forKey: key as NSString) { return image }
        if let task = pending[key] {
            await task.value
            return cache.object(forKey: key as NSString)
        }
        let task = Task<Void, Never> { @MainActor in
            guard let data = try? await service.artwork(artID, size: size),
                let cg = await Self.decode(data, size: size), !Task.isCancelled
            else { return }
            #if os(macOS)
                let image = NSImage(cgImage: cg, size: NSSize(width: cg.width, height: cg.height))
            #else
                let image = UIImage(cgImage: cg)
            #endif
            cache.setObject(image, forKey: key as NSString, cost: cg.bytesPerRow * cg.height)
        }
        pending[key] = task
        defer { pending[key] = nil }
        await task.value
        return cache.object(forKey: key as NSString)
    }

    private nonisolated static func decode(_ data: Data, size: Int) async -> CGImage? {
        guard let source = CGImageSourceCreateWithData(data as CFData, nil) else { return nil }
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceThumbnailMaxPixelSize: size,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceShouldCacheImmediately: true,
        ]
        return CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
    }

    func clear() {
        for task in pending.values { task.cancel() }
        pending.removeAll()
        cache.removeAllObjects()
    }
}
