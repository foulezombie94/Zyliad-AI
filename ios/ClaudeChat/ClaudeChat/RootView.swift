import SwiftUI
import UIKit

struct RootView: View {
    @State private var selectedTab: ClaudeTab = .chat
    @State private var composerText = ""
    @State private var sidebarOpen = false
    @State private var recentsTab: ClaudeTab?
    @State private var dragOffset: CGFloat = 0
    @State private var showSettings = false
    @State private var showAddToChat = false
    @State private var keyboardVisible = false
    @FocusState private var composerFocused: Bool
    @State private var preferences = AppPreferences.shared
    @State private var store = ChatConversationStore.shared

    var body: some View {
        GeometryReader { proxy in
            let sidebarWidth = min(proxy.size.width * 0.84, 360)
            let reveal = sidebarReveal(width: sidebarWidth)

            ZStack(alignment: .leading) {
                ClaudeTheme.background.ignoresSafeArea()

                SidebarView(
                    onClose: closeSidebar,
                    onSelectTab: { tab in
                        selectedTab = tab
                        closeSidebar()
                    },
                    onNewChat: {
                        selectedTab = .chat
                        composerText = ""
                        store.clearConversation()
                        closeSidebar()
                    },
                    onSettings: {
                        closeSidebar()
                        showSettings = true
                    }
                )
                .frame(width: sidebarWidth)
                .opacity(reveal > 8 ? 1 : 0)
                .allowsHitTesting(reveal > 8)
                .accessibilityHidden(reveal <= 8)

                mainShell
                    .frame(width: proxy.size.width, height: proxy.size.height)
                    .background(ClaudeTheme.background)
                    .clipShape(RoundedRectangle(cornerRadius: reveal > 1 ? 28 : 0, style: .continuous))
                    .shadow(color: .black.opacity(reveal > 1 ? 0.16 : 0), radius: 24, x: -6, y: 0)
                    .overlay {
                        if reveal > 1 {
                            Color.black.opacity(0.001)
                                .onTapGesture(perform: closeSidebar)
                        }
                    }
                    .offset(x: reveal)

                if let recentsTab {
                    ClaudeTabRecentsOverlay(
                        tab: recentsTab,
                        onSelect: { _ in
                            selectedTab = recentsTab
                            self.recentsTab = nil
                        },
                        onNewItem: {
                            if recentsTab == .chat {
                                store.clearConversation()
                                composerText = ""
                            }
                            selectedTab = recentsTab
                            self.recentsTab = nil
                        },
                        onDismiss: { self.recentsTab = nil }
                    )
                }

                if showAddToChat {
                    AddToChatSheet(onClose: closeAddToChat)
                        .zIndex(2)
                }
            }
            .gesture(sidebarDrag(width: sidebarWidth))
        }
        .sheet(isPresented: $showSettings) {
            SettingsView()
        }
        .preferredColorScheme(preferences.appearance.colorScheme)
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in
            keyboardVisible = true
        }
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)) { _ in
            keyboardVisible = false
        }
        .onChange(of: selectedTab) { _, _ in
            composerFocused = false
            showAddToChat = false
        }
        .onChange(of: showSettings) { _, isPresented in
            if !isPresented {
                Task { await store.refreshProjects() }
            }
        }
        .task {
            await store.refreshProjects()
        }
    }

    private var mainShell: some View {
        ZStack(alignment: .top) {
            VStack(spacing: 0) {
                tabContent
                    .frame(maxWidth: .infinity, maxHeight: .infinity)

                if selectedTab == .chat {
                    ComposerView(
                        text: $composerText,
                        focused: $composerFocused,
                        isConversationActive: store.isConversationActive,
                        onSend: sendComposer,
                        onPlus: openAddToChat
                    )
                        .padding(.bottom, keyboardVisible ? 0 : 4)
                }

                if !keyboardVisible && !showAddToChat {
                    ClaudeTabBar(selection: $selectedTab) { tab in
                        recentsTab = tab
                        if preferences.hapticsEnabled {
                            UIImpactFeedbackGenerator(style: .medium).impactOccurred()
                        }
                    }
                }
            }
            .background(ClaudeTheme.background.ignoresSafeArea())

            if selectedTab != .chat {
                menuButton
            }
        }
    }

    @ViewBuilder
    private var tabContent: some View {
        switch selectedTab {
        case .chat:
            ChatHomeView(
                onMenu: toggleSidebar,
                onBackgroundTap: { composerFocused = false },
                store: store
            )
        case .projects, .code, .artifacts:
            ClaudeTabPlaceholderView(tab: selectedTab)
        }
    }

    private var menuButton: some View {
        HStack {
            GlassCircleButton(accessibilityLabel: preferences.text("Menu", "Menu"), action: toggleSidebar) {
                ChatHeaderMenuIcon()
            }
            Spacer()
        }
        .padding(.leading, 16)
        .padding(.top, 8)
    }

    private func sidebarReveal(width: CGFloat) -> CGFloat {
        let base = sidebarOpen ? width : 0
        return min(max(base + dragOffset, 0), width)
    }

    private func sidebarDrag(width: CGFloat) -> some Gesture {
        DragGesture(minimumDistance: 16, coordinateSpace: .local)
            .onChanged { value in
                let horizontal = value.translation.width
                let vertical = abs(value.translation.height)
                guard abs(horizontal) > vertical else { return }
                if sidebarOpen {
                    dragOffset = min(0, horizontal)
                } else if value.startLocation.x < 28 {
                    dragOffset = max(0, horizontal)
                }
            }
            .onEnded { value in
                let reveal = sidebarReveal(width: width)
                let shouldOpen = reveal > width * 0.38 || value.predictedEndTranslation.width > 80
                withAnimation(.snappy(duration: 0.28)) {
                    sidebarOpen = shouldOpen && (sidebarOpen || value.startLocation.x < 28 || value.translation.width > 0)
                    if !sidebarOpen && value.translation.width > 0 && value.startLocation.x >= 28 {
                        sidebarOpen = false
                    }
                    dragOffset = 0
                }
                UIImpactFeedbackGenerator(style: .light).impactOccurred()
            }
    }

    private func toggleSidebar() {
        withAnimation(.snappy(duration: 0.28)) {
            sidebarOpen.toggle()
        }
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
    }

    private func closeSidebar() {
        withAnimation(.snappy(duration: 0.28)) {
            sidebarOpen = false
            dragOffset = 0
        }
    }

    private func openAddToChat() {
        composerFocused = false
        withAnimation(.snappy(duration: 0.28)) {
            showAddToChat = true
        }
    }

    private func closeAddToChat() {
        withAnimation(.snappy(duration: 0.24)) {
            showAddToChat = false
        }
    }

    private func sendComposer() {
        let text = composerText
        Task {
            let accepted = await store.send(text)
            if accepted {
                composerText = ""
            }
        }
    }
}

#Preview {
    RootView()
}
