import SwiftUI

struct ChatHomeView: View {
    var onMenu: () -> Void = {}
    var onBackgroundTap: () -> Void = {}
    var store: ChatConversationStore = .shared

    @State private var preferences = AppPreferences.shared

    var body: some View {
        ZStack {
            ClaudeTheme.background
                .ignoresSafeArea()

            VStack(spacing: 0) {
                ChatHeader(onMenu: onMenu)

                if store.isConversationActive {
                    ChatTranscriptView(store: store, onBackgroundTap: onBackgroundTap)
                } else {
                    Spacer(minLength: 0)

                    VStack(spacing: 14) {
                        ZyliadMark(size: 34)
                        Text(preferences.text("Comment puis-je vous aider ?", "How can I help you today?"))
                            .font(ClaudeTheme.greetingFont)
                            .foregroundStyle(ClaudeTheme.greeting)
                            .multilineTextAlignment(.center)
                    }
                    .offset(y: -18)

                    Spacer(minLength: 0)
                }
            }
        }
        .contentShape(Rectangle())
        .onTapGesture(perform: onBackgroundTap)
    }
}

#Preview {
    ChatHomeView()
}
