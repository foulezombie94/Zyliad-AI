import SwiftUI

struct ChatHomeView: View {
    var body: some View {
        ZStack {
            ClaudeTheme.background
                .ignoresSafeArea()

            VStack(spacing: 0) {
                ChatHeader()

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

                // Room for the floating composer and four-tab bar owned by other views.
                Color.clear
                    .frame(height: 168)
                    .accessibilityHidden(true)
            }
        }
        .preferredColorScheme(.light)
    }
}

#Preview {
    ChatHomeView()
}
