import SwiftUI

struct ChatHeader: View {
    var onMenu: () -> Void = {}
    var onIncognito: () -> Void = {}
    var onSettings: () -> Void = {}

    var body: some View {
        GlassEffectContainer(spacing: 12) {
            HStack(spacing: 10) {
                GlassCircleButton(accessibilityLabel: "Menu", action: onMenu) {
                    ChatHeaderMenuIcon()
                }
                Spacer(minLength: 0)
                GlassCircleButton(accessibilityLabel: "Incognito chat", action: onIncognito) {
                    ChatHeaderGhostIcon(size: 20)
                }
                GlassCircleButton(
                    systemName: "gearshape",
                    accessibilityLabel: "Paramètres",
                    action: onSettings
                )
            }
        }
        .padding(.horizontal, 18)
        .padding(.top, 6)
    }
}

/// Two short rounded lines, matching the Claude iOS menu button.
struct ChatHeaderMenuIcon: View {
    var color: Color = ClaudeTheme.icon

    var body: some View {
        VStack(spacing: 4.5) {
            Capsule()
                .fill(color)
                .frame(width: 15, height: 1.55)
            Capsule()
                .fill(color)
                .frame(width: 15, height: 1.55)
        }
        .accessibilityHidden(true)
    }
}
