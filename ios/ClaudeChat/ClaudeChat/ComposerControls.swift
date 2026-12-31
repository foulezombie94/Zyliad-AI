import SwiftUI

enum ComposerMetrics {
    static let screenInset: CGFloat = 14
    static let pillHeight: CGFloat = 54
    static let pillHorizontalPadding: CGFloat = 8
    static let expandedCornerRadius: CGFloat = 28
    static let expandedHorizontalPadding: CGFloat = 12
    static let expandedTopPadding: CGFloat = 14
    static let expandedBottomPadding: CGFloat = 10
    static let controlSize: CGFloat = 36
    static let plusHitSize: CGFloat = 36
    static let iconSize: CGFloat = 18
    static let plusIconSize: CGFloat = 20
    static let chipHeight: CGFloat = 32
    static let rowSpacing: CGFloat = 8
}

enum ComposerPalette {
    static let plusFill = Color(red: 0.945, green: 0.941, blue: 0.933)
    static let chipFill = Color(red: 0.945, green: 0.941, blue: 0.933)
    static let chipEffort = Color(red: 0.620, green: 0.612, blue: 0.600)
    static let voiceFill = Color(red: 0.110, green: 0.110, blue: 0.110)
    static let hairline = Color.black.opacity(0.06)
    static let shadow = Color.black.opacity(0.10)
}

struct ComposerPlusButton: View {
    var filled: Bool
    var action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: "plus")
                .font(.system(size: ComposerMetrics.plusIconSize, weight: .medium))
                .foregroundStyle(ClaudeTheme.icon)
                .frame(width: ComposerMetrics.plusHitSize, height: ComposerMetrics.plusHitSize)
                .background {
                    if filled {
                        Circle()
                            .fill(ComposerPalette.plusFill)
                    }
                }
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Add")
    }
}

struct ComposerMicButton: View {
    var action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: "mic")
                .font(.system(size: ComposerMetrics.iconSize, weight: .regular))
                .foregroundStyle(ClaudeTheme.icon)
                .frame(width: ComposerMetrics.controlSize, height: ComposerMetrics.controlSize)
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Dictate")
    }
}

struct ComposerVoiceButton: View {
    var action: () -> Void

    var body: some View {
        Button(action: action) {
            ComposerWaveformGlyph()
                .frame(width: ComposerMetrics.controlSize, height: ComposerMetrics.controlSize)
                .background(Circle().fill(ComposerPalette.voiceFill))
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Voice mode")
    }
}

struct ComposerSendButton: View {
    var action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: "arrow.up")
                .font(.system(size: 16, weight: .semibold))
                .foregroundStyle(.white)
                .frame(width: ComposerMetrics.controlSize, height: ComposerMetrics.controlSize)
                .background(Circle().fill(ClaudeTheme.send))
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Send")
    }
}

struct ComposerWaveformGlyph: View {
    private let heights: [CGFloat] = [7, 13, 18, 11, 8]

    var body: some View {
        HStack(alignment: .center, spacing: 2.1) {
            ForEach(Array(heights.enumerated()), id: \.offset) { _, height in
                Capsule()
                    .fill(Color.white)
                    .frame(width: 2.3, height: height)
            }
        }
        .accessibilityHidden(true)
    }
}

struct ComposerModelChip: View {
    var label: String

    var body: some View {
        HStack(spacing: 5) {
            Text(parts.name)
                .font(.system(size: 14, weight: .medium))
                .foregroundStyle(ClaudeTheme.icon)
            if let effort = parts.effort {
                Text(effort)
                    .font(.system(size: 14, weight: .regular))
                    .foregroundStyle(ComposerPalette.chipEffort)
            }
        }
        .padding(.horizontal, 12)
        .frame(height: ComposerMetrics.chipHeight)
        .background(Capsule().fill(ComposerPalette.chipFill))
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Model \(label)")
    }

    private var parts: (name: String, effort: String?) {
        let tokens = label.split(separator: " ").map(String.init)
        let efforts: Set<String> = ["Low", "Medium", "High", "Max"]
        if let last = tokens.last, efforts.contains(last), tokens.count > 1 {
            return (tokens.dropLast().joined(separator: " "), last)
        }
        return (label, nil)
    }
}

struct ComposerTrailingButton: View {
    var hasText: Bool
    var onSend: () -> Void
    var onVoice: () -> Void

    var body: some View {
        if hasText {
            ComposerSendButton(action: onSend)
        } else {
            ComposerVoiceButton(action: onVoice)
        }
    }
}
