import Foundation

/// La reponse de `GET /api/widget`, telle que le serveur l'envoie.
struct WidgetPayload: Codable, Equatable {
    struct Week: Codable, Equatable {
        /// Lundi, YYYY-MM-DD (Paris).
        let start: String
        /// Dimanche, YYYY-MM-DD (Paris).
        let end: String
    }

    struct Challenge: Codable, Equatable, Identifiable {
        let id: String
        let title: String
        /// Entre 0 et 1.
        let progress: Double?
        let done: Bool
    }

    struct Song: Codable, Equatable {
        let id: String
        let title: String
        let artist: String
    }

    let generatedAt: Date
    let week: Week
    let challenges: [Challenge]
    let songOfTheDay: Song?

    var doneCount: Int { challenges.filter(\.done).count }
}

extension WidgetPayload {
    /// `generatedAt` vient de `Date.toISOString()` : avec millisecondes, que
    /// `.iso8601` ne sait pas lire.
    static let decoder: JSONDecoder = {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .custom { decoder in
            let container = try decoder.singleValueContainer()
            let value = try container.decode(String.self)
            let withFraction = ISO8601DateFormatter()
            withFraction.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            if let date = withFraction.date(from: value) ?? ISO8601DateFormatter().date(from: value) {
                return date
            }
            throw DecodingError.dataCorruptedError(in: container, debugDescription: "Date invalide : \(value)")
        }
        return decoder
    }()

    static let encoder: JSONEncoder = {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        return encoder
    }()

    /// Pour les apercus Xcode et la galerie de widgets.
    static let sample = WidgetPayload(
        generatedAt: .now,
        week: Week(start: "2026-12-14", end: "2026-12-20"),
        challenges: [
            Challenge(id: "1", title: "Passer « Wild West End » à 67 BPM", progress: 0.5, done: false),
            Challenge(id: "2", title: "Reprendre l'intro de « Enter Sandman »", progress: 1, done: true),
            Challenge(id: "3", title: "Jouer 3 jours cette semaine", progress: 0.33, done: false),
        ],
        songOfTheDay: Song(id: "s", title: "Takoyaki", artist: "Ultra Vomit")
    )
}
