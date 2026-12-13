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
    private var pending: [String: Task<PlatformImage?, Never>] = [:]

    private init() {
        cache.countLimit = 340
        cache.totalCostLimit = 100 * 1024 * 1024
    }

    func image(_ artID: String?, size: Int, from service: Service?) async -> PlatformImage? {
        guard let artID = artID?.nonempty, let service else { return nil }
        let key = "\(service.id)/\(size)/\(artID)"
        if let image = cache.object(forKey: key as NSString) { return image }
        if let task = pending[key] { return await task.value }
        let task = Task<PlatformImage?, Never> {
            guard let data = try? await service.artwork(artID, size: size),
                let cg = await Self.decode(data, size: size), !Task.isCancelled
            else { return nil }
            #if os(macOS)
                let image = NSImage(cgImage: cg, size: NSSize(width: cg.width, height: cg.height))
            #else
                let image = UIImage(cgImage: cg)
            #endif
            cache.setObject(image, forKey: key as NSString, cost: cg.bytesPerRow * cg.height)
            return image
        }
        pending[key] = task
        defer { pending[key] = nil }
        return await task.value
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
