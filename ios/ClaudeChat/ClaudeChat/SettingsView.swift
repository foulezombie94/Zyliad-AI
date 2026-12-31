import SwiftUI

struct SettingsView: View {
    @Environment(\.dismiss) private var dismiss
    @State private var session = SupabaseSession.shared
    @State private var email = ""
    @State private var password = ""
    @State private var signingIn = false

    var body: some View {
        NavigationStack {
            List {
                Section("Supabase") {
                    LabeledContent("État", value: statusLabel)
                    if let host = session.projectHost {
                        LabeledContent("Projet", value: host)
                    }
                    if case .unreachable(let message) = session.status {
                        Text(message)
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                    Button("Revérifier la connexion") {
                        Task { await session.connect() }
                    }
                }
                Section("Compte") {
                    if session.isSignedIn {
                        LabeledContent("Profil", value: session.displayName ?? session.email ?? "Connecté")
                        if let email = session.email {
                            LabeledContent("E-mail", value: email)
                        }
                        Button("Se déconnecter", role: .destructive) {
                            Task { await session.signOut() }
                        }
                    } else {
                        TextField("E-mail", text: $email)
                            .textContentType(.username)
                            .keyboardType(.emailAddress)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                        SecureField("Mot de passe", text: $password)
                            .textContentType(.password)
                        Button(signingIn ? "Connexion…" : "Se connecter") {
                            signingIn = true
                            Task {
                                await session.signIn(email: email, password: password)
                                signingIn = false
                                if session.isSignedIn {
                                    password = ""
                                }
                            }
                        }
                        .disabled(signingIn || email.isEmpty || password.isEmpty || session.status != .connected)
                    }
                    if let message = session.authMessage {
                        Text(message)
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                    Label("Abonnement", systemImage: "sparkles")
                }
                Section("Application") {
                    Label("Apparence", systemImage: "circle.lefthalf.filled")
                    Label("Langue", systemImage: "globe")
                    Label("Notifications", systemImage: "bell")
                }
            }
            .scrollContentBackground(.hidden)
            .background(ClaudeTheme.background)
            .navigationTitle("Paramètres")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    GlassCircleButton(
                        systemName: "xmark",
                        accessibilityLabel: "Fermer",
                        action: { dismiss() }
                    )
                }
            }
        }
        .preferredColorScheme(.light)
        .task {
            if session.status == .checking || session.status == .missingConfig {
                await session.connect()
            }
        }
    }

    private var statusLabel: String {
        switch session.status {
        case .checking:
            "Vérification…"
        case .missingConfig:
            "Configuration manquante"
        case .unreachable:
            "Injoignable"
        case .connected:
            "Connecté"
        }
    }
}

#Preview {
    SettingsView()
}
