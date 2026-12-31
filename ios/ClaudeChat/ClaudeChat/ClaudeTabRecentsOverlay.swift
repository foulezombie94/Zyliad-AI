import SwiftUI

struct ClaudeTabRecentsOverlay: View {
    let tab: ClaudeTab
    var onSelect: (ClaudeTabRecentItem) -> Void
    var onNewItem: () -> Void
    var onDismiss: () -> Void
    @State private var preferences = AppPreferences.shared
    @State private var store = ChatConversationStore.shared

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

                overlayBody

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
        .task {
            if tab == .chat || tab == .projects {
                await store.refreshProjects()
            }
        }
    }

    @ViewBuilder
    private var overlayBody: some View {
        let items = tab.recentItems(from: store)
        if tab == .code || tab == .artifacts {
            emptyLabel(
                tab == .code
                    ? preferences.text(
                        "Les sessions Code ne sont pas encore reliées au backend.",
                        "Code sessions are not connected to the backend yet."
                    )
                    : preferences.text(
                        "Les artéfacts ne sont pas encore reliés au backend.",
                        "Artifacts are not connected to the backend yet."
                    )
            )
        } else if store.isLoadingProjects && items.isEmpty {
            emptyLabel(preferences.text("Chargement des projets…", "Loading projects…"))
        } else if let projectsError = store.projectsError, items.isEmpty {
            emptyLabel(projectsError)
        } else if items.isEmpty {
            emptyLabel(preferences.text("Aucun projet pour le moment.", "No projects yet."))
        } else {
            ForEach(items) { item in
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
        }
    }

    private func emptyLabel(_ text: String) -> some View {
        Text(text)
            .font(.system(size: 14))
            .foregroundStyle(ClaudeChrome.sidebarMuted)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
    }
}
