import Foundation
import WidgetKit

struct OstinaraEntry: TimelineEntry {
    enum State {
        /// `stale` : la derniere reponse connue, l'appel vient d'echouer.
        case loaded(WidgetPayload, stale: Bool)
        case noToken
        case unauthorized
        case failed
    }

    let date: Date
    let state: State
}

struct Provider: TimelineProvider {
    private static let cacheKey = "lastPayload"
    private static let paris = TimeZone(identifier: "Europe/Paris")!

    func placeholder(in context: Context) -> OstinaraEntry {
        OstinaraEntry(date: .now, state: .loaded(.sample, stale: false))
    }

    func getSnapshot(in context: Context, completion: @escaping (OstinaraEntry) -> Void) {
        if context.isPreview {
            completion(placeholder(in: context))
            return
        }
        Task { completion(await load().entry) }
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<OstinaraEntry>) -> Void) {
        Task {
            let (entry, refresh) = await load()
            completion(Timeline(entries: [entry], policy: refresh))
        }
    }

    // MARK: - Chargement

    private func load() async -> (entry: OstinaraEntry, refresh: TimelineReloadPolicy) {
        let now = Date.now
        // Pas de jeton : l'app recharge le widget quand on l'enregistre.
        guard let token = TokenStore.load() else {
            return (OstinaraEntry(date: now, state: .noToken), .never)
        }

        do {
            let payload = try await WidgetAPI.fetch(token: token)
            Self.cache(payload)
            return (OstinaraEntry(date: now, state: .loaded(payload, stale: false)), .after(nextRefresh(after: now)))
        } catch WidgetAPIError.unauthorized {
            return (OstinaraEntry(date: now, state: .unauthorized), .after(now.addingTimeInterval(3600)))
        } catch {
            let retry = TimelineReloadPolicy.after(now.addingTimeInterval(15 * 60))
            if let cached = Self.cached() {
                return (OstinaraEntry(date: now, state: .loaded(cached, stale: true)), retry)
            }
            return (OstinaraEntry(date: now, state: .failed), retry)
        }
    }

    /// Toutes les 30 minutes, et juste apres minuit a Paris pour changer de
    /// morceau du jour (et de semaine le lundi). iOS peut decaler l'appel.
    private func nextRefresh(after now: Date) -> Date {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = Self.paris
        let regular = now.addingTimeInterval(30 * 60)
        let midnight = calendar.nextDate(
            after: now,
            matching: DateComponents(hour: 0, minute: 1),
            matchingPolicy: .nextTime
        ) ?? regular
        return min(regular, midnight)
    }

    // MARK: - Derniere reponse connue (conteneur du widget)

    private static func cache(_ payload: WidgetPayload) {
        if let data = try? WidgetPayload.encoder.encode(payload) {
            UserDefaults.standard.set(data, forKey: cacheKey)
        }
    }

    private static func cached() -> WidgetPayload? {
        guard let data = UserDefaults.standard.data(forKey: cacheKey) else { return nil }
        return try? WidgetPayload.decoder.decode(WidgetPayload.self, from: data)
    }
}
