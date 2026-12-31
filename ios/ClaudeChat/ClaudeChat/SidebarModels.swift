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

enum SidebarProjectMapping {
    static func recents(from projects: [ZyliadProject], now: Date = Date()) -> [SidebarRecentChat] {
        projects.map { project in
            SidebarRecentChat(
                id: project.id.uuidString,
                title: project.title,
                timestamp: timestamp(from: project.updatedAt, now: now)
            )
        }
    }

    static func sidebarProjects(from projects: [ZyliadProject]) -> [SidebarProject] {
        projects.map { SidebarProject(id: $0.id.uuidString, name: $0.title) }
    }

    static func timestamp(from date: Date, now: Date = Date(), calendar: Calendar = .current) -> SidebarTimestamp {
        let hours = max(0, Int(now.timeIntervalSince(date) / 3600))
        if hours < 24, calendar.isDate(date, inSameDayAs: now) {
            return .hoursAgo(max(hours, 1))
        }
        if calendar.isDateInYesterday(date) {
            return .yesterday
        }
        let weekday = calendar.component(.weekday, from: date)
        switch weekday {
        case 1: return .weekday(.sunday)
        case 2: return .weekday(.monday)
        case 3: return .weekday(.tuesday)
        case 4: return .weekday(.wednesday)
        case 5: return .weekday(.thursday)
        case 6: return .weekday(.friday)
        default: return .weekday(.saturday)
        }
    }

    @MainActor
    static func statusLabel(_ status: String) -> String {
        let preferences = AppPreferences.shared
        switch status {
        case "draft":
            return preferences.text("Brouillon", "Draft")
        case "generating":
            return preferences.text("Génération", "Generating")
        case "ready":
            return preferences.text("Prêt", "Ready")
        case "failed":
            return preferences.text("Échec", "Failed")
        default:
            return status
        }
    }
}
