import SwiftUI
import PhotosUI
import UniformTypeIdentifiers

/// Claude iOS "Add to Chat" sheet: rises from the bottom above the composer.
struct AddToChatSheet: View {
    var onClose: () -> Void

    @State private var page: Page = .root
    @State private var webSearchOn = true
    @State private var style: ChatStyle = .normal
    @State private var photoItem: PhotosPickerItem?
    @State private var showPhotos = false
    @State private var showFiles = false
    @State private var showCamera = false

    var body: some View {
        ZStack(alignment: .bottom) {
            Color.black.opacity(0.28)
                .ignoresSafeArea()
                .contentShape(Rectangle())
                .onTapGesture(perform: onClose)

            sheet
                .transition(.move(edge: .bottom).combined(with: .opacity))
        }
        .photosPicker(isPresented: $showPhotos, selection: $photoItem, matching: .images)
        .fileImporter(isPresented: $showFiles, allowedContentTypes: [.item], allowsMultipleSelection: false) { _ in
            onClose()
        }
        .fullScreenCover(isPresented: $showCamera) {
            CameraPicker(onFinish: {
                showCamera = false
                onClose()
            })
            .ignoresSafeArea()
        }
        .onChange(of: photoItem) { _, item in
            if item != nil { onClose() }
        }
    }

