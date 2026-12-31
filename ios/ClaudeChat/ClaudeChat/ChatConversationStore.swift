import Foundation
import Observation

struct ChatTurn: Identifiable, Hashable, Sendable {
    let id: UUID
    let role: String
    let content: String

    var isUser: Bool { role == "user" }
}

@MainActor
@Observable
final class ChatConversationStore {
    static let shared = ChatConversationStore()

    private(set) var messages: [ChatTurn] = []
    private(set) var isSending = false
    private(set) var chatError: String?
    private(set) var suggestions: [String] = []

    private(set) var projects: [ZyliadProject] = []
    private(set) var isLoadingProjects = false
    private(set) var projectsError: String?
    private(set) var didLoadProjects = false

    var isConversationActive: Bool {
        !messages.isEmpty || chatError != nil || isSending
    }

    private init() {}

    func clearConversation() {
        messages = []
        chatError = nil
        suggestions = []
        isSending = false
    }

    func send(_ raw: String) async -> Bool {
        let text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty, !isSending else { return false }

        let preferences = AppPreferences.shared
        guard SupabaseSession.shared.isSignedIn else {
            chatError = preferences.text(
                "Connectez-vous depuis Paramètres pour envoyer un message.",
                "Sign in from Settings to send a message."
            )
            return false
        }

        chatError = nil
        suggestions = []
        messages.append(ChatTurn(id: UUID(), role: "user", content: text))
        isSending = true
        defer { isSending = false }

        let history = messages.map { ZyliadAskMessage(role: $0.role, content: $0.content) }
        do {
            let result = try await ZyliadAPI.shared.ask(
                messages: history,
                locale: preferences.language.rawValue
            )
            messages.append(ChatTurn(id: UUID(), role: "assistant", content: result.reply))
            suggestions = result.suggestions
            return true
        } catch {
            chatError = Self.apiErrorMessage(
                error,
                fallback: preferences.text(
                    "Impossible d’obtenir une réponse.",
                    "Could not get a reply."
                )
            )
            return true
        }
    }

    func refreshProjects() async {
        let preferences = AppPreferences.shared
        guard SupabaseSession.shared.isSignedIn else {
            projects = []
            projectsError = preferences.text(
                "Connectez-vous depuis Paramètres pour voir vos projets.",
                "Sign in from Settings to see your projects."
            )
            didLoadProjects = true
            isLoadingProjects = false
            return
        }

        isLoadingProjects = true
        defer { isLoadingProjects = false }

        do {
            projects = try await ZyliadAPI.shared.listProjects()
            projectsError = nil
            didLoadProjects = true
        } catch {
            projects = []
            projectsError = Self.apiErrorMessage(
                error,
                fallback: preferences.text(
                    "Impossible de charger les projets.",
                    "Could not load projects."
                )
            )
            didLoadProjects = true
        }
    }

    static func apiErrorMessage(_ error: Error, fallback: String) -> String {
        if let apiError = error as? ZyliadAPIError {
            let message = apiError.message.trimmingCharacters(in: .whitespacesAndNewlines)
            if !message.isEmpty {
                return message
            }
        }
        let described = error.localizedDescription.trimmingCharacters(in: .whitespacesAndNewlines)
        if !described.isEmpty {
            return described
        }
        return fallback
    }
}
