import SwiftUI

enum AppLanguage: String, CaseIterable, Identifiable {
    case french = "fr"
    case english = "en"

    var id: String { rawValue }

    var nativeName: String {
        switch self {
        case .french: "Français"
        case .english: "English"
        }
    }
}

enum AppAppearance: String, CaseIterable, Identifiable {
    case system
    case light
    case dark

    var id: String { rawValue }

    var colorScheme: ColorScheme? {
        switch self {
        case .system: nil
        case .light: .light
        case .dark: .dark
        }
    }
}

enum VideoFormat: String, CaseIterable, Identifiable {
    case vertical
    case horizontal
    case square

    var id: String { rawValue }
}

@MainActor
@Observable
final class AppPreferences {
    static let shared = AppPreferences()

    var language: AppLanguage {
        didSet { defaults.set(language.rawValue, forKey: Keys.language) }
    }

    var appearance: AppAppearance {
        didSet { defaults.set(appearance.rawValue, forKey: Keys.appearance) }
    }

    var hapticsEnabled: Bool {
        didSet { defaults.set(hapticsEnabled, forKey: Keys.haptics) }
    }

    var notificationsEnabled: Bool {
        didSet { defaults.set(notificationsEnabled, forKey: Keys.notifications) }
    }

    var generationReadyNotifications: Bool {
        didSet { defaults.set(generationReadyNotifications, forKey: Keys.generationReady) }
    }

    var defaultFormat: VideoFormat {
        didSet { defaults.set(defaultFormat.rawValue, forKey: Keys.format) }
    }

    var defaultDuration: Int {
        didSet { defaults.set(defaultDuration, forKey: Keys.duration) }
    }

    var nickname: String {
        didSet { defaults.set(nickname, forKey: Keys.nickname) }
    }

    var instructions: String {
        didSet { defaults.set(instructions, forKey: Keys.instructions) }
    }

    private let defaults = UserDefaults.standard

    private init() {
        language = AppLanguage(rawValue: defaults.string(forKey: Keys.language) ?? "") ?? .french
        appearance = AppAppearance(rawValue: defaults.string(forKey: Keys.appearance) ?? "") ?? .system
        hapticsEnabled = defaults.object(forKey: Keys.haptics) as? Bool ?? true
        notificationsEnabled = defaults.object(forKey: Keys.notifications) as? Bool ?? true
        generationReadyNotifications = defaults.object(forKey: Keys.generationReady) as? Bool ?? true
        defaultFormat = VideoFormat(rawValue: defaults.string(forKey: Keys.format) ?? "") ?? .vertical
        let storedDuration = defaults.integer(forKey: Keys.duration)
        defaultDuration = [18, 24, 30, 48, 60].contains(storedDuration) ? storedDuration : 30
        nickname = defaults.string(forKey: Keys.nickname) ?? ""
        instructions = defaults.string(forKey: Keys.instructions) ?? ""
    }

    func text(_ french: String, _ english: String) -> String {
        language == .french ? french : english
    }

    private enum Keys {
        static let language = "zyliad.language"
        static let appearance = "zyliad.appearance"
        static let haptics = "zyliad.haptics"
        static let notifications = "zyliad.notifications"
        static let generationReady = "zyliad.generationReady"
        static let format = "zyliad.format"
        static let duration = "zyliad.duration"
        static let nickname = "zyliad.nickname"
        static let instructions = "zyliad.instructions"
    }
}
