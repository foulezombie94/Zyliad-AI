import Foundation

struct ZyliadAskMessage: Codable, Sendable {
    var role: String
    var content: String
}

struct ZyliadMe: Decodable, Sendable {
    var userId: UUID
    var email: String?
    var displayName: String?
    var workspaceId: UUID
    var credits: Double

    enum CodingKeys: String, CodingKey {
        case userId = "user_id"
        case email
        case displayName = "display_name"
        case workspaceId = "workspace_id"
        case credits
    }
}

struct ZyliadProject: Decodable, Identifiable, Sendable {
    var id: UUID
    var title: String
    var prompt: String
    var status: String
    var updatedAt: Date

    enum CodingKeys: String, CodingKey {
        case id
        case title
        case prompt
        case status
        case updatedAt = "updated_at"
    }
}

struct ZyliadAskResult: Decodable, Sendable {
    var reply: String
    var suggestions: [String]
}

struct ZyliadEventsTicket: Decodable, Sendable {
    var ticket: String
    var expiresIn: Int
    var url: String

    enum CodingKeys: String, CodingKey {
        case ticket
        case expiresIn = "expires_in"
        case url
    }
}

struct ZyliadProgressCount: Decodable, Sendable {
    var completed: Int
    var total: Int
}

struct ZyliadProgressEvent: Decodable, Sendable {
    var event: String
    var generationId: UUID
    var status: String
    var progress: ZyliadProgressCount
    var message: String

    enum CodingKeys: String, CodingKey {
        case event
        case generationId = "generation_id"
        case status
        case progress
        case message
    }

    var isTerminal: Bool {
        status == "completed" || status == "failed" || status == "cancelled"
    }
}


struct ZyliadAPIError: LocalizedError, Sendable {
    var message: String

    var errorDescription: String? { message }
}

enum ZyliadCreditsFormat {
    static func display(_ credits: Double) -> String {
        if credits.isFinite, credits.rounded() == credits, let whole = Int(exactly: credits.rounded()) {
            return String(whole)
        }
        return credits.formatted(.number.precision(.fractionLength(0...2)))
    }
}
