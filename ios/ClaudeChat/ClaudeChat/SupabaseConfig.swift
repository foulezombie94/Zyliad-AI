import Foundation

enum SupabaseConfig {
    struct Values: Sendable {
        let url: URL
        let publishableKey: String
    }

    static func load(bundle: Bundle = .main) -> Values? {
        guard
            let plistURL = bundle.url(forResource: "Supabase.local", withExtension: "plist"),
            let data = try? Data(contentsOf: plistURL),
            let plist = try? PropertyListSerialization.propertyList(from: data, format: nil) as? [String: String],
            let rawURL = plist["SUPABASE_URL"]?.trimmingCharacters(in: .whitespacesAndNewlines),
            let key = plist["SUPABASE_PUBLISHABLE_KEY"]?.trimmingCharacters(in: .whitespacesAndNewlines),
            let url = URL(string: rawURL),
            url.scheme == "https",
            !key.isEmpty,
            !rawURL.contains("YOUR_PROJECT"),
            !key.contains("YOUR_SUPABASE")
        else {
            return nil
        }
        return Values(url: url, publishableKey: key)
    }
}
