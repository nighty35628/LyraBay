# LyraBay for iPhone and iPad

Requires iOS or iPadOS 17 or later. The app uses AVPlayer, the system media controls, AirPlay and Keychain. It reads the interface bundled in `out/web` and connects directly to your configured server.

## Run from a Mac

1. Download the **iOS Source** ZIP from [Releases](https://github.com/nighty35628/LyraBay/releases/latest) and extract the entire folder. It already contains `out/web`. If using a Git checkout instead, run `npm ci` and `npm run build` in the project root first.
2. Open `ios/LyraBay.xcodeproj` in Xcode 16 or later with an iOS SDK. Keep the sibling `Sources` and `out` folders in place.
3. For the simulator, choose an iPhone and press **Run**. For a physical device, select the **LyraBay** target, open **Signing & Capabilities**, select your team and use a unique bundle identifier. Connect the device and press **Run**. See [Apple’s guide to running on a device](https://developer.apple.com/documentation/xcode/running-your-app-in-simulator-or-on-a-device).
4. Sign in with your own server URL, username and password. Prefer HTTPS. Slide the cover sideways to change songs or pull down to return to the library.

An unsigned IPA requires a valid provisioning profile and signature for the target device. Opening the file in Safari will not install it. The web player is available at [LyraBay Web](https://nighty35628.github.io/LyraBay/) for HTTPS libraries with CORS enabled.

## 在 Mac 上运行

1. 从[发布页](https://github.com/nighty35628/LyraBay/releases/latest)下载 **iOS Source** 压缩包，完整解压。里面已有 `out/web` 界面资源。从 Git 克隆的项目需要先在根目录运行 `npm ci` 和 `npm run build`。
2. 用装有 iOS SDK 的 Xcode 16 或更高版本打开 `ios/LyraBay.xcodeproj`，保留相邻的 `Sources` 和 `out` 文件夹。
3. 模拟器可直接运行。真机请在 **Signing & Capabilities** 里选择自己的开发团队，填写唯一的 Bundle Identifier，连接设备并点 **Run**。需要 iOS 或 iPadOS 17 及以上。
4. 填写自己的服务器地址与账号，推荐使用 HTTPS。在播放页左右滑动封面切歌，下滑返回曲库。

未签名的 IPA 需要有效的描述文件和签名，无法直接从 Safari 安装。支持 HTTPS 和跨域访问的服务器也可使用[网页版](https://nighty35628.github.io/LyraBay/)。
