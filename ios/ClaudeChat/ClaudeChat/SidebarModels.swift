import Foundation

enum SidebarTimestamp: Hashable {
    case hoursAgo(Int)
    case yesterday
    case weekday(SidebarWeekday)
    case pinned

    var isPinned: Bool {
        if case .pinned = self { return true }
        return false
    }
}

enum SidebarWeekday: Hashable {
    case monday
    case tuesday
    case wednesday
    case thursday
    case friday
    case saturday
    case sunday
}

struct SidebarRecentChat: Identifiable, Hashable {
    let id: String
    let title: String
    let timestamp: SidebarTimestamp
}

struct SidebarProject: Identifiable, Hashable {
    let id: String
    let name: String
}

enum SidebarMockData {
    static let recents: [SidebarRecentChat] = [
        .init(id: "1", title: "Weekend in Lisbon", timestamp: .hoursAgo(2)),
        .init(id: "2", title: "Draft a product brief", timestamp: .yesterday),
        .init(id: "3", title: "Explain Swift concurrency", timestamp: .yesterday),
        .init(id: "4", title: "Meal plan for the week", timestamp: .weekday(.monday)),
        .init(id: "5", title: "Rename these Swift files", timestamp: .weekday(.sunday))
    ]

    static let pinned: [SidebarRecentChat] = [
        .init(id: "pin-1", title: "Studio redesign notes", timestamp: .pinned)
    ]

    static let projects: [SidebarProject] = [
        .init(id: "p1", name: "Studio redesign"),
        .init(id: "p2", name: "Launch notes")
    ]
}
