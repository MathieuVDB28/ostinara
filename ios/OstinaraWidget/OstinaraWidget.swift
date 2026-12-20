import SwiftUI
import WidgetKit

@main
struct OstinaraWidget: Widget {
    let kind = "OstinaraWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: Provider()) { entry in
            OstinaraWidgetView(entry: entry)
                .containerBackground(Theme.background, for: .widget)
                .widgetURL(URL(string: "https://ostinara.vercel.app/accueil"))
        }
        .configurationDisplayName("Ostinara")
        .description("Tes objectifs de la semaine et le morceau du jour.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

// MARK: - Vues

struct OstinaraWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: OstinaraEntry

    var body: some View {
        switch entry.state {
        case .loaded(let payload, let stale):
            switch family {
            case .systemMedium: MediumView(payload: payload, stale: stale)
            default: SmallView(payload: payload, stale: stale)
            }
        case .noToken:
            MessageView(icon: "key", text: "Ouvre l'app Ostinara pour ajouter ton jeton.")
        case .unauthorized:
            MessageView(icon: "lock", text: "Jeton refusé. Mets-le à jour dans l'app Ostinara.")
        case .failed:
            MessageView(icon: "wifi.slash", text: "Ostinara est injoignable pour l'instant.")
        }
    }
}

private struct Header: View {
    let stale: Bool

    var body: some View {
        HStack(spacing: 4) {
            Image(systemName: "music.note")
            Text("Ostinara")
            if stale {
                Spacer(minLength: 0)
                Image(systemName: "icloud.slash").foregroundStyle(.secondary)
            }
        }
        .font(.caption2.weight(.semibold))
        .foregroundStyle(Theme.primary)
    }
}

private struct SongBlock: View {
    let song: WidgetPayload.Song?

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text("Morceau du jour")
                .font(.caption2)
                .foregroundStyle(.secondary)
            if let song {
                Text(song.title)
                    .font(.headline)
                    .foregroundStyle(Theme.foreground)
                    .lineLimit(2)
                if !song.artist.isEmpty {
                    Text(song.artist)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
            } else {
                Text("Rien à apprendre pour l'instant")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
    }
}

private struct SmallView: View {
    let payload: WidgetPayload
    let stale: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Header(stale: stale)
            SongBlock(song: payload.songOfTheDay)
            Spacer(minLength: 0)
            if payload.challenges.isEmpty {
                Text("Plan de la semaine à lancer")
                    .font(.caption2)
                    .foregroundStyle(.secondary)
            } else {
                HStack(spacing: 6) {
                    Gauge(value: Double(payload.doneCount), in: 0...Double(payload.challenges.count)) {
                        EmptyView()
                    }
                    .gaugeStyle(.accessoryLinearCapacity)
                    .tint(Theme.primary)
                    Text("\(payload.doneCount)/\(payload.challenges.count)")
                        .font(.caption2.weight(.semibold).monospacedDigit())
                        .foregroundStyle(Theme.foreground)
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

private struct MediumView: View {
    let payload: WidgetPayload
    let stale: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Header(stale: stale)
            HStack(alignment: .top, spacing: 12) {
                VStack(alignment: .leading, spacing: 6) {
                    if payload.challenges.isEmpty {
                        Text("Ouvre Ostinara pour lancer le plan de la semaine.")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(payload.challenges.prefix(3)) { challenge in
                            ChallengeRow(challenge: challenge)
                        }
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)

                SongBlock(song: payload.songOfTheDay)
                    .frame(width: 110, alignment: .leading)
            }
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

private struct ChallengeRow: View {
    let challenge: WidgetPayload.Challenge

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            HStack(spacing: 4) {
                Image(systemName: challenge.done ? "checkmark.circle.fill" : "circle")
                    .foregroundStyle(challenge.done ? Theme.primary : .secondary)
                Text(challenge.title)
                    .foregroundStyle(Theme.foreground)
                    .lineLimit(1)
            }
            .font(.caption2)
            ProgressView(value: challenge.done ? 1 : challenge.progress ?? 0)
                .tint(Theme.primary)
        }
    }
}

private struct MessageView: View {
    let icon: String
    let text: String

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Header(stale: false)
            Spacer(minLength: 0)
            Image(systemName: icon).foregroundStyle(Theme.primary)
            Text(text)
                .font(.caption)
                .foregroundStyle(Theme.foreground)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

// MARK: - Apercus

#Preview(as: .systemSmall) {
    OstinaraWidget()
} timeline: {
    OstinaraEntry(date: .now, state: .loaded(.sample, stale: false))
    OstinaraEntry(date: .now, state: .noToken)
}

#Preview(as: .systemMedium) {
    OstinaraWidget()
} timeline: {
    OstinaraEntry(date: .now, state: .loaded(.sample, stale: false))
    OstinaraEntry(date: .now, state: .loaded(.sample, stale: true))
}
