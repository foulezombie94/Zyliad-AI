import Foundation

enum ZyliadAPIConfig {
    static let defaultBaseURL = URL(string: "http://127.0.0.1:8080")!

    static func baseURL(bundle: Bundle = .main) -> URL {
        guard
            let plistURL = bundle.url(forResource: "API.local", withExtension: "plist"),
            let data = try? Data(contentsOf: plistURL),
            let plist = try? PropertyListSerialization.propertyList(from: data, format: nil) as? [String: String],
            let rawURL = plist["API_URL"]?.trimmingCharacters(in: .whitespacesAndNewlines),
            let url = URL(string: rawURL),
            let scheme = url.scheme?.lowercased(),
            scheme == "http" || scheme == "https",
            url.host != nil,
            !rawURL.contains("YOUR_")
        else {
            return defaultBaseURL
        }
        return url
    }
}
