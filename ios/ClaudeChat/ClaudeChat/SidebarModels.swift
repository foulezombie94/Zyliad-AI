import Foundation

struct SidebarRecentChat: Identifiable, Hashable {
    let id: String
    let title: String
    let timestamp: String
}

struct SidebarProject: Identifiable, Hashable {
    let id: String
    let name: String
}

enum SidebarMockData {
    static let recents: [SidebarRecentChat] = [
        .init(id: "1", title: "Weekend in Lisbon", timestamp: "2h"),
        .init(id: "2", title: "Draft a product brief", timestamp: "Yesterday"),
        .init(id: "3", title: "Explain Swift concurrency", timestamp: "Yesterday"),
        .init(id: "4", title: "Meal plan for the week", timestamp: "Mon"),
        .init(id: "5", title: "Rename these Swift files", timestamp: "Sun")
    ]

    static let pinned: [SidebarRecentChat] = [
        .init(id: "pin-1", title: "Studio redesign notes", timestamp: "Pinned")
    ]

    static let projects: [SidebarProject] = [
        .init(id: "p1", name: "Studio redesign"),
        .init(id: "p2", name: "Launch notes")
    ]

    static let profileName = "Lex"
    static let profilePlan = "Pro"
}
