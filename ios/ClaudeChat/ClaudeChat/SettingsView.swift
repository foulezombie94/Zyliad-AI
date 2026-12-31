import SwiftUI

struct SettingsView: View {
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                Section("Compte") {
                    Label("Profil", systemImage: "person.crop.circle")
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
    }
}

#Preview {
    SettingsView()
}