    private var sheet: some View {
        VStack(spacing: 0) {
            Capsule()
                .fill(Color.black.opacity(0.18))
                .frame(width: 36, height: 5)
                .padding(.top, 8)
                .padding(.bottom, 6)

            header
                .padding(.horizontal, 16)
                .padding(.bottom, 14)

            Group {
                switch page {
                case .root:
                    rootPage
                case .style:
                    stylePage
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 18)
        }
        .frame(maxWidth: .infinity)
        .background {
            UnevenRoundedRectangle(
                topLeadingRadius: 28,
                bottomLeadingRadius: 0,
                bottomTrailingRadius: 0,
                topTrailingRadius: 28,
                style: .continuous
            )
            .fill(Color(red: 0.976, green: 0.976, blue: 0.972))
            .ignoresSafeArea(edges: .bottom)
        }
        .shadow(color: .black.opacity(0.12), radius: 24, y: -4)
    }

    private var header: some View {
        ZStack {
            Text(page == .root ? "Add to Chat" : "Choose style")
                .font(.system(size: 17, weight: .semibold))
                .foregroundStyle(ClaudeTheme.icon)

            HStack {
                Button(action: headerLeadingAction) {
                    Image(systemName: page == .root ? "xmark" : "chevron.left")
                        .font(.system(size: 15, weight: .semibold))
                        .foregroundStyle(ClaudeTheme.icon)
                        .frame(width: 36, height: 36)
                        .background(Circle().fill(Color.white))
                        .shadow(color: .black.opacity(0.06), radius: 4, y: 1)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(page == .root ? "Close" : "Back")

                Spacer()
            }
        }
    }

    private var rootPage: some View {
        VStack(spacing: 14) {
            HStack(spacing: 10) {
                attachmentTile(title: "Camera", systemName: "camera") {
                    showCamera = true
                }
                attachmentTile(title: "Photos", systemName: "photo") {
                    showPhotos = true
                }
                attachmentTile(title: "Files", systemName: "doc") {
                    showFiles = true
                }
            }

            VStack(spacing: 0) {
                HStack(spacing: 12) {
                    Image(systemName: "globe")
                        .font(.system(size: 17, weight: .regular))
                        .foregroundStyle(ClaudeTheme.icon)
                        .frame(width: 28)
                    Text("Web search")
                        .font(.system(size: 17))
                        .foregroundStyle(ClaudeTheme.icon)
                    Spacer()
                    Toggle("", isOn: $webSearchOn)
                        .labelsHidden()
                        .tint(Color(red: 0.20, green: 0.48, blue: 0.96))
                }
                .padding(.horizontal, 14)
                .frame(height: 52)

                Divider().padding(.leading, 54)

                Button {
                    withAnimation(.snappy(duration: 0.22)) { page = .style }
                } label: {
                    HStack(spacing: 12) {
                        Image(systemName: "leaf")
                            .font(.system(size: 17, weight: .regular))
                            .foregroundStyle(ClaudeTheme.icon)
                            .frame(width: 28)
                        Text("Choose style")
                            .font(.system(size: 17))
                            .foregroundStyle(ClaudeTheme.icon)
                        Spacer()
                        Text(style.title)
                            .font(.system(size: 17))
                            .foregroundStyle(ClaudeTheme.placeholder)
                        Image(systemName: "chevron.right")
                            .font(.system(size: 13, weight: .semibold))
                            .foregroundStyle(ClaudeTheme.placeholder)
                    }
                    .padding(.horizontal, 14)
                    .frame(height: 52)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
            .background {
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .fill(Color.white)
            }
        }
    }

    private var stylePage: some View {
        VStack(spacing: 0) {
            ForEach(ChatStyle.allCases) { option in
                Button {
                    style = option
                    withAnimation(.snappy(duration: 0.22)) { page = .root }
                } label: {
                    HStack(alignment: .top, spacing: 12) {
                        VStack(alignment: .leading, spacing: 3) {
                            Text(option.title)
                                .font(.system(size: 17, weight: .semibold))
                                .foregroundStyle(ClaudeTheme.icon)
                            Text(option.subtitle)
                                .font(.system(size: 14))
                                .foregroundStyle(ClaudeTheme.placeholder)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        Spacer(minLength: 8)
                        if style == option {
                            Image(systemName: "checkmark")
                                .font(.system(size: 15, weight: .semibold))
                                .foregroundStyle(Color(red: 0.20, green: 0.48, blue: 0.96))
                                .padding(.top, 2)
                        }
                    }
                    .padding(.horizontal, 4)
                    .padding(.vertical, 12)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)

                if option != ChatStyle.allCases.last {
                    Divider()
                }
            }
        }
    }

    private func attachmentTile(title: String, systemName: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 8) {
                Image(systemName: systemName)
                    .font(.system(size: 22, weight: .regular))
                    .foregroundStyle(ClaudeTheme.icon)
                Text(title)
                    .font(.system(size: 15, weight: .medium))
                    .foregroundStyle(ClaudeTheme.icon)
            }
            .frame(maxWidth: .infinity)
            .frame(height: 92)
            .background {
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .fill(Color(red: 0.925, green: 0.922, blue: 0.914))
            }
        }
        .buttonStyle(.plain)
        .accessibilityLabel(title)
    }

    private func headerLeadingAction() {
        if page == .style {
            withAnimation(.snappy(duration: 0.22)) { page = .root }
        } else {
            onClose()
        }
    }

    private enum Page {
        case root
        case style
    }
}

private enum ChatStyle: String, CaseIterable, Identifiable {
    case normal
    case learning
    case concise
    case explanatory
    case formal

    var id: String { rawValue }

    var title: String {
        switch self {
        case .normal: "Normal"
        case .learning: "Learning"
        case .concise: "Concise"
        case .explanatory: "Explanatory"
        case .formal: "Formal"
        }
    }

    var subtitle: String {
        switch self {
        case .normal: "Default responses from Claude"
        case .learning: "Patient, educational responses that build understanding"
        case .concise: "Shorter responses & more messages"
        case .explanatory: "Educational responses for learning"
        case .formal: "Clear and well-structured responses"
        }
    }
}

private struct CameraPicker: UIViewControllerRepresentable {
    var onFinish: () -> Void

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let picker = UIImagePickerController()
        picker.sourceType = UIImagePickerController.isSourceTypeAvailable(.camera) ? .camera : .photoLibrary
        picker.delegate = context.coordinator
        return picker
    }

    func updateUIViewController(_ uiViewController: UIImagePickerController, context: Context) {}

    func makeCoordinator() -> Coordinator {
        Coordinator(onFinish: onFinish)
    }

    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        var onFinish: () -> Void

        init(onFinish: @escaping () -> Void) {
            self.onFinish = onFinish
        }

        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
            onFinish()
        }

        func imagePickerController(
            _ picker: UIImagePickerController,
            didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]
        ) {
            onFinish()
        }
    }
}
