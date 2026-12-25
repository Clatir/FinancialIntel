// adapted from RegulatedDay ios/App/App/RdNative.swift @ eb54cd3
// The app's own native plugin (1.22.0, T579): the sign-in's token in the iOS keychain – never in the Preferences' plist, which goes
// into iCloud and iTunes backups. The web app's side: `src/mobile/native.ts`, `src/mobile/authStore.ts`.
// 1.29.0 (T3): the choice of one screenshot in the system's photos (`src/mobile/pickImage.ts`).
import Foundation
import UIKit
import Security
import ImageIO
import PhotosUI
import UniformTypeIdentifiers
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
        CAPPluginMethod(name: "secretRemove", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pickImage", returnType: CAPPluginReturnPromise)
    ]

    /// The photos on screen and the call they answer – touched on the main thread only.
    private var pickCall: CAPPluginCall?
    private weak var photos: PHPickerViewController?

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

// MARK: - One image from the photos (1.29.0, T3)

/// The system's own picker: it runs outside the app and hands over only the image chosen – no access to the photos is asked for.
extension FiNativePlugin: PHPickerViewControllerDelegate, UIAdaptivePresentationControllerDelegate {
    /// A PNG or a JPEG up to this size goes to the page as it is; anything else (HEIC, a huge picture) as a JPEG at most this big.
    private static let maxBytes = 16 * 1024 * 1024
    private static let maxPixels = 6000

    @objc func pickImage(_ call: CAPPluginCall) {
        // Capacitor calls a plugin on its own queue; the windows are the main thread's.
        DispatchQueue.main.async { [weak self] in
            guard let self = self, let root = self.bridge?.viewController else {
                call.reject("No window to show the photos in")
                return
            }
            if self.pickCall != nil {
                if self.photos?.presentingViewController != nil {
                    call.reject("The photos are open already")
                    return
                }
                // Gone without a word (the system took it away): the old call ends as closed.
                self.finishPick()?.resolve([:])
            }
            var top = root
            while let shown = top.presentedViewController, !shown.isBeingDismissed {
                top = shown
            }
            var configuration = PHPickerConfiguration()
            configuration.filter = .images
            configuration.selectionLimit = 1
            // HEIC as JPEG where the system can give it so.
            configuration.preferredAssetRepresentationMode = .compatible
            let picker = PHPickerViewController(configuration: configuration)
            picker.delegate = self
            self.pickCall = call
            self.photos = picker
            // Swiped down: no answer of the picker itself.
            picker.presentationController?.delegate = self
            top.present(picker, animated: true)
        }
    }

    public func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        picker.dismiss(animated: true)
        guard let call = finishPick() else { return }
        // „Anuluj”: nothing chosen.
        guard let provider = results.first?.itemProvider else {
            call.resolve([:])
            return
        }
        let images = provider.registeredTypeIdentifiers.filter { UTType($0)?.conforms(to: .image) ?? false }
        let readable = [UTType.png.identifier, UTType.jpeg.identifier]
        guard let type = readable.first(where: { images.contains($0) }) ?? images.first else {
            call.reject("Not an image")
            return
        }
        let name = provider.suggestedName ?? ""
        // Answered on a queue of the provider – the reading and the encoding stay off the main thread.
        provider.loadDataRepresentation(forTypeIdentifier: type) { data, error in
            guard let data = data, let image = FiNativePlugin.pageImage(data) else {
                call.reject("The photo could not be read", nil, error)
                return
            }
            call.resolve(["data": image.data.base64EncodedString(), "mime": image.mime, "name": name])
        }
    }

    public func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
        finishPick()?.resolve([:])
    }

    /// The call waiting for the choice, given out once.
    private func finishPick() -> CAPPluginCall? {
        let call = pickCall
        pickCall = nil
        photos = nil
        return call
    }

    /// The image as the page can draw it; nil – no picture in it.
    private static func pageImage(_ data: Data) -> (data: Data, mime: String)? {
        guard let source = CGImageSourceCreateWithData(data as CFData, nil), CGImageSourceGetCount(source) > 0 else { return nil }
        if data.count <= maxBytes, let type = CGImageSourceGetType(source) as String? {
            if type == UTType.png.identifier { return (data, "image/png") }
            if type == UTType.jpeg.identifier { return (data, "image/jpeg") }
        }
        // Decoded straight into the smaller size – never the whole of a huge picture in memory.
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: maxPixels
        ]
        guard let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary),
              let jpeg = UIImage(cgImage: image).jpegData(compressionQuality: 0.92) else { return nil }
        return (jpeg, "image/jpeg")
    }
}
