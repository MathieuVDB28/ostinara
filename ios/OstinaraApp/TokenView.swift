import SwiftUI
import WidgetKit

/// Le seul ecran de l'app : coller le jeton du widget, le verifier, l'enregistrer.
struct TokenView: View {
    @State private var input = ""
    @State private var hasToken = TokenStore.load() != nil
    @State private var status: Status = .idle

    private enum Status: Equatable {
        case idle
        case checking
        case saved(WidgetPayload)
        case savedOffline(String)
        case failed(String)
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    SecureField("Colle le jeton ici", text: $input)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .font(.body.monospaced())
                    Button(action: saveAndCheck) {
                        if status == .checking {
                            ProgressView()
                        } else {
                            Text("Enregistrer et vérifier")
                        }
                    }
                    .disabled(trimmed.isEmpty || status == .checking)
                } header: {
                    Text("Jeton du widget")
                } footer: {
                    Text("La valeur de WIDGET_TOKEN dans Vercel. Elle reste sur ce téléphone, dans le trousseau.")
                }

                statusSection

                if hasToken {
                    Section {
                        Button("Rafraîchir le widget") {
                            WidgetCenter.shared.reloadAllTimelines()
                        }
                        Button("Supprimer le jeton", role: .destructive) {
                            TokenStore.delete()
                            hasToken = false
                            status = .idle
                            WidgetCenter.shared.reloadAllTimelines()
                        }
                    } footer: {
                        Text("Ajoute ensuite le widget Ostinara depuis l'écran d'accueil (appui long, puis +).")
                    }
                }
            }
            .navigationTitle("Ostinara")
            .tint(Theme.primary)
        }
    }

    @ViewBuilder
    private var statusSection: some View {
        switch status {
        case .idle, .checking:
            if hasToken {
                Section { Label("Un jeton est enregistré.", systemImage: "checkmark.seal") }
            }
        case .saved(let payload):
            Section("Réponse d'Ostinara") {
                Label("Jeton accepté", systemImage: "checkmark.circle.fill")
                    .foregroundStyle(.green)
                LabeledContent("Objectifs atteints", value: "\(payload.doneCount)/\(payload.challenges.count)")
                LabeledContent("Morceau du jour", value: payload.songOfTheDay?.title ?? "Aucun")
            }
        case .savedOffline(let message):
            Section {
                Label("Jeton enregistré sans vérification : \(message)", systemImage: "wifi.exclamationmark")
                    .foregroundStyle(.orange)
            }
        case .failed(let message):
            Section {
                Label(message, systemImage: "xmark.octagon.fill")
                    .foregroundStyle(.red)
            }
        }
    }

    private var trimmed: String {
        input.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private func saveAndCheck() {
        let token = trimmed
        status = .checking
        Task {
            do {
                let payload = try await WidgetAPI.fetch(token: token)
                if store(token) { status = .saved(payload) }
            } catch WidgetAPIError.unauthorized {
                // Un jeton refuse n'est pas enregistre : le widget garderait l'ancien.
                status = .failed(WidgetAPIError.unauthorized.message)
            } catch let error as WidgetAPIError {
                if store(token) { status = .savedOffline(error.message) }
            } catch {
                if store(token) { status = .savedOffline(error.localizedDescription) }
            }
        }
    }

    /// Faux si le trousseau refuse : le statut affiche alors l'erreur.
    private func store(_ token: String) -> Bool {
        guard TokenStore.save(token) else {
            status = .failed("Impossible d'écrire dans le trousseau.")
            return false
        }
        input = ""
        hasToken = true
        WidgetCenter.shared.reloadAllTimelines()
        return true
    }
}

#Preview {
    TokenView()
}
