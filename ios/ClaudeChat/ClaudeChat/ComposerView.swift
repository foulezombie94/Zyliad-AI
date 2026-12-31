import SwiftUI

struct ComposerView: View {
    @Binding var text: String

    var body: some View {
        TextField("Chat with Claude", text: $text)
            .font(ClaudeTheme.composerFont)
            .padding()
    }
}
