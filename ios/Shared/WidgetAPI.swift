import Foundation

enum WidgetAPIError: Error {
    case unauthorized
    case http(Int)
    case network(Error)
    case decoding(Error)

    var message: String {
        switch self {
        case .unauthorized: "Jeton refusé par Ostinara."
        case .http(let status): "Erreur du serveur (\(status))."
        case .network: "Pas de connexion à Ostinara."
        case .decoding: "Réponse illisible."
        }
    }
}

enum WidgetAPI {
    static let endpoint = URL(string: "https://ostinara.vercel.app/api/widget")!

    static func fetch(token: String) async throws -> WidgetPayload {
        var request = URLRequest(url: endpoint, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Accept")

        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await URLSession.shared.data(for: request)
        } catch {
            throw WidgetAPIError.network(error)
        }

        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status == 401 { throw WidgetAPIError.unauthorized }
        guard status == 200 else { throw WidgetAPIError.http(status) }

        do {
            return try WidgetPayload.decoder.decode(WidgetPayload.self, from: data)
        } catch {
            throw WidgetAPIError.decoding(error)
        }
    }
}
