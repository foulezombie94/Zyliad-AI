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

    func generationEventsTicket(id: UUID) async throws -> ZyliadEventsTicket {
        let data = try await send(
            path: "/v1/generations/\(id.uuidString.lowercased())/events-ticket",
            method: "GET",
            body: nil,
            authorized: true
        )
        return try decode(ZyliadEventsTicket.self, from: data)
    }

    func generationEvents(id: UUID) -> AsyncThrowingStream<ZyliadProgressEvent, Error> {
        AsyncThrowingStream { continuation in
            let task = Task { @MainActor in
                do {
                    try await self.streamGenerationEvents(id: id, continuation: continuation)
                    continuation.finish()
                } catch {
                    continuation.finish(throwing: error)
                }
            }
            continuation.onTermination = { _ in
                task.cancel()
            }
        }
    }

    private func streamGenerationEvents(
        id: UUID,
        continuation: AsyncThrowingStream<ZyliadProgressEvent, Error>.Continuation
    ) async throws {
        let ticket = try await generationEventsTicket(id: id)
        let url = try eventsURL(from: ticket, generationId: id)
        var request = URLRequest(url: url)
        request.httpMethod = "GET"
        request.setValue("text/event-stream", forHTTPHeaderField: "Accept")
        request.timeoutInterval = 60 * 30

        let bytes: URLSession.AsyncBytes
        let response: URLResponse
        do {
            (bytes, response) = try await session.bytes(for: request)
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
            throw ZyliadAPIError(message: try await errorText(from: bytes, status: http.statusCode))
        }

        var eventName = "message"
        var dataLines: [String] = []
        for try await line in bytes.lines {
            try Task.checkCancellation()
            if line.isEmpty {
                if let event = try decodeProgressEvent(name: eventName, dataLines: dataLines) {
                    continuation.yield(event)
                    if event.isTerminal {
                        return
                    }
                }
                eventName = "message"
                dataLines.removeAll(keepingCapacity: true)
                continue
            }
            if line.hasPrefix(":") {
                continue
            }
            if line.hasPrefix("event:") {
                eventName = fieldValue(line, prefix: "event:")
                continue
            }
            if line.hasPrefix("data:") {
                dataLines.append(fieldValue(line, prefix: "data:"))
            }
        }

        if let event = try decodeProgressEvent(name: eventName, dataLines: dataLines) {
            continuation.yield(event)
        }
    }

    private func eventsURL(from ticket: ZyliadEventsTicket, generationId: UUID) throws -> URL {
        let base = ZyliadAPIConfig.baseURL()
        let raw = ticket.url.trimmingCharacters(in: .whitespacesAndNewlines)
        let resolved: URL?
        if let absolute = URL(string: raw), absolute.scheme != nil {
            resolved = absolute
        } else {
            resolved = URL(string: raw, relativeTo: base)?.absoluteURL
        }
        guard let url = resolved, ZyliadAPIConfig.isAllowedAPIURL(url) else {
            throw ZyliadAPIError(message: AppPreferences.shared.text(
                "URL de suivi de génération invalide.",
                "Invalid generation tracking URL."
            ))
        }
        let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
        if items.contains(where: { $0.name == "access_token" }) {
            throw ZyliadAPIError(message: AppPreferences.shared.text(
                "Le jeton de session ne doit pas passer dans l’URL.",
                "The session token must not be sent in the URL."
            ))
        }
        guard items.contains(where: { $0.name == "ticket" && !($0.value ?? "").isEmpty }) else {
            throw ZyliadAPIError(message: AppPreferences.shared.text(
                "Ticket de suivi manquant.",
                "Missing tracking ticket."
            ))
        }
        _ = generationId
        return url
    }

    private func decodeProgressEvent(name: String, dataLines: [String]) throws -> ZyliadProgressEvent? {
        guard !dataLines.isEmpty else { return nil }
        if name != "message" && name != "generation.progress" {
            return nil
        }
        let payload = dataLines.joined(separator: "\n")
        guard let data = payload.data(using: .utf8) else {
            throw ZyliadAPIError(message: AppPreferences.shared.text(
                "Événement de génération illisible.",
                "Unreadable generation event."
            ))
        }
        return try decode(ZyliadProgressEvent.self, from: data)
    }

    private func fieldValue(_ line: String, prefix: String) -> String {
        var value = String(line.dropFirst(prefix.count))
        if value.hasPrefix(" ") {
            value.removeFirst()
        }
        return value
    }

    private func errorText(from bytes: URLSession.AsyncBytes, status: Int) async throws -> String {
        var collected = Data()
        for try await byte in bytes {
            collected.append(byte)
            if collected.count >= 8_192 {
                break
            }
        }
        let text = String(data: collected, encoding: .utf8)?
            .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        if text.isEmpty {
            return AppPreferences.shared.text("Erreur API \(status).", "API error \(status).")
        }
        return text
    }

    private func send(path: String, method: String, body: Data?, authorized: Bool) async throws -> Data {
        let base = ZyliadAPIConfig.baseURL()
        guard ZyliadAPIConfig.isAllowedAPIURL(base) else {
            throw ZyliadAPIError(message: AppPreferences.shared.text(
                "L’API distante doit utiliser HTTPS.",
                "The remote API must use HTTPS."
            ))
        }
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
