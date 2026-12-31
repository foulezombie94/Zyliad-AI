import SwiftUI

private enum SettingsRoute: Hashable {
    case profile
    case credits
    case generation
    case language
    case appearance
    case notifications
    case privacy
    case about
}

struct SettingsView: View {
    @Environment(\.dismiss) private var dismiss
    @State private var session = SupabaseSession.shared
    @State private var preferences = AppPreferences.shared
    @State private var path: [SettingsRoute] = []

    var body: some View {
        NavigationStack(path: $path) {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    settingsGroup {
                        settingsLink(.profile, icon: "person.crop.circle", title: preferences.text("Profil", "Profile"))
                        settingsDivider
                        settingsLink(
                            .credits,
                            icon: "creditcard",
                            title: preferences.text("Crédits", "Credits"),
                            value: creditsValue
                        )
                    }

                    settingsGroup {
                        settingsLink(.generation, icon: "film", title: preferences.text("Génération", "Generation"))
                        settingsDivider
                        settingsLink(
                            .language,
                            icon: "globe",
                            title: preferences.text("Langue", "Language"),
                            value: preferences.language.nativeName
                        )
                    }

                    settingsGroup {
                        settingsLink(
                            .appearance,
                            icon: "circle.lefthalf.filled",
                            title: preferences.text("Apparence", "Appearance"),
                            value: appearanceLabel
                        )
                        settingsDivider
                        settingsLink(.notifications, icon: "bell", title: "Notifications")
                        settingsDivider
                        settingsLink(.privacy, icon: "lock", title: preferences.text("Confidentialité", "Privacy"))
                        settingsDivider
                        Toggle(isOn: $preferences.hapticsEnabled) {
                            settingsLabel(icon: "iphone.radiowaves.left.and.right", title: preferences.text("Retour haptique", "Haptic feedback"))
                        }
                        .tint(ClaudeTheme.spark)
                        .padding(.horizontal, 16)
                        .padding(.vertical, 12)
                    }

                    settingsGroup {
                        settingsLink(.about, icon: "info.circle", title: preferences.text("À propos de Zyliad AI", "About Zyliad AI"))
                    }

                    if session.isSignedIn {
                        Button {
                            Task { await session.signOut() }
                        } label: {
                            settingsLabel(icon: "rectangle.portrait.and.arrow.right", title: preferences.text("Se déconnecter", "Log out"))
                                .padding(.horizontal, 16)
                                .padding(.vertical, 14)
                                .frame(maxWidth: .infinity, alignment: .leading)
                        }
                        .buttonStyle(.plain)
                        .background(settingsCard)
                    } else {
                        Button {
                            path.append(.profile)
                        } label: {
                            settingsLabel(icon: "person.badge.key", title: preferences.text("Se connecter", "Sign in"))
                                .padding(.horizontal, 16)
                                .padding(.vertical, 14)
                                .frame(maxWidth: .infinity, alignment: .leading)
                        }
                        .buttonStyle(.plain)
                        .background(settingsCard)
                    }
                }
                .padding(.horizontal, 18)
                .padding(.top, 8)
                .padding(.bottom, 28)
            }
            .background(ClaudeTheme.background)
            .navigationTitle(preferences.text("Paramètres", "Settings"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    GlassCircleButton(
                        systemName: "xmark",
                        accessibilityLabel: preferences.text("Fermer", "Close"),
                        action: { dismiss() }
                    )
                }
            }
            .navigationDestination(for: SettingsRoute.self) { route in
                switch route {
                case .profile:
                    ProfileSettingsPage()
                case .credits:
                    CreditsSettingsPage()
                case .generation:
                    GenerationSettingsPage()
                case .language:
                    LanguageSettingsPage()
                case .appearance:
                    AppearanceSettingsPage()
                case .notifications:
                    NotificationSettingsPage()
                case .privacy:
                    PrivacySettingsPage()
                case .about:
                    AboutSettingsPage()
                }
            }
        }
        .preferredColorScheme(preferences.appearance.colorScheme)
        .task {
            if session.status != .connected {
                await session.connect()
            } else {
                await session.refreshCredits()
            }
        }
    }

    private var creditsValue: String? {
        guard let credits = session.credits else { return nil }
        return ZyliadCreditsFormat.display(credits)
    }

    private var appearanceLabel: String {
        switch preferences.appearance {
        case .system: preferences.text("Système", "System")
        case .light: preferences.text("Clair", "Light")
        case .dark: preferences.text("Sombre", "Dark")
        }
    }

    private var settingsCard: some View {
        RoundedRectangle(cornerRadius: 18, style: .continuous)
            .fill(Color.white.opacity(0.78))
    }

    private var settingsDivider: some View {
        Divider().padding(.leading, 52)
    }

    private func settingsGroup<Content: View>(@ViewBuilder content: () -> Content) -> some View {
        VStack(spacing: 0, content: content)
            .background(settingsCard)
    }

    private func settingsLink(_ route: SettingsRoute, icon: String, title: String, value: String? = nil) -> some View {
        Button {
            path.append(route)
        } label: {
            HStack(spacing: 12) {
                settingsLabel(icon: icon, title: title)
                Spacer(minLength: 8)
                if let value {
                    Text(value)
                        .font(.system(size: 16))
                        .foregroundStyle(ClaudeTheme.placeholder)
                }
                Image(systemName: "chevron.right")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(ClaudeTheme.placeholder)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 14)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    private func settingsLabel(icon: String, title: String) -> some View {
        HStack(spacing: 12) {
            Image(systemName: icon)
                .font(.system(size: 17, weight: .medium))
                .foregroundStyle(ClaudeTheme.icon)
                .frame(width: 24)
            Text(title)
                .font(.system(size: 17))
                .foregroundStyle(ClaudeTheme.icon)
        }
    }
}

private struct SettingsPageChrome<Content: View>: View {
    let title: String
    @ViewBuilder var content: () -> Content

    var body: some View {
        ScrollView {
            content()
                .padding(.horizontal, 18)
                .padding(.top, 12)
                .padding(.bottom, 28)
        }
        .background(ClaudeTheme.background)
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
    }
}

private struct ProfileSettingsPage: View {
    @State private var session = SupabaseSession.shared
    @State private var preferences = AppPreferences.shared
    @State private var fullName = ""
    @State private var email = ""
    @State private var password = ""
    @State private var saving = false

    var body: some View {
        SettingsPageChrome(title: preferences.text("Profil", "Profile")) {
            VStack(alignment: .leading, spacing: 16) {
                if session.isSignedIn {
                    settingsField(preferences.text("Nom complet", "Full name"), text: $fullName)
                    settingsField(preferences.text("Surnom", "Nickname"), text: $preferences.nickname)
                    Text(preferences.text(
                        "Zyliad AI vous appelle par ce surnom.",
                        "Zyliad AI uses this nickname when it talks to you."
                    ))
                    .font(.system(size: 13))
                    .foregroundStyle(ClaudeTheme.placeholder)

                    VStack(alignment: .leading, spacing: 8) {
                        Text(preferences.text("Instructions", "Instructions"))
                            .font(.system(size: 13, weight: .medium))
                            .foregroundStyle(ClaudeTheme.placeholder)
                        TextField(
                            preferences.text("Décrivez le ton et le format souhaités", "Describe the tone and format you want"),
                            text: $preferences.instructions,
                            axis: .vertical
                        )
                        .lineLimit(3...6)
                        .padding(14)
                        .background(fieldFill)
                    }

                    if let email = session.email {
                        LabeledContent(preferences.text("E-mail", "Email"), value: email)
                            .font(.system(size: 15))
                    }

                    Button(saving ? preferences.text("Enregistrement…", "Saving…") : preferences.text("Enregistrer", "Save")) {
                        saving = true
                        Task {
                            await session.updateDisplayName(fullName)
                            saving = false
                        }
                    }
                    .disabled(saving || fullName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                } else {
                    settingsField(preferences.text("E-mail", "Email"), text: $email)
                        .textContentType(.username)
                        .keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never)
                    SecureField(preferences.text("Mot de passe", "Password"), text: $password)
                        .textContentType(.password)
                        .padding(14)
                        .background(fieldFill)
                    Button(preferences.text("Se connecter", "Sign in")) {
                        Task { await session.signIn(email: email, password: password) }
                    }
                    .buttonStyle(ProfileSignInButtonStyle(isEnabled: canSignIn))
                    .disabled(!canSignIn)
                }

                if let message = session.authMessage {
                    Text(message)
                        .font(.system(size: 13))
                        .foregroundStyle(ClaudeTheme.placeholder)
                }
            }
        }
        .onAppear {
            fullName = session.displayName ?? ""
        }
    }

    private var canSignIn: Bool {
        !email.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            && !password.isEmpty
            && session.status == .connected
    }

    private var fieldFill: some View {
        RoundedRectangle(cornerRadius: 16, style: .continuous)
            .fill(Color.white.opacity(0.86))
    }

    private func settingsField(_ title: String, text: Binding<String>) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title)
                .font(.system(size: 13, weight: .medium))
                .foregroundStyle(ClaudeTheme.placeholder)
            TextField(title, text: text)
                .padding(14)
                .background(fieldFill)
        }
    }
}

