import SwiftUI

enum ClaudeTab: String, CaseIterable, Identifiable, Hashable {
    case chat
    case projects
    case code
    case artifacts

    var id: String { rawValue }

    var title: String {
        switch self {
        case .chat: "Chat"
        case .projects: "Projects"
        case .code: "Code"
        case .artifacts: "Artifacts"
        }
    }

    var recentItems: [ClaudeTabRecentItem] {
        switch self {
        case .chat:
            [
                .init(title: "Weekend in Lisbon", subtitle: "Chat"),
                .init(title: "Draft a product brief", subtitle: "Chat"),
                .init(title: "Explain Swift concurrency", subtitle: "Chat")
            ]
        case .projects:
            [
                .init(title: "Studio redesign", subtitle: "Waiting on you"),
                .init(title: "Launch notes", subtitle: "Idle"),
                .init(title: "Research digest", subtitle: "Idle")
            ]
        case .code:
            [
                .init(title: "zyliad/web-app", subtitle: "Waiting for you"),
                .init(title: "claudeai/ios", subtitle: "Running"),
                .init(title: "studio/canvas", subtitle: "Idle")
            ]
        case .artifacts:
            [
                .init(title: "Onboarding checklist", subtitle: "Document"),
                .init(title: "Q1 roadmap", subtitle: "Deck"),
                .init(title: "Pricing table", subtitle: "Sheet")
            ]
        }
    }

    var newItemTitle: String {
        switch self {
        case .chat: "New chat"
        case .projects: "New project"
        case .code: "New session"
        case .artifacts: "New artifact"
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
