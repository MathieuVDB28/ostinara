import SwiftUI
import UIKit

/// Les couleurs de la charte Ostinara (src/app/globals.css), clair et sombre.
enum Theme {
    static let primary = dynamic(light: 0x8A5214, dark: 0xE0A34A)
    static let background = dynamic(light: 0xF6F4F1, dark: 0x141210)
    static let foreground = dynamic(light: 0x1C1A17, dark: 0xF2EFEA)
    static let accent = dynamic(light: 0xF2EDE5, dark: 0x2C2720)

    private static func dynamic(light: UInt32, dark: UInt32) -> Color {
        Color(UIColor { traits in
            uiColor(traits.userInterfaceStyle == .dark ? dark : light)
        })
    }

    private static func uiColor(_ hex: UInt32) -> UIColor {
        UIColor(
            red: CGFloat((hex >> 16) & 0xFF) / 255,
            green: CGFloat((hex >> 8) & 0xFF) / 255,
            blue: CGFloat(hex & 0xFF) / 255,
            alpha: 1
        )
    }
}
