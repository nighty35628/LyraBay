import AppKit
import HarborKit
import SwiftUI

extension Color {
    init(hex: Int) {
        self.init(
            .sRGB, red: Double((hex >> 16) & 255) / 255, green: Double((hex >> 8) & 255) / 255,
            blue: Double(hex & 255) / 255, opacity: 1)
    }

    static func adaptive(_ light: Int, _ dark: Int) -> Color {
        Color(
            nsColor: NSColor(name: nil) { appearance in
                NSColor(Color(hex: appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua ? dark : light))
            })
    }
    static let paper = adaptive(0xFCFCFB, 0x18191C)
    static let rail = adaptive(0xF1F1EF, 0x131417)
    static let playerBar = adaptive(0xFFFFFF, 0x202125)
    static let ink = adaptive(0x202025, 0xF1F1F3)
    static let muted = adaptive(0x6E6F75, 0xA3A5AE)
    static let soft = adaptive(0xECECEA, 0x2D2E33)
    static let fineLine = adaptive(0xE5E5E3, 0x323338)
    static let sun = adaptive(0xDF4D22, 0xFF8455)
    static let action = Color(hex: 0xE7552A)
}

struct AppMark: View {
    var size: CGFloat
    var body: some View {
        Image(nsImage: NSApplication.shared.applicationIconImage)
            .resizable().interpolation(.high).frame(width: size, height: size)
            .accessibilityHidden(true)
    }
}

struct Cover: View {
    let id: String?
    var size = 384
    var radius: CGFloat = 9
    var symbol = "music.note"
    var showSymbol = true
    @State private var image: NSImage?
    @Environment(Library.self) private var library

    var body: some View {
        Rectangle()
            .fill(
                LinearGradient(
                    colors: [Color(hex: 0x536276), Color(hex: 0x253143)], startPoint: .topLeading,
                    endPoint: .bottomTrailing)
            )
            .overlay {
                if let image {
                    Image(nsImage: image).resizable().interpolation(.high).scaledToFill()
                } else if showSymbol {
                    Image(systemName: symbol).resizable().scaledToFit().foregroundStyle(.white.opacity(0.55))
                        .scaleEffect(0.33)
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: radius, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: radius, style: .continuous).strokeBorder(.primary.opacity(0.07))
            }
            .task(id: "\(library.service?.id.uuidString ?? "")/\(id ?? "")/\(size)") {
                image = nil
                let result = await ArtworkStore.shared.image(id, size: size, from: library.service)
                if !Task.isCancelled { image = result }
            }
            .accessibilityHidden(true)
    }
}

struct PlainHover: ButtonStyle {
    var tint: Color = .ink
    var active = false
    var radius: CGFloat = 8
    var highlight: Color = Color.primary.opacity(0.065)
    func makeBody(configuration: Configuration) -> some View {
        HoverBody(configuration: configuration, tint: tint, active: active, radius: radius, highlight: highlight)
    }
    private struct HoverBody: View {
        let configuration: Configuration
        let tint: Color
        let active: Bool
        let radius: CGFloat
        let highlight: Color
        @State private var over = false
        @Environment(\.isEnabled) private var enabled
        var body: some View {
            configuration.label
                .foregroundStyle(active ? Color.sun : tint)
                .background(
                    RoundedRectangle(cornerRadius: radius, style: .continuous)
                        .fill(active ? Color.sun.opacity(0.13) : (over && enabled ? highlight : .clear))
                )
                .opacity(enabled ? (configuration.isPressed ? 0.55 : 1) : 0.32)
                .contentShape(Rectangle())
                .onHover { over = $0 }
        }
    }
}

struct IconButton: View {
    let symbol: String
    let title: String
    var size: CGFloat
    var edge: CGFloat
    var tint: Color
    var active: Bool
    var weight: Font.Weight
    let action: () -> Void

    init(
        _ symbol: String, _ title: String, size: CGFloat = 14, edge: CGFloat = 30,
        tint: Color = .ink, active: Bool = false, weight: Font.Weight = .medium,
        action: @escaping () -> Void
    ) {
        self.symbol = symbol
        self.title = title
        self.size = size
        self.edge = edge
        self.tint = tint
        self.active = active
        self.weight = weight
        self.action = action
    }

    var body: some View {
        Button(action: action) {
            Image(systemName: symbol).font(.system(size: size, weight: weight))
                .frame(width: edge, height: edge).contentShape(Rectangle())
        }
        .buttonStyle(PlainHover(tint: tint, active: active))
        .accessibilityLabel(title).help(title)
    }
}

struct Pill: View {
    let text: String
    let icon: String
    var filled = true
    var action: () -> Void
    @State private var hovered = false
    var body: some View {
        Button(action: action) {
            HStack(spacing: 7) {
                Image(systemName: icon).font(.system(size: 12, weight: .bold))
                Text(text).font(.system(size: 13, weight: .semibold))
            }
            .padding(.horizontal, 17).frame(height: 34)
            .foregroundStyle(filled ? .white : Color.ink)
            .background(filled ? Color.action : Color.soft, in: Capsule())
            .brightness(hovered ? 0.045 : 0)
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .onHover { hovered = $0 }
        .fixedSize()
    }
}

struct SectionTitle<Trailing: View>: View {
    let title: String
    @ViewBuilder var trailing: () -> Trailing
    var body: some View {
        HStack(spacing: 10) {
            Text(title).font(.system(size: 21, weight: .bold)).foregroundStyle(Color.ink)
            Spacer()
            trailing()
        }.frame(minHeight: 30)
    }
}

struct InlineLink: View {
    let label: String
    var action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack(spacing: 4) {
                Text(label).font(.system(size: 13, weight: .medium))
                Image(systemName: "chevron.right").font(.system(size: 10, weight: .semibold))
            }.foregroundStyle(Color.sun)
        }.buttonStyle(.plain)
    }
}

struct EmptyMessage: View {
    let icon: String
    let title: String
    var note = ""
    var actionLabel = ""
    var action: (() -> Void)?
    var body: some View {
        VStack(spacing: 12) {
            Image(systemName: icon).font(.system(size: 32, weight: .light)).foregroundStyle(Color.muted)
            Text(title).font(.system(size: 17, weight: .semibold)).multilineTextAlignment(.center).foregroundStyle(
                Color.ink)
            if !note.isEmpty {
                Text(note).font(.callout).foregroundStyle(Color.muted).multilineTextAlignment(.center)
            }
            if let action {
                Pill(text: actionLabel, icon: "arrow.clockwise", filled: false, action: action).padding(.top, 4)
            }
        }
        .frame(maxWidth: .infinity).padding(.horizontal, 22).padding(.vertical, 52)
    }
}

struct Loading: View {
    var body: some View {
        ProgressView().controlSize(.small).frame(maxWidth: .infinity).padding(.vertical, 62)
    }
}

struct Hairline: View {
    var vertical = false
    var body: some View {
        Rectangle().fill(Color.fineLine).frame(width: vertical ? 1 : nil, height: vertical ? nil : 1)
    }
}

struct Equalizer: View {
    var playing: Bool
    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 20, paused: !playing)) { context in
            let time = context.date.timeIntervalSinceReferenceDate
            HStack(alignment: .center, spacing: 2) {
                ForEach(0..<4, id: \.self) { index in
                    let phase = time * (5 + Double(index % 3)) + Double(index) * 1.9
                    Capsule().fill(Color.sun).frame(width: 2.3, height: playing ? 4 + 11 * abs(sin(phase)) : 4)
                }
            }.frame(width: 18, height: 18)
        }.accessibilityHidden(true)
    }
}
