// adapted from RegulatedDay ios/App/App/RdNative.swift @ eb54cd3
// The app's own native plugin (1.22.0, T579): the sign-in's token in the iOS keychain – never in the Preferences' plist, which goes
// into iCloud and iTunes backups. The web app's side: `src/mobile/native.ts`, `src/mobile/authStore.ts`.
import Foundation
import UIKit
import Security
import Capacitor

/// The bridge with the app's own plugin registered (Capacitor registers only the plugins of packages by itself).
class FiBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(FiNativePlugin())
    }
}

@objc(FiNativePlugin)
public class FiNativePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "FiNativePlugin"
    public let jsName = "FiNative"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "secretGet", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "secretSet", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "secretRemove", returnType: CAPPluginReturnPromise)
    ]

    private let service = "app.financialintel.ios.secret"

    private func query(_ key: String) -> [String: Any] {
        return [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: key
        ]
    }

    @objc func secretGet(_ call: CAPPluginCall) {
        guard let key = call.getString("key") else {
            call.reject("Must provide a key")
            return
        }
        var q = query(key)
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        let status = SecItemCopyMatching(q as CFDictionary, &item)
        if status == errSecItemNotFound {
            call.resolve([:])
            return
        }
        guard status == errSecSuccess, let data = item as? Data, let value = String(data: data, encoding: .utf8) else {
            call.reject("Keychain read failed (\(status))")
            return
        }
        call.resolve(["value": value])
    }

    @objc func secretSet(_ call: CAPPluginCall) {
        guard let key = call.getString("key"), let value = call.getString("value") else {
            call.reject("Must provide a key and a value")
            return
        }
        let data = Data(value.utf8)
        // This device only, readable once unlocked after a restart (the sync runs while the app goes to the background):
        // never in a backup restored on another device.
        let attributes: [String: Any] = [
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        ]
        var status = SecItemUpdate(query(key) as CFDictionary, attributes as CFDictionary)
        if status == errSecItemNotFound {
            var add = query(key)
            for (k, v) in attributes { add[k] = v }
            status = SecItemAdd(add as CFDictionary, nil)
        }
        if status == errSecSuccess {
            call.resolve()
        } else {
            call.reject("Keychain write failed (\(status))")
        }
    }

    @objc func secretRemove(_ call: CAPPluginCall) {
        guard let key = call.getString("key") else {
            call.reject("Must provide a key")
            return
        }
        let status = SecItemDelete(query(key) as CFDictionary)
        if status == errSecSuccess || status == errSecItemNotFound {
            call.resolve()
        } else {
            call.reject("Keychain removal failed (\(status))")
        }
    }
}
