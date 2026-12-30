import SwiftUI

struct RootView: View {
    @State private var tab: AppTab = .ask
    @State private var draft = ""
    @State private var modeLabel = "Expert"
    @State private var sidebarOpen = false
    @State private var searchQuery = ""
    @State private var selectedBotID = "main"
    @State private var banner: String?
    @State private var speaking = false
    @State private var sidebarDrag: CGFloat = 0

    var body: some View {
        ZStack(alignment: .leading) {
            HomeView(
                tab: $tab,
                draft: $draft,
                modeLabel: $modeLabel,
                onMenu: { toggleSidebar() },
                onBell: { showBanner("Aucune notification") },
                onSpeak: { speaking = true },
                onCreateVideos: {
                    tab = .imagine
                    draft = "Create a short video: "
                },
                onEditImage: {
                    tab = .imagine
                    draft = "Edit this image: "
                }
            )
            .preferredColorScheme(.light)

            if sidebarOpen {
                Color.black.opacity(0.28)
                    .ignoresSafeArea()
                    .onTapGesture { closeSidebar() }

                GeometryReader { proxy in
                    let width = min(proxy.size.width - 56, proxy.size.width * 0.88)
                    HStack(spacing: 0) {
                        SidebarView(
                            query: $searchQuery,
                            selectedBotID: $selectedBotID,
                            chats: SampleData.chats,
                            onClose: { closeSidebar() },
                            onNewChat: {
                                draft = ""
                                tab = .ask
                                closeSidebar()
                            },
                            onSelectChat: { chat in
                                draft = chat.title
                                tab = .ask
                                closeSidebar()
                            }
                        )
                        .frame(width: width)
                        .offset(x: min(0, sidebarDrag))
                        .simultaneousGesture(closeDrag)

                        Color.clear
                            .contentShape(Rectangle())
                            .onTapGesture { closeSidebar() }
                            .accessibilityLabel("Fermer en touchant à côté")
                            .accessibilityAddTraits(.isButton)
                    }
                }
                .transition(.move(edge: .leading))
                .preferredColorScheme(.dark)
            }

            if speaking {
                speakOverlay
            }

            if let banner {
                VStack {
                    Text(banner)
                        .font(.system(size: 14, weight: .medium))
                        .foregroundStyle(.white)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 10)
                        .background(.black.opacity(0.82), in: Capsule())
                        .padding(.top, 56)
                    Spacer()
                }
                .transition(.opacity)
            }
        }
        .animation(.easeOut(duration: 0.22), value: sidebarOpen)
    }

    private var speakOverlay: some View {
        ZStack {
            Color.black.opacity(0.45).ignoresSafeArea()
            VStack(spacing: 18) {
                WaveformIcon(color: .white)
                    .scaleEffect(1.6)
                Text("Speak")
                    .font(.system(size: 22, weight: .semibold))
                    .foregroundStyle(.white)
                Button("Fermer") { speaking = false }
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(.black)
                    .padding(.horizontal, 18)
                    .padding(.vertical, 10)
                    .background(.white, in: Capsule())
            }
            .padding(28)
            .background(Color(red: 0.12, green: 0.12, blue: 0.12), in: RoundedRectangle(cornerRadius: 24, style: .continuous))
        }
    }

    private var closeDrag: some Gesture {
        DragGesture(minimumDistance: 16)
            .onChanged { value in
                guard abs(value.translation.width) > abs(value.translation.height) else { return }
                sidebarDrag = min(0, value.translation.width)
            }
            .onEnded { value in
                let horizontal = abs(value.translation.width) > abs(value.translation.height)
                if horizontal && (value.translation.width < -70 || value.predictedEndTranslation.width < -120) {
                    closeSidebar()
                } else {
                    withAnimation(.easeOut(duration: 0.18)) { sidebarDrag = 0 }
                }
            }
    }

    private func toggleSidebar() {
        if sidebarOpen {
            closeSidebar()
        } else {
            openSidebar()
        }
    }

    private func openSidebar() {
        withAnimation(.easeOut(duration: 0.22)) {
            sidebarOpen = true
            sidebarDrag = 0
        }
    }

    private func closeSidebar() {
        withAnimation(.easeOut(duration: 0.22)) {
            sidebarOpen = false
            sidebarDrag = 0
        }
    }

    private func showBanner(_ text: String) {
        banner = text
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.6) {
            if banner == text { banner = nil }
        }
    }
}
