import Foundation
import Security

/// Le jeton du widget, dans le Keychain.
///
/// L'app et le widget declarent le meme groupe en premier dans
/// `keychain-access-groups` (fichiers .entitlements) : sans
/// `kSecAttrAccessGroup`, c'est ce groupe qui est utilise, donc les deux lisent
/// le meme element.
enum TokenStore {
    private static let service = "ostinara.widget"
    private static let account = "token"

    private static var baseQuery: [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
    }

    static func load() -> String? {
        var query = baseQuery
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess,
              let data = item as? Data,
              let token = String(data: data, encoding: .utf8),
              !token.isEmpty
        else { return nil }
        return token
    }

    @discardableResult
    static func save(_ token: String) -> Bool {
        delete()
        var query = baseQuery
        query[kSecValueData as String] = Data(token.utf8)
        // Le widget se rafraichit telephone verrouille : il doit pouvoir lire
        // le jeton apres le premier deverrouillage.
        query[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        return SecItemAdd(query as CFDictionary, nil) == errSecSuccess
    }

    static func delete() {
        SecItemDelete(baseQuery as CFDictionary)
    }
}
