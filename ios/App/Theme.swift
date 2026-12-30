import SwiftUI

enum Palette {
    static let homeBackground = Color.white
    static let homeInk = Color(red: 0.08, green: 0.08, blue: 0.08)
    static let homeMuted = Color(red: 0.55, green: 0.55, blue: 0.56)
    static let homePlaceholder = Color(red: 0.72, green: 0.72, blue: 0.73)
    static let composerFill = Color(red: 0.965, green: 0.965, blue: 0.968)
    static let chipFill = Color.white
    static let chipStroke = Color(red: 0.90, green: 0.90, blue: 0.91)
    static let expertFill = Color(red: 0.94, green: 0.94, blue: 0.945)
    static let speakFill = Color.black

    static let sidebarBackground = Color(red: 0.059, green: 0.059, blue: 0.059)
    static let sidebarInk = Color.white
    static let sidebarMuted = Color(red: 0.72, green: 0.72, blue: 0.73)
    static let sidebarSelected = Color(red: 0.16, green: 0.16, blue: 0.16)
    static let sidebarStroke = Color(red: 0.28, green: 0.28, blue: 0.28)
    static let chatButton = Color.white
}

enum AppTab: String, CaseIterable {
    case ask = "Ask"
    case imagine = "Imagine"
}

struct BotItem: Identifiable, Hashable {
    let id: String
    let name: String
    let color: Color
    let starred: Bool
}

struct ChatItem: Identifiable, Hashable {
    let id: String
    let title: String
}

enum SampleData {
    static let bots: [BotItem] = [
        BotItem(id: "main", name: "Grok Bot", color: .white, starred: true),
        BotItem(id: "ia", name: "IA", color: Color(red: 0.20, green: 0.48, blue: 0.96), starred: false),
        BotItem(id: "new", name: "Nouveau bot", color: Color(red: 0.18, green: 0.78, blue: 0.44), starred: false),
        BotItem(id: "eng", name: "INGENIEUR", color: Color(red: 0.98, green: 0.45, blue: 0.16), starred: false)
    ]

    static let chats: [ChatItem] = [
        ChatItem(id: "1", title: "Créer vidéo drama fruits tra..."),
        ChatItem(id: "2", title: "Succès pari Kucherov bute..."),
        ChatItem(id: "3", title: "Viral Drama: Lena Situation..."),
        ChatItem(id: "4", title: "Viral X drama: Lena breaku..."),
        ChatItem(id: "5", title: "Merci et A...ntine"),
        ChatItem(id: "6", title: "Winamax parrainage booste...")
    ]
}
