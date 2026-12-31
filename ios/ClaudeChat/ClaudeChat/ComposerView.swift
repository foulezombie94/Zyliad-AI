import SwiftUI

struct ComposerView: View {
    @Binding var text: String

    var placeholder: String? = nil
    var isConversationActive: Bool = false
    var modelLabel: String? = nil
    var onSend: (() -> Void)? = nil
    var onPlus: (() -> Void)? = nil
    var onMic: (() -> Void)? = nil
    var onVoice: (() -> Void)? = nil

    @FocusState private var isFocused: Bool
    @Namespace private var glassNamespace

    init(
        text: Binding<String>,
        placeholder: String? = nil,
        isConversationActive: Bool = false,
        modelLabel: String? = nil,
        onSend: (() -> Void)? = nil,
        onPlus: (() -> Void)? = nil,
        onMic: (() -> Void)? = nil,
        onVoice: (() -> Void)? = nil
    ) {
        self._text = text
        self.placeholder = placeholder
        self.isConversationActive = isConversationActive
        self.modelLabel = modelLabel
        self.onSend = onSend
        self.onPlus = onPlus
        self.onMic = onMic
        self.onVoice = onVoice
    }

    var body: some View {
        GlassEffectContainer(spacing: 18) {
            Group {
                if isExpanded {
                    expandedComposer
                } else {
                    arrivalComposer
                }
            }
        }
        .padding(.horizontal, ComposerMetrics.screenInset)
        .padding(.bottom, 8)
        .animation(.snappy(duration: 0.28), value: isExpanded)
        .animation(.snappy(duration: 0.22), value: hasText)
    }

    private var arrivalComposer: some View {
        HStack(spacing: 2) {
            ComposerPlusButton(filled: false, action: handlePlus)

            composerField(lineLimit: 1...1)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.leading, 2)

            ComposerMicButton(action: handleMic)
            ComposerTrailingButton(hasText: hasText, onSend: handleSend, onVoice: handleVoice)
        }
        .padding(.leading, 6)
        .padding(.trailing, 8)
        .frame(minHeight: ComposerMetrics.pillHeight)
        .background { composerSurface(in: Capsule()) }
        .glassEffect(.regular.interactive(), in: Capsule())
        .glassEffectID("composer", in: glassNamespace)
        .overlay {
            Capsule()
                .strokeBorder(ComposerPalette.hairline, lineWidth: 0.5)
                .allowsHitTesting(false)
        }
        .shadow(color: ComposerPalette.shadow, radius: 18, y: 6)
        .contentShape(Capsule())
        .onTapGesture { isFocused = true }
    }

    private var expandedComposer: some View {
        let shape = RoundedRectangle(cornerRadius: ComposerMetrics.expandedCornerRadius, style: .continuous)

        return VStack(alignment: .leading, spacing: 14) {
            composerField(lineLimit: 1...6)
                .padding(.horizontal, 8)
                .frame(maxWidth: .infinity, minHeight: 24, alignment: .leading)

            HStack(spacing: ComposerMetrics.rowSpacing) {
                ComposerPlusButton(filled: true, action: handlePlus)
                ComposerModelChip(label: resolvedModelLabel)
                Spacer(minLength: 8)
                ComposerMicButton(action: handleMic)
                ComposerTrailingButton(hasText: hasText, onSend: handleSend, onVoice: handleVoice)
            }
        }
        .padding(.horizontal, ComposerMetrics.expandedHorizontalPadding)
        .padding(.top, ComposerMetrics.expandedTopPadding)
        .padding(.bottom, ComposerMetrics.expandedBottomPadding)
        .background { composerSurface(in: shape) }
        .glassEffect(.regular.interactive(), in: shape)
        .glassEffectID("composer", in: glassNamespace)
        .overlay {
            shape.strokeBorder(ComposerPalette.hairline, lineWidth: 0.5)
                .allowsHitTesting(false)
        }
        .shadow(color: ComposerPalette.shadow, radius: 20, y: 8)
        .contentShape(shape)
        .onTapGesture { isFocused = true }
    }

    private func composerField(lineLimit: ClosedRange<Int>) -> some View {
        TextField(
            "",
            text: $text,
            prompt: Text(resolvedPlaceholder)
                .foregroundStyle(ClaudeTheme.placeholder),
            axis: .vertical
        )
        .font(ClaudeTheme.composerFont)
        .foregroundStyle(ClaudeTheme.icon)
        .textFieldStyle(.plain)
        .lineLimit(lineLimit)
        .focused($isFocused)
        .submitLabel(.send)
        .onSubmit(handleSend)
        .accessibilityLabel(resolvedPlaceholder)
    }

    private func composerSurface<S: InsettableShape>(in shape: S) -> some View {
        ZStack {
            shape.fill(.ultraThinMaterial)
            shape.fill(ClaudeTheme.composerFill)
        }
    }

    private var isExpanded: Bool {
        isConversationActive || isFocused || hasText
    }

    private var hasText: Bool {
        !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    private var resolvedPlaceholder: String {
        if let placeholder, !placeholder.isEmpty {
            return placeholder
        }
        return isConversationActive ? "Reply to Claude" : "Chat with Claude"
    }

    private var resolvedModelLabel: String {
        if let modelLabel, !modelLabel.isEmpty {
            return modelLabel
        }
        return isConversationActive ? "Opus" : "Sonnet 4.6 Low"
    }

    private func handlePlus() {
        onPlus?()
    }

    private func handleMic() {
        onMic?()
    }

    private func handleVoice() {
        onVoice?()
    }

    private func handleSend() {
        guard hasText else { return }
        onSend?()
    }
}

#Preview("Arrival") {
    @Previewable @State var text = ""
    ZStack(alignment: .bottom) {
        ClaudeTheme.background.ignoresSafeArea()
        VStack(spacing: 16) {
            Spacer()
            Image(systemName: "sparkle")
                .font(.system(size: 28))
                .foregroundStyle(ClaudeTheme.spark)
            Text("How can I help you today?")
                .font(ClaudeTheme.greetingFont)
                .foregroundStyle(ClaudeTheme.greeting)
            Spacer()
            ComposerView(text: $text)
        }
    }
}

#Preview("Arrival focused-ready") {
    @Previewable @State var text = ""
    ZStack(alignment: .bottom) {
        ClaudeTheme.background.ignoresSafeArea()
        ComposerView(text: $text)
    }
}

#Preview("Conversation empty") {
    @Previewable @State var text = ""
    ZStack(alignment: .bottom) {
        ClaudeTheme.background.ignoresSafeArea()
        ComposerView(
            text: $text,
            isConversationActive: true,
            modelLabel: "Sonnet 4.6 Low"
        )
    }
}

#Preview("Conversation with text") {
    @Previewable @State var text = "Can you draft a short reply?"
    ZStack(alignment: .bottom) {
        ClaudeTheme.background.ignoresSafeArea()
        ComposerView(
            text: $text,
            isConversationActive: true,
            modelLabel: "Opus"
        )
    }
}