private struct CreditsSettingsPage: View {
    @State private var session = SupabaseSession.shared
    @State private var preferences = AppPreferences.shared

    var body: some View {
        SettingsPageChrome(title: preferences.text("Crédits", "Credits")) {
            VStack(alignment: .leading, spacing: 14) {
                Text(preferences.text("Solde", "Balance"))
                    .font(.system(size: 13, weight: .medium))
                    .foregroundStyle(ClaudeTheme.icon)
                Text(session.credits.map(ZyliadCreditsFormat.display) ?? "—")
                    .font(.system(size: 40, weight: .regular, design: .serif))
                    .foregroundStyle(ClaudeTheme.greeting)
                    .accessibilityLabel(creditsAccessibilityLabel)
                Text(preferences.text(
                    "Une génération réserve 24 crédits. Un nouveau compte en reçoit 120.",
                    "A generation reserves 24 credits. A new account receives 120."
                ))
                .font(.system(size: 15))
                .foregroundStyle(ClaudeTheme.icon)

                if !session.isSignedIn {
                    Text(preferences.text(
                        "Connectez-vous pour voir le solde de votre espace.",
                        "Sign in to see your workspace balance."
                    ))
                    .font(.system(size: 15))
                    .foregroundStyle(ClaudeTheme.icon)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .task { await session.refreshCredits() }
    }

    private var creditsAccessibilityLabel: String {
        if let credits = session.credits {
            let value = ZyliadCreditsFormat.display(credits)
            return preferences.text("Solde : \(value)", "Balance: \(value)")
        }
        return preferences.text("Solde indisponible", "Balance unavailable")
    }
}

private struct ProfileSignInButtonStyle: ButtonStyle {
    var isEnabled: Bool

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 17, weight: .semibold))
            .foregroundStyle(isEnabled ? Color.white : ClaudeTheme.icon.opacity(0.78))
            .frame(maxWidth: .infinity)
            .padding(.vertical, 14)
            .background(
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .fill(isEnabled ? ClaudeTheme.spark.opacity(configuration.isPressed ? 0.86 : 1) : Color.black.opacity(0.08))
            )
    }
}

