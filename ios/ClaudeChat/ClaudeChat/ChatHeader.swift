import SwiftUI

struct ChatHeader: View {
    var onMenu: () -> Void = {}
    var onIncognito: () -> Void = {}

    var body: some View {
        GlassEffectContainer(spacing: 12) {
            HStack {
                ChatHeaderGlassButton(accessibilityLabel: "Menu", action: onMenu) {
                    ChatHeaderMenuIcon()
                }
                Spacer(minLength: 0)
                ChatHeaderGlassButton(accessibilityLabel: "Incognito chat", action: onIncognito) {
                    ChatHeaderGhostIcon(size: 20)
                }
            }
        }
        .padding(.horizontal, 18)
        .padding(.top, 6)
    }
}

private struct ChatHeaderGlassButton<Icon: View>: View {
    var accessibilityLabel: String
    var action: () -> Void
    @ViewBuilder var icon: () -> Icon

    var body: some View {
        Button(action: action) {
            icon()
                .frame(width: 44, height: 44)
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .glassEffect(.regular.tint(.white.opacity(0.42)).interactive(), in: Circle())
        .accessibilityLabel(accessibilityLabel)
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
