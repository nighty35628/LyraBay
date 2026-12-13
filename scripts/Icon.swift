// Draw the icon from paths so a source build does not require any downloaded assets.
import AppKit
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

let size = 1024
let fullBleed = CommandLine.arguments.contains("--square")
let space = CGColorSpace(name: CGColorSpace.sRGB)!
let ctx = CGContext(
    data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
    space: space,
    bitmapInfo: fullBleed ? CGImageAlphaInfo.noneSkipLast.rawValue : CGImageAlphaInfo.premultipliedLast.rawValue)!
ctx.translateBy(x: 0, y: 1024)
ctx.scaleBy(x: 1, y: -1)
func rgb(_ value: Int, _ alpha: CGFloat = 1) -> CGColor {
    let parts = [16, 8, 0].map { CGFloat((value >> $0) & 255) / 255 }
    return CGColor(colorSpace: space, components: parts + [alpha])!
}
func gradient(_ colors: [CGColor], _ p1: CGPoint, _ p2: CGPoint) {
    ctx.drawLinearGradient(
        CGGradient(colorsSpace: space, colors: colors as CFArray, locations: nil)!,
        start: p1, end: p2, options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])
}
let tile = CGPath(
    roundedRect: fullBleed
        ? CGRect(x: 0, y: 0, width: 1024, height: 1024) : CGRect(x: 100, y: 100, width: 824, height: 824),
    cornerWidth: fullBleed ? 0 : 184, cornerHeight: fullBleed ? 0 : 184,
    transform: nil)
ctx.saveGState()
ctx.setShadow(offset: CGSize(width: 0, height: 14), blur: 26, color: rgb(0x000000, 0.27))
ctx.addPath(tile)
ctx.setFillColor(rgb(0x101423))
ctx.fillPath()
ctx.restoreGState()
ctx.addPath(tile)
ctx.clip()
gradient([rgb(0x34455E), rgb(0x1B243A), rgb(0x101526)], CGPoint(x: 345, y: 104), CGPoint(x: 670, y: 888))
ctx.saveGState()
ctx.setLineWidth(5)
ctx.setStrokeColor(rgb(0xffffff, 0.19))
ctx.addPath(tile)
ctx.strokePath()
ctx.restoreGState()

let disc = CGRect(x: 255, y: 225, width: 514, height: 514)
ctx.saveGState()
ctx.setShadow(offset: .zero, blur: 60, color: rgb(0xFF7840, 0.23))
ctx.setFillColor(rgb(0xFA6041))
ctx.fillEllipse(in: disc)
ctx.restoreGState()
ctx.saveGState()
ctx.addEllipse(in: disc)
ctx.clip()
gradient([rgb(0xFFCE72), rgb(0xFF853F), rgb(0xF44541)], CGPoint(x: 424, y: 218), CGPoint(x: 592, y: 620))
for inset in stride(from: 20, to: 164, by: 20) {
    ctx.setLineWidth(4)
    ctx.setStrokeColor(rgb(0xFFF1CD, 0.19))
    ctx.strokeEllipse(in: disc.insetBy(dx: CGFloat(inset), dy: CGFloat(inset)))
}
ctx.setFillColor(rgb(0xFFEDB3, 0.96))
ctx.fillEllipse(in: disc.insetBy(dx: 174, dy: 174))
ctx.setFillColor(rgb(0x232B41))
ctx.fillEllipse(in: disc.insetBy(dx: 233, dy: 233))
ctx.restoreGState()

func wave(_ height: CGFloat, _ inset: CGFloat) -> CGMutablePath {
    let path = CGMutablePath()
    path.move(to: CGPoint(x: 204 + inset, y: height + 20 - inset * 0.25))
    path.addCurve(
        to: CGPoint(x: 515, y: height), control1: CGPoint(x: 339 + inset * 0.54, y: height - 61 + inset * 0.20),
        control2: CGPoint(x: 401 + inset * 0.32, y: height - 31 + inset * 0.11))
    path.addCurve(
        to: CGPoint(x: 820 - inset, y: height - 28 + inset * 0.33),
        control1: CGPoint(x: 628 - inset * 0.32, y: height + 31 - inset * 0.12),
        control2: CGPoint(x: 705 - inset * 0.54, y: height + 54 - inset * 0.17))
    return path
}
let below = wave(550, 0)
below.addLine(to: CGPoint(x: 865, y: 850))
below.addLine(to: CGPoint(x: 180, y: 850))
below.closeSubpath()
ctx.saveGState()
ctx.addPath(below)
ctx.clip()
gradient([rgb(0x1D273E), rgb(0x111627)], CGPoint(x: 400, y: 546), CGPoint(x: 552, y: 885))
ctx.restoreGState()
ctx.setLineCap(.round)
for (index, y) in [609.0, 700.0, 785.0].enumerated() {
    let path = wave(y, [0, 51, 140][index])
    ctx.setLineWidth([57.0, 49.0, 34.0][index])
    ctx.addPath(path)
    ctx.setStrokeColor([rgb(0xFFF9EC), rgb(0x88DCD7), rgb(0x5394B4)][index])
    ctx.strokePath()
}
let target = URL(fileURLWithPath: CommandLine.arguments[1])
let destination = CGImageDestinationCreateWithURL(target as CFURL, UTType.png.identifier as CFString, 1, nil)!
CGImageDestinationAddImage(destination, ctx.makeImage()!, nil)
precondition(CGImageDestinationFinalize(destination))
