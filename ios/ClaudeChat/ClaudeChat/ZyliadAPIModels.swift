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
