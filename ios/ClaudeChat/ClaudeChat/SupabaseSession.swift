import Foundation
import Supabase

struct ZyliadProfile: Decodable, Sendable {
    let id: UUID
    let displayName: String?

    enum CodingKeys: String, CodingKey {
        case id
        case displayName = "display_name"
    }
}

private struct CreditBalanceRow: Decodable, Sendable {
    let balanceAfter: Int

    enum CodingKeys: String, CodingKey {
        case balanceAfter = "balance_after"
    }
}

private struct ProfileNameUpdate: Encodable, Sendable {
    let displayName: String

    enum CodingKeys: String, CodingKey {
        case displayName = "display_name"
    }
}

@MainActor
@Observable
final class SupabaseSession {
    static let shared = SupabaseSession()

    enum Status: Equatable {
        case checking
        case missingConfig
        case unreachable(String)
        case connected
    }

    private(set) var status: Status = .checking
    private(set) var projectHost: String?
    private(set) var email: String?
    private(set) var displayName: String?
    private(set) var credits: Int?
    private(set) var authMessage: String?

    private var client: SupabaseClient?
    private var config: SupabaseConfig.Values?

    var isSignedIn: Bool { email != nil }

    func connect() async {
        status = .checking
        authMessage = nil
        guard let values = SupabaseConfig.load() else {
            status = .missingConfig
            projectHost = nil
            return
        }
        config = values
        projectHost = values.url.host
        let client = SupabaseClient(
            supabaseURL: values.url,
            supabaseKey: values.publishableKey,
            options: SupabaseClientOptions(
                auth: .init(flowType: .pkce)
            )
        )
        self.client = client

        do {
            try await pingAuth(values)
            status = .connected
        } catch {
            status = .unreachable(error.localizedDescription)
            return
        }

        await refreshAccount()
    }

    func signIn(email: String, password: String) async {
        authMessage = nil
        guard let client else {
            authMessage = "Supabase n’est pas prêt."
            return
        }
        do {
            _ = try await client.auth.signIn(email: email, password: password)
            await refreshAccount()
        } catch {
            authMessage = error.localizedDescription
        }
    }

    func signOut() async {
        authMessage = nil
        guard let client else { return }
        do {
            try await client.auth.signOut()
            email = nil
            displayName = nil
            credits = nil
        } catch {
            authMessage = error.localizedDescription
        }
    }

    func updateDisplayName(_ name: String) async {
        authMessage = nil
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let client, !trimmed.isEmpty else { return }
        do {
            let session = try await client.auth.session
            try await client
                .from("profiles")
                .update(ProfileNameUpdate(displayName: trimmed))
                .eq("id", value: session.user.id)
                .execute()
            displayName = trimmed
        } catch {
            authMessage = error.localizedDescription
        }
    }

    func refreshCredits() async {
        guard let client, email != nil else {
            credits = nil
            return
        }
        do {
            let rows: [CreditBalanceRow] = try await client
                .from("credit_ledger")
                .select("balance_after")
                .order("created_at", ascending: false)
                .limit(1)
                .execute()
                .value
            credits = rows.first?.balanceAfter
        } catch {
            credits = nil
        }
    }

    private func refreshAccount() async {
        guard let client else { return }
        do {
            let session = try await client.auth.session
            email = session.user.email
            let profile: ZyliadProfile = try await client
                .from("profiles")
                .select("id, display_name")
                .eq("id", value: session.user.id)
                .single()
                .execute()
                .value
            displayName = profile.displayName
            await refreshCredits()
        } catch {
            // No stored session is the signed-out state, not a connection failure.
            if email == nil {
                displayName = nil
                credits = nil
            }
        }
    }

    private func pingAuth(_ values: SupabaseConfig.Values) async throws {
        var request = URLRequest(url: values.url.appending(path: "auth/v1/health"))
        request.setValue(values.publishableKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(values.publishableKey)", forHTTPHeaderField: "Authorization")
        let (_, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
            let code = (response as? HTTPURLResponse)?.statusCode ?? 0
            throw URLError(.badServerResponse, userInfo: [NSLocalizedDescriptionKey: "Auth health HTTP \(code)"])
        }
    }
}
