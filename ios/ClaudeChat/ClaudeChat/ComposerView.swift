import SwiftUI

struct ComposerView: View {
    @Binding var text: String
    var focused: FocusState<Bool>.Binding

    var placeholder: String? = nil
    var isConversationActive: Bool = false
    var modelLabel: String? = nil
    var onSend: (() -> Void)? = nil
    var onPlus: (() -> Void)? = nil
    var onMic: (() -> Void)? = nil
    var onVoice: (() -> Void)? = nil
    var onModel: (() -> Void)? = nil

    @State private var preferences = AppPreferences.shared
    @Namespace private var glassNamespace

    init(
        text: Binding<String>,
        focused: FocusState<Bool>.Binding,
        placeholder: String? = nil,
        isConversationActive: Bool = false,
        modelLabel: String? = nil,
        onSend: (() -> Void)? = nil,
        onPlus: (() -> Void)? = nil,
        onMic: (() -> Void)? = nil,
        onVoice: (() -> Void)? = nil,
        onModel: (() -> Void)? = nil
    ) {
        self._text = text
        self.focused = focused
        self.placeholder = placeholder
        self.isConversationActive = isConversationActive
        self.modelLabel = modelLabel
        self.onSend = onSend
        self.onPlus = onPlus
        self.onMic = onMic
        self.onVoice = onVoice
        self.onModel = onModel
    }

    var body: some View {
        GlassEffectContainer(spacing: 18) {
            composerBody
        }
        .padding(.horizontal, ComposerMetrics.screenInset)
        .padding(.bottom, 8)
        .animation(.snappy(duration: 0.28), value: isExpanded)
        .animation(.snappy(duration: 0.22), value: hasText)
    }

    private var composerBody: some View {
        let shape = isExpanded
            ? AnyInsettableShape(RoundedRectangle(cornerRadius: ComposerMetrics.expandedCornerRadius, style: .continuous))
            : AnyInsettableShape(Capsule())

        return VStack(alignment: .leading, spacing: isExpanded ? 14 : 0) {
            HStack(spacing: 2) {
                if !isExpanded {
                    ComposerPlusButton(filled: false, action: handlePlus)
                }

                composerField
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.leading, isExpanded ? 8 : 2)
                    .padding(.trailing, isExpanded ? 8 : 0)

                if !isExpanded {
                    ComposerMicButton(action: handleMic)
                    ComposerTrailingButton(hasText: hasText, onSend: handleSend, onVoice: handleVoice)
                }
            }

            if isExpanded {
                HStack(spacing: ComposerMetrics.rowSpacing) {
                    ComposerPlusButton(filled: true, action: handlePlus)
                    ComposerModelChip(label: resolvedModelLabel, action: handleModel)
                    Spacer(minLength: 8)
                    ComposerMicButton(action: handleMic)
                    ComposerTrailingButton(hasText: hasText, onSend: handleSend, onVoice: handleVoice)
                }
            }
        }
        .padding(.leading, isExpanded ? ComposerMetrics.expandedHorizontalPadding : 6)
        .padding(.trailing, isExpanded ? ComposerMetrics.expandedHorizontalPadding : 8)
        .padding(.top, isExpanded ? ComposerMetrics.expandedTopPadding : 0)
        .padding(.bottom, isExpanded ? ComposerMetrics.expandedBottomPadding : 0)
        .frame(minHeight: isExpanded ? nil : ComposerMetrics.pillHeight)
        .background { composerSurface(in: shape) }
        .glassEffect(.regular.interactive(), in: shape)
        .glassEffectID("composer", in: glassNamespace)
        .overlay {
            shape.strokeBorder(ComposerPalette.hairline, lineWidth: 0.5)
                .allowsHitTesting(false)
        }
        .shadow(color: ComposerPalette.shadow, radius: isExpanded ? 20 : 18, y: isExpanded ? 8 : 6)
        .contentShape(shape)
        .onTapGesture {
            focused.wrappedValue = true
        }
    }

    private var composerField: some View {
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
        .lineLimit(isExpanded ? 1...6 : 1...1)
        .focused(focused)
        .submitLabel(.send)
        .onSubmit(handleSend)
        .accessibilityLabel(resolvedPlaceholder)
        .accessibilityIdentifier("composer-field")
    }

    private func composerSurface(in shape: AnyInsettableShape) -> some View {
        ZStack {
            shape.fill(.ultraThinMaterial)
            shape.fill(ClaudeTheme.composerFill)
        }
    }

    private var isExpanded: Bool {
        isConversationActive || focused.wrappedValue || hasText
    }

    private var hasText: Bool {
        !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    private var resolvedPlaceholder: String {
        if let placeholder, !placeholder.isEmpty {
            return placeholder
        }
        return isConversationActive
            ? preferences.text("Répondre à Zyliad", "Reply to Zyliad")
            : preferences.text("Discuter avec Zyliad", "Chat with Zyliad")
    }

    private var resolvedModelLabel: String {
        if let modelLabel, !modelLabel.isEmpty {
            return modelLabel
        }
        return "Zyliad"
    }

    private func handlePlus() {
        onPlus?()
    }

    private func handleModel() {
        onModel?()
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

/// Type-erased insettable shape so the composer can morph between capsule and rounded rect
/// without swapping the text field out of the hierarchy.
private struct AnyInsettableShape: InsettableShape {
    private let pathBuilder: @Sendable (CGRect) -> Path
    private let insetBuilder: @Sendable (CGFloat) -> AnyInsettableShape

    init<S: InsettableShape>(_ shape: S) {
        pathBuilder = { rect in shape.path(in: rect) }
        insetBuilder = { amount in AnyInsettableShape(shape.inset(by: amount)) }
    }

    func path(in rect: CGRect) -> Path {
        pathBuilder(rect)
    }

    func inset(by amount: CGFloat) -> AnyInsettableShape {
        insetBuilder(amount)
    }
}

#Preview("Arrival") {
    @Previewable @State var text = ""
    @Previewable @FocusState var focused: Bool
    ZStack(alignment: .bottom) {
        ClaudeTheme.background.ignoresSafeArea()
        VStack(spacing: 16) {
            Spacer()
            Image(systemName: "sparkle")
                .font(.system(size: 28))
                .foregroundStyle(ClaudeTheme.spark)
            Text(AppPreferences.shared.text("Comment puis-je vous aider ?", "How can I help you today?"))
                .font(ClaudeTheme.greetingFont)
                .foregroundStyle(ClaudeTheme.greeting)
            Spacer()
            ComposerView(text: $text, focused: $focused)
        }
    }
}

#Preview("Conversation empty") {
    @Previewable @State var text = ""
    @Previewable @FocusState var focused: Bool
    ZStack(alignment: .bottom) {
        ClaudeTheme.background.ignoresSafeArea()
        ComposerView(
            text: $text,
            focused: $focused,
            isConversationActive: true,
            modelLabel: "Zyliad"
        )
    }
}
