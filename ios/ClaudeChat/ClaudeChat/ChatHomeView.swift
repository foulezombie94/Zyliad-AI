import SwiftUI

struct ChatHomeView: View {
    var onMenu: () -> Void = {}
    var onBackgroundTap: () -> Void = {}
    @State private var showSettings = false

    var body: some View {
        ZStack {
            ClaudeTheme.background
                .ignoresSafeArea()

            VStack(spacing: 0) {
                ChatHeader(
                    onMenu: onMenu,
                    onSettings: { showSettings = true }
                )

                Spacer(minLength: 0)

                VStack(spacing: 14) {
                    ClaudeSparkView(size: 34)
                    Text("How can I help you today?")
                        .font(ClaudeTheme.greetingFont)
                        .foregroundStyle(ClaudeTheme.greeting)
                        .multilineTextAlignment(.center)
                }
                .offset(y: -18)

                Spacer(minLength: 0)
            }
        }
        .preferredColorScheme(.light)
        .contentShape(Rectangle())
        .onTapGesture(perform: onBackgroundTap)
        .sheet(isPresented: $showSettings) {
            SettingsView()
        }
    }
}

#Preview {
    ChatHomeView()
}
