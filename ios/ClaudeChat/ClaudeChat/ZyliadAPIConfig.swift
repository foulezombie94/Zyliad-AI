import Foundation

enum ZyliadAPIConfig {
    /// Local simulator default. Remote hosts must use HTTPS.
    static let defaultBaseURL = URL(string: "http://127.0.0.1:8080")!

    static func baseURL(bundle: Bundle = .main) -> URL {
        guard
            let plistURL = bundle.url(forResource: "API.local", withExtension: "plist"),
            let data = try? Data(contentsOf: plistURL),
            let plist = try? PropertyListSerialization.propertyList(from: data, format: nil) as? [String: String],
            let rawURL = plist["API_URL"]?.trimmingCharacters(in: .whitespacesAndNewlines),
            let url = URL(string: rawURL),
            isAllowedAPIURL(url),
            !rawURL.contains("YOUR_")
        else {
            return defaultBaseURL
        }
        return url
    }

    static func isAllowedAPIURL(_ url: URL) -> Bool {
        guard let scheme = url.scheme?.lowercased(), let host = url.host?.lowercased(), !host.isEmpty else {
            return false
        }
        if scheme == "https" {
            return true
        }
        return scheme == "http" && isLocalHost(host)
    }

    static func isLocalHost(_ host: String) -> Bool {
        host == "127.0.0.1" || host == "localhost" || host == "::1"
    }
}
