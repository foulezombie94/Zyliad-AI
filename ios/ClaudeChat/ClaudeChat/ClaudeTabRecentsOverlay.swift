import SwiftUI

struct ClaudeTabRecentsOverlay: View {
    let tab: ClaudeTab
    var onSelect: (ClaudeTabRecentItem) -> Void
    var onNewItem: () -> Void
    var onDismiss: () -> Void
    @State private var preferences = AppPreferences.shared

    var body: some View {
        ZStack(alignment: .bottom) {
            Color.black.opacity(0.12)
                .ignoresSafeArea()
                .onTapGesture(perform: onDismiss)

            VStack(alignment: .leading, spacing: 0) {
                Text(tab.title)
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(ClaudeChrome.sidebarMuted)
                    .accessibilityAddTraits(.isHeader)
                    .id(preferences.language)
                    .padding(.horizontal, 16)
                    .padding(.top, 14)
                    .padding(.bottom, 8)

                ForEach(tab.recentItems) { item in
                    Button {
                        onSelect(item)
                    } label: {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(item.title)
                                .font(.system(size: 16, weight: .medium))
                                .foregroundStyle(ClaudeChrome.sidebarRow)
                            Text(item.subtitle)
                                .font(.system(size: 13))
                                .foregroundStyle(ClaudeChrome.sidebarMuted)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.horizontal, 16)
                        .padding(.vertical, 10)
                    }
                    .buttonStyle(.plain)
                }

                Divider().opacity(0.5)

                Button(action: onNewItem) {
                    Text(tab.newItemTitle)
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(ClaudeTheme.spark)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.horizontal, 16)
                        .padding(.vertical, 14)
                }
                .buttonStyle(.plain)
            }
            .background(
                RoundedRectangle(cornerRadius: 22, style: .continuous)
                    .fill(Color.white.opacity(0.96))
                    .shadow(color: .black.opacity(0.12), radius: 24, y: 8)
            )
            .padding(.horizontal, 16)
            .padding(.bottom, 86)
        }
        .transition(.opacity.combined(with: .move(edge: .bottom)))
    }
}
