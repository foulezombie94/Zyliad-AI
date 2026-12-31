import SwiftUI

struct ChatTranscriptView: View {
    var store: ChatConversationStore
    var onBackgroundTap: () -> Void = {}

    @State private var preferences = AppPreferences.shared

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 14) {
                    ForEach(store.messages) { turn in
                        bubble(for: turn)
                            .id(turn.id)
                    }

                    if store.isSending {
                        HStack(spacing: 8) {
                            ProgressView()
                                .controlSize(.small)
                            Text(preferences.text("Zyliad écrit…", "Zyliad is writing…"))
                                .font(.system(size: 15))
                                .foregroundStyle(ClaudeTheme.placeholder)
                        }
                        .padding(.horizontal, 4)
                        .id("sending")
                    }

                    if let chatError = store.chatError, !chatError.isEmpty {
                        Text(chatError)
                            .font(.system(size: 15))
                            .foregroundStyle(Color.red.opacity(0.82))
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(.horizontal, 4)
                            .id("chat-error")
                    }

                    if !store.suggestions.isEmpty, !store.isSending {
                        suggestionsRow
                    }
                }
                .padding(.horizontal, 18)
                .padding(.top, 12)
                .padding(.bottom, 18)
            }
            .scrollDismissesKeyboard(.interactively)
            .onTapGesture(perform: onBackgroundTap)
            .onChange(of: store.messages.count) { _, _ in
                scrollToBottom(proxy)
            }
            .onChange(of: store.isSending) { _, _ in
                scrollToBottom(proxy)
            }
            .onChange(of: store.chatError) { _, _ in
                scrollToBottom(proxy)
            }
        }
    }

    private func bubble(for turn: ChatTurn) -> some View {
        HStack {
            if turn.isUser { Spacer(minLength: 48) }
            Text(turn.content)
                .font(.system(size: 17))
                .foregroundStyle(ClaudeTheme.icon)
                .padding(.horizontal, 14)
                .padding(.vertical, 10)
                .background(
                    RoundedRectangle(cornerRadius: 20, style: .continuous)
                        .fill(turn.isUser ? ClaudeTheme.userBubble : Color.white.opacity(0.72))
                )
                .overlay {
                    RoundedRectangle(cornerRadius: 20, style: .continuous)
                        .strokeBorder(ClaudeChrome.hairline, lineWidth: 0.5)
                }
            if !turn.isUser { Spacer(minLength: 48) }
        }
        .frame(maxWidth: .infinity, alignment: turn.isUser ? .trailing : .leading)
        .accessibilityLabel(
            turn.isUser
                ? preferences.text("Vous", "You")
                : "Zyliad"
        )
    }

    private var suggestionsRow: some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(store.suggestions, id: \.self) { suggestion in
                Text(suggestion)
                    .font(.system(size: 14))
                    .foregroundStyle(ClaudeChrome.sidebarRow)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 8)
                    .background(
                        Capsule(style: .continuous)
                            .fill(Color.white.opacity(0.7))
                    )
            }
        }
    }

    private func scrollToBottom(_ proxy: ScrollViewProxy) {
        withAnimation(.snappy(duration: 0.22)) {
            if let last = store.messages.last {
                proxy.scrollTo(last.id, anchor: .bottom)
            } else if store.chatError != nil {
                proxy.scrollTo("chat-error", anchor: .bottom)
            } else if store.isSending {
                proxy.scrollTo("sending", anchor: .bottom)
            }
        }
    }
}
