import SwiftUI

@main
struct OstinaraApp: App {
    @Environment(\.openURL) private var openURL

    var body: some Scene {
        WindowGroup {
            TokenView()
                // Un toucher sur le widget ouvre l'app avec l'adresse de la
                // PWA : on la passe au navigateur.
                .onOpenURL { url in
                    if url.scheme == "https" { openURL(url) }
                }
        }
    }
}
