import SwiftUI

struct SidebarView: View {
    var onClose: () -> Void
    var onSelectTab: (ClaudeTab) -> Void
    var onNewChat: () -> Void
    var onSettings: () -> Void

    @State private var query = ""
    @State private var searching = false
    @State private var preferences = AppPreferences.shared
    @State private var store = ChatConversationStore.shared
    @FocusState private var searchFocused: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            header
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    destinationSection
                    projectsStatus
                    if !filteredRecents.isEmpty {
                        recentsSection(
                            title: preferences.text("Récents", "Recents"),
                            items: filteredRecents
                        )
                    }
                    if !filteredProjects.isEmpty {
                        projectsSection
                    }
                }
                .padding(.horizontal, 18)
                .padding(.top, 8)
                .padding(.bottom, 18)
            }
            bottomBar
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(ClaudeTheme.background)
        .task {
            await store.refreshProjects()
        }
    }

    @ViewBuilder
    private var projectsStatus: some View {
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        if store.isLoadingProjects && store.projects.isEmpty {
            Text(preferences.text("Chargement des projets…", "Loading projects…"))
                .font(.system(size: 14))
                .foregroundStyle(ClaudeChrome.sidebarMuted)
                .padding(.horizontal, 8)
        } else if let projectsError = store.projectsError, store.projects.isEmpty {
            Text(projectsError)
                .font(.system(size: 14))
                .foregroundStyle(ClaudeChrome.sidebarMuted)
                .padding(.horizontal, 8)
        } else if store.didLoadProjects && store.projects.isEmpty && trimmed.isEmpty {
            Text(preferences.text("Aucun projet pour le moment.", "No projects yet."))
                .font(.system(size: 14))
                .foregroundStyle(ClaudeChrome.sidebarMuted)
                .padding(.horizontal, 8)
        } else if filteredRecents.isEmpty && filteredProjects.isEmpty && !trimmed.isEmpty {
            Text(preferences.text("Aucun résultat.", "No results."))
                .font(.system(size: 14))
                .foregroundStyle(ClaudeChrome.sidebarMuted)
                .padding(.horizontal, 8)
        }
    }

    private var header: some View {
        Group {
            if searching {
                inlineSearch
            } else {
                titleRow
            }
        }
        .padding(.horizontal, 18)
        .padding(.top, 12)
        .padding(.bottom, 10)
    }

    private var titleRow: some View {
        HStack(alignment: .center, spacing: 10) {
            ZyliadMark(size: 22)
                .frame(width: 22, height: 22)
            Text("Zyliad AI")
                .font(.system(size: 28, weight: .regular, design: .serif))
                .foregroundStyle(ClaudeTheme.greeting)
            Spacer(minLength: 8)
            GlassCircleButton(
                systemName: "magnifyingglass",
                accessibilityLabel: preferences.text("Rechercher", "Search"),
                action: openSearch
            )
        }
    }

    private var inlineSearch: some View {
        HStack(alignment: .center, spacing: 10) {
            HStack(spacing: 8) {
                Image(systemName: "magnifyingglass")
                    .font(.system(size: 16, weight: .medium))
                    .foregroundStyle(ClaudeChrome.sidebarMuted)
                TextField(preferences.text("Rechercher", "Search"), text: $query)
                    .font(.system(size: 17))
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .focused($searchFocused)
                    .submitLabel(.search)
                if !query.isEmpty {
                    Button {
                        query = ""
                    } label: {
                        Image(systemName: "xmark.circle.fill")
                            .foregroundStyle(ClaudeChrome.sidebarMuted)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(preferences.text("Effacer la recherche", "Clear search"))
                }
            }
            .padding(.horizontal, 14)
            .frame(height: 44)
            .glassEffect(.regular.interactive(), in: Capsule(style: .continuous))

            GlassCircleButton(
                systemName: "xmark",
                accessibilityLabel: preferences.text("Fermer la recherche", "Close search"),
                action: closeSearch
            )
        }
    }

    private func openSearch() {
        searching = true
        searchFocused = true
    }

    private func closeSearch() {
        query = ""
        searching = false
        searchFocused = false
    }

    private var destinationSection: some View {
        VStack(spacing: 2) {
            sidebarRow(
                icon: "bubble.left.and.bubble.right",
                title: preferences.text("Discussions", "Chats")
            ) {
                onSelectTab(.chat)
            }
            sidebarRow(
                icon: "archivebox",
                title: preferences.text("Projets", "Projects")
            ) {
                onSelectTab(.projects)
            }
            sidebarRow(icon: "chevron.left.forwardslash.chevron.right", title: "Code") {
                onSelectTab(.code)
            }
            sidebarRow(
                icon: "square.on.square",
                title: preferences.text("Artéfacts", "Artifacts")
            ) {
                onSelectTab(.artifacts)
            }
        }
    }

    private func recentsSection(title: String, items: [SidebarRecentChat]) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title)
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(ClaudeChrome.sidebarMuted)
                .padding(.horizontal, 8)

            ForEach(items) { chat in
                Button {
                    onSelectTab(.chat)
                } label: {
                    HStack {
                        Text(chat.title)
                            .font(.system(size: 16))
                            .foregroundStyle(ClaudeChrome.sidebarRow)
                            .lineLimit(1)
                        Spacer()
                        if !chat.timestamp.isPinned {
                            Text(timestampLabel(chat.timestamp))
                                .font(.system(size: 13))
                                .foregroundStyle(ClaudeChrome.sidebarMuted)
                        }
                    }
                    .padding(.horizontal, 8)
                    .padding(.vertical, 9)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
        }
    }

    private var projectsSection: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(preferences.text("Projets", "Projects"))
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(ClaudeChrome.sidebarMuted)
                .padding(.horizontal, 8)

            ForEach(filteredProjects) { project in
                Button {
                    onSelectTab(.projects)
                } label: {
                    HStack(spacing: 10) {
                        Image(systemName: "archivebox")
                            .font(.system(size: 14, weight: .medium))
                            .foregroundStyle(ClaudeChrome.tabIcon)
                        Text(project.name)
                            .font(.system(size: 16))
                            .foregroundStyle(ClaudeChrome.sidebarRow)
                        Spacer()
                    }
                    .padding(.horizontal, 8)
                    .padding(.vertical, 9)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
        }
    }

    private var bottomBar: some View {
        HStack {
            GlassCircleButton(
                systemName: "gearshape",
                accessibilityLabel: preferences.text("Paramètres", "Settings"),
                action: onSettings
            )
            Spacer(minLength: 0)
            GlassCircleButton(
                systemName: "square.and.pencil",
                accessibilityLabel: preferences.text("Commencer une discussion", "Start a chat"),
                glass: .regular.tint(Color.blue).interactive(),
                foreground: .white,
                action: onNewChat
            )
        }
        .padding(.horizontal, 18)
        .padding(.top, 10)
        .padding(.bottom, 18)
        .background(ClaudeTheme.background)
    }

    private var filteredRecents: [SidebarRecentChat] {
        filtered(SidebarProjectMapping.recents(from: store.projects))
    }

    private var filteredProjects: [SidebarProject] {
        let items = SidebarProjectMapping.sidebarProjects(from: store.projects)
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return items }
        return items.filter { $0.name.localizedCaseInsensitiveContains(trimmed) }
    }

    private func filtered(_ items: [SidebarRecentChat]) -> [SidebarRecentChat] {
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return items }
        return items.filter { $0.title.localizedCaseInsensitiveContains(trimmed) }
    }

    private func timestampLabel(_ timestamp: SidebarTimestamp) -> String {
        switch timestamp {
        case .hoursAgo(let hours):
            return "\(hours)h"
        case .yesterday:
            return preferences.text("Hier", "Yesterday")
        case .weekday(let weekday):
            return weekdayLabel(weekday)
        case .pinned:
            return preferences.text("Épinglé", "Pinned")
        }
    }

    private func weekdayLabel(_ weekday: SidebarWeekday) -> String {
        switch weekday {
        case .monday:
            return preferences.text("Lun", "Mon")
        case .tuesday:
            return preferences.text("Mar", "Tue")
        case .wednesday:
            return preferences.text("Mer", "Wed")
        case .thursday:
            return preferences.text("Jeu", "Thu")
        case .friday:
            return preferences.text("Ven", "Fri")
        case .saturday:
            return preferences.text("Sam", "Sat")
        case .sunday:
            return preferences.text("Dim", "Sun")
        }
    }

    private func sidebarRow(icon: String, title: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Image(systemName: icon)
                    .font(.system(size: 16, weight: .medium))
                    .foregroundStyle(ClaudeTheme.icon)
                    .frame(width: 22)
                Text(title)
                    .font(.system(size: 17))
                    .foregroundStyle(ClaudeChrome.sidebarRow)
                Spacer()
            }
            .padding(.horizontal, 8)
            .padding(.vertical, 11)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}
