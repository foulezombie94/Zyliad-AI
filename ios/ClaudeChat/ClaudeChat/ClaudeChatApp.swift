import SwiftUI

@main
struct ClaudeChatApp: App {
    var body: some Scene {
        WindowGroup {
            RootView()
                .task {
                    await SupabaseSession.shared.connect()
                }
        }
    }
}
