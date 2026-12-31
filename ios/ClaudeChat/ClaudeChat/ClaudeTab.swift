import SwiftUI

enum ClaudeTab: String, CaseIterable, Identifiable, Hashable {
    case chat
    case projects
    case code
    case artifacts

    var id: String { rawValue }

    @MainActor
    var title: String {
        let preferences = AppPreferences.shared
        switch self {
        case .chat: return preferences.text("Chat", "Chat")
        case .projects: return preferences.text("Projets", "Projects")
        case .code: return preferences.text("Code", "Code")
        case .artifacts: return preferences.text("Artéfacts", "Artifacts")
        }
    }

    @MainActor
    func recentItems(from store: ChatConversationStore) -> [ClaudeTabRecentItem] {
        let preferences = AppPreferences.shared
        switch self {
        case .chat, .projects:
            return store.projects.map { project in
                ClaudeTabRecentItem(
                    id: project.id.uuidString,
                    title: project.title,
                    subtitle: self == .chat
                        ? preferences.text("Projet", "Project")
                        : SidebarProjectMapping.statusLabel(project.status)
                )
            }
        case .code, .artifacts:
            return []
        }
    }

    @MainActor
    var newItemTitle: String {
        let preferences = AppPreferences.shared
        switch self {
        case .chat: return preferences.text("Nouvelle discussion", "New chat")
        case .projects: return preferences.text("Nouveau projet", "New project")
        case .code: return preferences.text("Nouvelle session", "New session")
        case .artifacts: return preferences.text("Nouvel artéfact", "New artifact")
        }
    }
}

struct ClaudeTabRecentItem: Identifiable, Hashable {
    let id: String
    let title: String
    let subtitle: String
}

enum ClaudeChrome {
    static let tabIcon = Color(red: 0.557, green: 0.549, blue: 0.533)
    static let tabIconSelected = Color(red: 0.145, green: 0.141, blue: 0.137)
    static let tabPill = Color(red: 0.925, green: 0.925, blue: 0.918)
    static let hairline = Color.black.opacity(0.06)
    static let sidebarMuted = Color(red: 0.557, green: 0.549, blue: 0.533)
    static let sidebarRow = Color(red: 0.220, green: 0.216, blue: 0.208)
    static let menuFill = Color.white.opacity(0.92)
    static let overlayDim = Color.black.opacity(0.18)
}
