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
    static let rowSpacing: CGFloat = 8
}

enum ComposerPalette {
    static let chipEffort = Color(red: 0.620, green: 0.612, blue: 0.600)
    static let voiceFill = Color(red: 0.110, green: 0.110, blue: 0.110)
    static let hairline = Color.black.opacity(0.06)
    static let shadow = Color.black.opacity(0.10)
    /// Slightly gray, interactive Liquid Glass for the expanded + and model chip.
    static let controlGlass = Glass.regular
        .tint(Color(red: 0.45, green: 0.44, blue: 0.42).opacity(0.10))
        .interactive()
}

struct ComposerPlusButton: View {
    var filled: Bool
    var action: () -> Void

    @State private var preferences = AppPreferences.shared

    var body: some View {
        if filled {
            // Expanded composer: native floating Liquid Glass circle, same component as the header buttons.
            Button(action: action) {
                Image(systemName: "plus")
                    .font(.system(size: ComposerMetrics.plusIconSize, weight: .medium))
                    .foregroundStyle(ClaudeTheme.icon)
                    .frame(width: 28, height: 28)
            }
            .buttonStyle(.glass(ComposerPalette.controlGlass))
            .buttonBorderShape(.circle)
            .controlSize(.regular)
            .accessibilityLabel(preferences.text("Ajouter", "Add"))
        } else {
            Button(action: action) {
                Image(systemName: "plus")
                    .font(.system(size: ComposerMetrics.plusIconSize, weight: .medium))
                    .foregroundStyle(ClaudeTheme.icon)
                    .frame(width: ComposerMetrics.plusHitSize, height: ComposerMetrics.plusHitSize)
                    .contentShape(Circle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(preferences.text("Ajouter", "Add"))
        }
    }
}

struct ComposerMicButton: View {
    var action: () -> Void

    @State private var preferences = AppPreferences.shared

    var body: some View {
        Button(action: action) {
            Image(systemName: "mic")
                .font(.system(size: ComposerMetrics.iconSize, weight: .regular))
                .foregroundStyle(ClaudeTheme.icon)
                .frame(width: ComposerMetrics.controlSize, height: ComposerMetrics.controlSize)
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(preferences.text("Dicter", "Dictate"))
    }
}

struct ComposerVoiceButton: View {
    var action: () -> Void

    @State private var preferences = AppPreferences.shared

    var body: some View {
        Button(action: action) {
            ComposerWaveformGlyph()
                .frame(width: ComposerMetrics.controlSize, height: ComposerMetrics.controlSize)
                .background(Circle().fill(ComposerPalette.voiceFill))
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(preferences.text("Mode vocal", "Voice mode"))
    }
}

struct ComposerSendButton: View {
    var action: () -> Void

    @State private var preferences = AppPreferences.shared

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
        .accessibilityLabel(preferences.text("Envoyer", "Send"))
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
    var action: () -> Void = {}

    @State private var preferences = AppPreferences.shared

    var body: some View {
        // Expanded composer: native floating Liquid Glass capsule button.
        Button(action: action) {
            HStack(spacing: 5) {
                Text(parts.name)
                    .font(.system(size: 14, weight: .medium))
                    .foregroundStyle(ClaudeTheme.icon)
                if let effort = parts.effort {
                    Text(localizedEffort(effort))
                        .font(.system(size: 14, weight: .regular))
                        .foregroundStyle(ComposerPalette.chipEffort)
                }
            }
        }
        .buttonStyle(.glass(ComposerPalette.controlGlass))
        .buttonBorderShape(.capsule)
        .controlSize(.regular)
        .accessibilityLabel(preferences.text("Modèle \(localizedLabel)", "Model \(localizedLabel)"))
    }

    private var localizedLabel: String {
        if let effort = parts.effort {
            return "\(parts.name) \(localizedEffort(effort))"
        }
        return parts.name
    }

    private func localizedEffort(_ effort: String) -> String {
        switch effort {
        case "Low": preferences.text("Faible", "Low")
        case "Medium": preferences.text("Moyen", "Medium")
        case "High": preferences.text("Élevé", "High")
        case "Max": preferences.text("Max", "Max")
        default: effort
        }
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
