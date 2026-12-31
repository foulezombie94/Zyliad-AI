import Foundation

// TEMPORARY COMPILE STUB — delete this file during integration.
// The real client lives in ZyliadAPI.swift, ZyliadAPIConfig.swift, and
// ZyliadAPIModels.swift, and SupabaseSession.accessToken() is added there.
// This stub only exists so the chat/projects UI in this worktree can compile
// before those files land. Do not ship it.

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

@MainActor
final class ZyliadAPI {
    static let shared = ZyliadAPI()

    private init() {}

    func listProjects() async throws -> [ZyliadProject] {
        throw ZyliadAPIError(message: "Client API temporaire : branchez ZyliadAPI.swift.")
    }

    func ask(messages: [ZyliadAskMessage], locale: String) async throws -> ZyliadAskResult {
        _ = messages
        _ = locale
        throw ZyliadAPIError(message: "Client API temporaire : branchez ZyliadAPI.swift.")
    }
}

extension SupabaseSession {
    /// Temporary stand-in until the API client branch adds the real token reader.
    func accessToken() async -> String? {
        nil
    }
}
