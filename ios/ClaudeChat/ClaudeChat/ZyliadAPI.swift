import Foundation

@MainActor
final class ZyliadAPI {
    static let shared = ZyliadAPI()

    private let session: URLSession
    private let decoder: JSONDecoder
    private let encoder: JSONEncoder

    private init(session: URLSession = .shared) {
        self.session = session
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .custom(ZyliadAPIDate.decode)
        self.decoder = decoder
        self.encoder = JSONEncoder()
    }

    func health() async throws {
        _ = try await send(path: "/health", method: "GET", body: nil, authorized: false)
    }

    func me() async throws -> ZyliadMe {
        let data = try await send(path: "/v1/me", method: "GET", body: nil, authorized: true)
        return try decode(ZyliadMe.self, from: data)
    }

    func listProjects() async throws -> [ZyliadProject] {
        let data = try await send(path: "/v1/projects", method: "GET", body: nil, authorized: true)
        return try decode([ZyliadProject].self, from: data)
    }

    func ask(messages: [ZyliadAskMessage], locale: String) async throws -> ZyliadAskResult {
        let payload = AskBody(messages: messages, locale: locale)
        let body = try encoder.encode(payload)
        let data = try await send(path: "/v1/ask", method: "POST", body: body, authorized: true)
        return try decode(ZyliadAskResult.self, from: data)
    }

    private func send(path: String, method: String, body: Data?, authorized: Bool) async throws -> Data {
        let base = ZyliadAPIConfig.baseURL()
        guard let url = URL(string: path, relativeTo: base)?.absoluteURL else {
            throw ZyliadAPIError(message: AppPreferences.shared.text(
                "URL de l’API invalide.",
                "Invalid API URL."
            ))
        }

        var request = URLRequest(url: url)
        request.httpMethod = method
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if let body {
            request.httpBody = body
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        if authorized {
            guard let token = await SupabaseSession.shared.accessToken(), !token.isEmpty else {
                throw ZyliadAPIError(message: AppPreferences.shared.text(
                    "Connectez-vous pour continuer.",
                    "Sign in to continue."
                ))
            }
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }

        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: request)
        } catch {
            throw ZyliadAPIError(message: error.localizedDescription)
        }

        guard let http = response as? HTTPURLResponse else {
            throw ZyliadAPIError(message: AppPreferences.shared.text(
                "Réponse API invalide.",
                "Invalid API response."
            ))
        }

        guard (200..<300).contains(http.statusCode) else {
            let text = String(data: data, encoding: .utf8)?
                .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            if text.isEmpty {
                throw ZyliadAPIError(message: AppPreferences.shared.text(
                    "Erreur API \(http.statusCode).",
                    "API error \(http.statusCode)."
                ))
            }
            throw ZyliadAPIError(message: text)
        }

        return data
    }

    private func decode<T: Decodable>(_ type: T.Type, from data: Data) throws -> T {
        do {
            return try decoder.decode(type, from: data)
        } catch {
            throw ZyliadAPIError(message: AppPreferences.shared.text(
                "Réponse API illisible.",
                "Unreadable API response."
            ))
        }
    }

}

private enum ZyliadAPIDate {
    nonisolated static func decode(_ decoder: Decoder) throws -> Date {
        let container = try decoder.singleValueContainer()
        let raw = try container.decode(String.self)
        if let date = parse(raw) {
            return date
        }
        throw DecodingError.dataCorruptedError(
            in: container,
            debugDescription: "Invalid ISO-8601 date: \(raw)"
        )
    }

    nonisolated private static func parse(_ raw: String) -> Date? {
        if let date = fractional.date(from: raw) ?? internet.date(from: raw) {
            return date
        }
        // Postgres/chrono can emit more than three fractional digits.
        guard let dot = raw.firstIndex(of: ".") else { return nil }
        let afterDot = raw[raw.index(after: dot)...]
        let fraction = afterDot.prefix(while: \.isNumber)
        guard fraction.count > 3 else { return nil }
        let millis = fraction.prefix(3)
        let rest = afterDot.dropFirst(fraction.count)
        return fractional.date(from: "\(raw[..<dot]).\(millis)\(rest)")
    }

    nonisolated(unsafe) private static let fractional: ISO8601DateFormatter = {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter
    }()

    nonisolated(unsafe) private static let internet: ISO8601DateFormatter = {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime]
        return formatter
    }()
}

private struct AskBody: Encodable {
    var messages: [ZyliadAskMessage]
    var locale: String
}