private struct GenerationSettingsPage: View {
    @State private var preferences = AppPreferences.shared

    var body: some View {
        SettingsPageChrome(title: preferences.text("Génération", "Generation")) {
            VStack(alignment: .leading, spacing: 18) {
                Text(preferences.text("Format par défaut", "Default format"))
                    .font(.system(size: 13, weight: .medium))
                    .foregroundStyle(ClaudeTheme.placeholder)
                ForEach(VideoFormat.allCases) { format in
                    choiceRow(
                        title: formatTitle(format),
                        selected: preferences.defaultFormat == format
                    ) {
                        preferences.defaultFormat = format
                    }
                }

                Text(preferences.text("Durée par défaut", "Default duration"))
                    .font(.system(size: 13, weight: .medium))
                    .foregroundStyle(ClaudeTheme.placeholder)
                    .padding(.top, 8)
                ForEach([18, 24, 30, 48, 60], id: \.self) { duration in
                    choiceRow(
                        title: "\(duration) s",
                        selected: preferences.defaultDuration == duration
                    ) {
                        preferences.defaultDuration = duration
                    }
                }
            }
        }
    }

    private func formatTitle(_ format: VideoFormat) -> String {
        switch format {
        case .vertical: preferences.text("Vertical 9:16", "Vertical 9:16")
        case .horizontal: preferences.text("Horizontal 16:9", "Horizontal 16:9")
        case .square: preferences.text("Carré 1:1", "Square 1:1")
        }
    }
}

