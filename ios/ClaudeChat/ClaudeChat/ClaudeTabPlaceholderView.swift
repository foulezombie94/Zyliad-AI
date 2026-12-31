import SwiftUI

struct ClaudeTabPlaceholderView: View {
    let tab: ClaudeTab

    var body: some View {
        VStack(spacing: 10) {
            ClaudeTabIcon(tab: tab, selected: true)
                .scaleEffect(1.35)
            Text(tab.title)
                .font(.system(size: 28, weight: .regular, design: .serif))
                .foregroundStyle(ClaudeTheme.greeting)
            Text(placeholderCopy)
                .font(.system(size: 16))
                .foregroundStyle(ClaudeTheme.placeholder)
                .multilineTextAlignment(.center)
                .padding(.horizontal, 36)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(ClaudeTheme.background)
    }

    private var placeholderCopy: String {
        switch tab {
        case .chat:
            "How can I help you today?"
        case .projects:
            "Pinned work and projects waiting on you."
        case .code:
            "Start a session on one of your devices."
        case .artifacts:
            "Documents, decks, and other things Zyliad AI made."
        }
    }
}
