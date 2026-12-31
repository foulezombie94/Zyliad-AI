import SwiftUI

struct ChatHomeView: View {
    var body: some View {
        ZStack {
            ClaudeTheme.background.ignoresSafeArea()
            Text("How can I help you today?")
                .font(ClaudeTheme.greetingFont)
                .foregroundStyle(ClaudeTheme.greeting)
        }
    }
}
