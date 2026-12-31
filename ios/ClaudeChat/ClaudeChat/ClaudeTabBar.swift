import SwiftUI
import UIKit

struct ClaudeTabBar: View {
    @Binding var selection: ClaudeTab
    var onLongPress: ((ClaudeTab) -> Void)? = nil

    @Namespace private var pillNamespace
    @State private var dragTab: ClaudeTab?
    @State private var preferences = AppPreferences.shared

    var body: some View {
        GeometryReader { proxy in
            HStack(spacing: 0) {
                ForEach(ClaudeTab.allCases) { tab in
                    tabButton(tab)
                }
            }
            .padding(.horizontal, 18)
            .padding(.top, 6)
            .padding(.bottom, 4)
            .frame(width: proxy.size.width, height: proxy.size.height)
            .contentShape(Rectangle())
            .gesture(slideGesture(width: proxy.size.width))
        }
        .frame(height: 54)
        .background(ClaudeTheme.background)
        .accessibilityElement(children: .contain)
        .accessibilityLabel(preferences.text("Onglets", "Tabs"))
    }

    private func tabButton(_ tab: ClaudeTab) -> some View {
        let selected = selection == tab
        return Button {
            select(tab)
        } label: {
            ZStack {
                if selected {
                    Capsule(style: .continuous)
                        .fill(ClaudeChrome.tabPill)
                        .matchedGeometryEffect(id: "selected-pill", in: pillNamespace)
                        .frame(width: 68, height: 38)
                }
                ClaudeTabIcon(tab: tab, selected: selected)
            }
            .frame(maxWidth: .infinity)
            .frame(height: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .simultaneousGesture(
            LongPressGesture(minimumDuration: 0.45).onEnded { _ in
                onLongPress?(tab)
            }
        )
        .accessibilityLabel(tab.title)
        .accessibilityAddTraits(selected ? [.isSelected] : [])
    }

    private func slideGesture(width: CGFloat) -> some Gesture {
        DragGesture(minimumDistance: 12)
            .onChanged { value in
                let tab = tab(at: value.location.x, width: width)
                if dragTab != tab {
                    dragTab = tab
                    select(tab)
                }
            }
            .onEnded { _ in
                dragTab = nil
            }
    }

    private func tab(at x: CGFloat, width: CGFloat) -> ClaudeTab {
        let tabs = ClaudeTab.allCases
        let usable = max(width - 36, 1)
        let index = min(max(Int((x - 18) / (usable / CGFloat(tabs.count))), 0), tabs.count - 1)
        return tabs[index]
    }

    private func select(_ tab: ClaudeTab) {
        guard selection != tab else { return }
        withAnimation(.snappy(duration: 0.22)) {
            selection = tab
        }
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
    }
}

#Preview {
    struct PreviewHost: View {
        @State private var tab: ClaudeTab = .chat
        var body: some View {
            VStack {
                Spacer()
                ClaudeTabBar(selection: $tab)
            }
            .background(ClaudeTheme.background)
        }
    }
    return PreviewHost()
}