private struct LanguageSettingsPage: View {
    @State private var preferences = AppPreferences.shared

    var body: some View {
        SettingsPageChrome(title: preferences.text("Langue", "Language")) {
            VStack(spacing: 10) {
                ForEach(AppLanguage.allCases) { language in
                    choiceRow(title: language.nativeName, selected: preferences.language == language) {
                        preferences.language = language
                    }
                }
            }
        }
    }
}

private struct AppearanceSettingsPage: View {
    @State private var preferences = AppPreferences.shared

    var body: some View {
        SettingsPageChrome(title: preferences.text("Apparence", "Appearance")) {
            VStack(spacing: 10) {
                choiceRow(title: preferences.text("Système", "System"), selected: preferences.appearance == .system) {
                    preferences.appearance = .system
                }
                choiceRow(title: preferences.text("Clair", "Light"), selected: preferences.appearance == .light) {
                    preferences.appearance = .light
                }
                choiceRow(title: preferences.text("Sombre", "Dark"), selected: preferences.appearance == .dark) {
                    preferences.appearance = .dark
                }
            }
        }
    }
}

private struct NotificationSettingsPage: View {
    @State private var preferences = AppPreferences.shared

    var body: some View {
        SettingsPageChrome(title: "Notifications") {
            VStack(spacing: 0) {
                Toggle(preferences.text("Notifications", "Notifications"), isOn: $preferences.notificationsEnabled)
                    .padding(16)
                Divider().padding(.leading, 16)
                Toggle(
                    preferences.text("Génération terminée", "Generation finished"),
                    isOn: $preferences.generationReadyNotifications
                )
                .disabled(!preferences.notificationsEnabled)
                .padding(16)
            }
            .tint(ClaudeTheme.spark)
            .background(
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .fill(Color.white.opacity(0.78))
            )
        }
    }
}

private struct PrivacySettingsPage: View {
    @State private var preferences = AppPreferences.shared

    var body: some View {
        SettingsPageChrome(title: preferences.text("Confidentialité", "Privacy")) {
            Text(preferences.text(
                "Zyliad AI utilise votre compte pour ouvrir votre espace, vos projets et vos crédits. Les conversations et les fichiers restent liés à cet espace.",
                "Zyliad AI uses your account to open your workspace, projects, and credits. Conversations and files stay tied to that workspace."
            ))
            .font(.system(size: 16))
            .foregroundStyle(ClaudeTheme.icon)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

private struct AboutSettingsPage: View {
    @State private var preferences = AppPreferences.shared

    var body: some View {
        SettingsPageChrome(title: preferences.text("À propos", "About")) {
            VStack(alignment: .leading, spacing: 10) {
                Text("Zyliad AI")
                    .font(.system(size: 28, weight: .regular, design: .serif))
                    .foregroundStyle(ClaudeTheme.greeting)
                Text(preferences.text(
                    "Studio pour passer d’un prompt à un film court, puis monter le résultat.",
                    "A studio for turning a prompt into a short film, then editing the result."
                ))
                .font(.system(size: 16))
                .foregroundStyle(ClaudeTheme.placeholder)
                Text(preferences.text("Version 1.0", "Version 1.0"))
                    .font(.system(size: 15))
                    .foregroundStyle(ClaudeTheme.icon)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

private func choiceRow(title: String, selected: Bool, action: @escaping () -> Void) -> some View {
    Button(action: action) {
        HStack {
            Text(title)
                .font(.system(size: 17))
                .foregroundStyle(ClaudeTheme.icon)
            Spacer()
            if selected {
                Image(systemName: "checkmark")
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(ClaudeTheme.spark)
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 14)
        .background(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .fill(Color.white.opacity(selected ? 0.95 : 0.72))
        )
    }
    .buttonStyle(.plain)
}

#Preview {
    SettingsView()
}
