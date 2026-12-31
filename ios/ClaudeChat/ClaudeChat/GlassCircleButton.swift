import SwiftUI

/// Native Liquid Glass circular floating button.
/// Uses SwiftUI `GlassButtonStyle` (`.buttonStyle(.glass)`) with a circular platter
/// (`.buttonBorderShape(.circle)`), which is the system component for icon-only glass controls.
struct GlassCircleButton<Label: View>: View {
    var accessibilityLabel: String
    var glass: Glass = .regular
    var foreground: Color = ClaudeTheme.icon
    var action: () -> Void
    @ViewBuilder var label: () -> Label

    var body: some View {
        Button(action: action) {
            label()
                .font(.system(size: 17, weight: .medium))
                .foregroundStyle(foreground)
                .frame(width: 44, height: 44)
                .contentShape(Circle())
        }
        .buttonStyle(.glass(glass))
        .buttonBorderShape(.circle)
        .accessibilityLabel(accessibilityLabel)
    }
}

extension GlassCircleButton where Label == Image {
    init(
        systemName: String,
        accessibilityLabel: String,
        glass: Glass = .regular,
        foreground: Color = ClaudeTheme.icon,
        action: @escaping () -> Void
    ) {
        self.accessibilityLabel = accessibilityLabel
        self.glass = glass
        self.foreground = foreground
        self.action = action
        self.label = { Image(systemName: systemName) }
    }
}

#Preview {
    ZStack {
        ClaudeTheme.background.ignoresSafeArea()
        HStack(spacing: 16) {
            GlassCircleButton(accessibilityLabel: "Menu", action: {}) {
                ChatHeaderMenuIcon()
            }
            GlassCircleButton(
                systemName: "gearshape",
                accessibilityLabel: "Paramètres",
                action: {}
            )
        }
    }
}
