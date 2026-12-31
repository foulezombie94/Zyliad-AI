import SwiftUI

struct ClaudeTabPlaceholderView: View {
    let tab: ClaudeTab
    @State private var preferences = AppPreferences.shared
    @State private var store = ChatConversationStore.shared

    var body: some View {
        Group {
            if tab == .projects {
                projectsBody
            } else {
                placeholderBody
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(ClaudeTheme.background)
        .task {
            if tab == .projects {
                await store.refreshProjects()
            }
        }
    }

    private var placeholderBody: some View {
        VStack(spacing: 10) {
            ClaudeTabIcon(tab: tab, selected: true)
                .scaleEffect(1.35)
            Text(tab.title)
                .font(.system(size: 28, weight: .regular, design: .serif))
                .foregroundStyle(ClaudeTheme.greeting)
            Text(placeholderCopy)
                .font(.system(size: 16))
                .foregroundStyle(ClaudeTheme.placeholder)
                .multilineTextAlignment(.center)
                .padding(.horizontal, 36)
        }
    }

    private var projectsBody: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(tab.title)
                .font(.system(size: 28, weight: .regular, design: .serif))
                .foregroundStyle(ClaudeTheme.greeting)
                .padding(.horizontal, 22)
                .padding(.top, 56)
                .padding(.bottom, 16)

            if store.isLoadingProjects && store.projects.isEmpty {
                statusText(preferences.text("Chargement des projets…", "Loading projects…"))
                Spacer()
            } else if let projectsError = store.projectsError, store.projects.isEmpty {
                statusText(projectsError)
                Spacer()
            } else if store.projects.isEmpty {
                statusText(preferences.text("Aucun projet pour le moment.", "No projects yet."))
                Spacer()
            } else {
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 4) {
                        ForEach(store.projects) { project in
                            VStack(alignment: .leading, spacing: 4) {
                                Text(project.title)
                                    .font(.system(size: 17, weight: .medium))
                                    .foregroundStyle(ClaudeChrome.sidebarRow)
                                Text(SidebarProjectMapping.statusLabel(project.status))
                                    .font(.system(size: 13))
                                    .foregroundStyle(ClaudeChrome.sidebarMuted)
                                if !project.prompt.isEmpty {
                                    Text(project.prompt)
                                        .font(.system(size: 14))
                                        .foregroundStyle(ClaudeTheme.placeholder)
                                        .lineLimit(2)
                                }
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(.horizontal, 22)
                            .padding(.vertical, 12)
                        }
                    }
                    .padding(.bottom, 18)
                }
            }
        }
    }

    private func statusText(_ text: String) -> some View {
        Text(text)
            .font(.system(size: 16))
            .foregroundStyle(ClaudeTheme.placeholder)
            .multilineTextAlignment(.leading)
            .padding(.horizontal, 22)
    }

    private var placeholderCopy: String {
        switch tab {
        case .chat:
            preferences.text("Comment puis-je vous aider aujourd’hui ?", "How can I help you today?")
        case .projects:
            preferences.text(
                "Vos projets Zyliad apparaîtront ici.",
                "Your Zyliad projects will appear here."
            )
        case .code:
            preferences.text(
                "Les sessions Code ne sont pas encore reliées au backend.",
                "Code sessions are not connected to the backend yet."
            )
        case .artifacts:
            preferences.text(
                "Les artéfacts ne sont pas encore reliés au backend.",
                "Artifacts are not connected to the backend yet."
            )
        }
    }
}
