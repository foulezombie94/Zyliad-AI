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
    var recentItems: [ClaudeTabRecentItem] {
        let preferences = AppPreferences.shared
        switch self {
        case .chat:
            return [
                .init(title: "Weekend in Lisbon", subtitle: preferences.text("Chat", "Chat")),
                .init(title: "Draft a product brief", subtitle: preferences.text("Chat", "Chat")),
                .init(title: "Explain Swift concurrency", subtitle: preferences.text("Chat", "Chat"))
            ]
        case .projects:
            return [
                .init(title: "Studio redesign", subtitle: preferences.text("En attente de vous", "Waiting on you")),
                .init(title: "Launch notes", subtitle: preferences.text("Inactif", "Idle")),
                .init(title: "Research digest", subtitle: preferences.text("Inactif", "Idle"))
            ]
        case .code:
            return [
                .init(title: "zyliad/web-app", subtitle: preferences.text("En attente de vous", "Waiting for you")),
                .init(title: "zyliad/ios", subtitle: preferences.text("En cours", "Running")),
                .init(title: "studio/canvas", subtitle: preferences.text("Inactif", "Idle"))
            ]
        case .artifacts:
            return [
                .init(title: "Onboarding checklist", subtitle: preferences.text("Document", "Document")),
                .init(title: "Q1 roadmap", subtitle: preferences.text("Présentation", "Deck")),
                .init(title: "Pricing table", subtitle: preferences.text("Feuille", "Sheet"))
            ]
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
    let title: String
    let subtitle: String

    var id: String { title }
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
