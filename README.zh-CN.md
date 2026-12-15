<p align="center"><img src="docs/icon.png" width="92" alt="LyraBay 图标"></p>
<h1 align="center">LyraBay</h1>
<p align="center">让你的 Navidrome 曲库从桌面跟到口袋。</p>
<p align="center"><a href="https://github.com/nighty35628/LyraBay/releases/latest">下载安装</a> · <a href="https://nighty35628.github.io/LyraBay/">打开网页版</a> · <a href="https://github.com/nighty35628/LyraBay/raw/main/docs/lyrabay.mp4">14 秒动效实录</a> · <a href="README.md">English</a></p>

![黑胶唱片与同步双语歌词，右上角显示律动竖条](docs/vinyl-cn.jpg)

点开底部的迷你播放器，封面会展开到播放页。换一首歌，背景会从上一张封面的颜色逐渐过渡到下一张。手机上左右滑动封面切歌，向下滑动回到曲库。遇到喜欢的那句歌词，点一下就能跳过去。

## 下载安装

在[最新发布页](https://github.com/nighty35628/LyraBay/releases/latest)的 **Assets** 下按平台选择文件。Android 使用以 `-Android.apk` 结尾的安装包。

| 平台 | 下载 | 打开方式 |
| --- | --- | --- |
| macOS 14 及以上 | [通用版 ZIP](https://github.com/nighty35628/LyraBay/releases/latest) | 解压后把 **LyraBay.app** 移入“应用程序”。支持 Apple 芯片和 Intel。 |
| Windows x64 | [便携版 ZIP](https://github.com/nighty35628/LyraBay/releases/latest) | 完整解压，打开 **LyraBay.exe**，保留同目录的资源文件。 |
| Linux x64 | [便携版 tar.gz](https://github.com/nighty35628/LyraBay/releases/latest) | 解压后运行 `./LyraBay/lyrabay`，需要支持 Chromium 沙箱的桌面环境。 |
| Android 8 及以上 | [已签名 APK](https://github.com/nighty35628/LyraBay/releases/latest) | 安装 APK，保持 Android 系统 WebView 为较新版本。 |
| iPhone 和 iPad，iOS 17 及以上 | [带界面资源的 Xcode 工程](https://github.com/nighty35628/LyraBay/releases/latest) | [选择自己的签名团队并运行](ios/README.md)。另提供[未签名 IPA](https://github.com/nighty35628/LyraBay/releases/latest)，需要有效的描述文件和 Apple 签名，无法直接安装。 |
| 浏览器 | [在线使用](https://nighty35628.github.io/LyraBay/) · [自行部署](https://github.com/nighty35628/LyraBay/releases/latest) | 在线版需要支持 HTTPS 的音乐服务器，并允许播放器来源跨域访问。Safari 可从“分享”菜单添加至主屏幕。 |

Mac 版采用本地临时签名，未经 Apple 公证。Windows 版没有发布者签名。每个下载包都在[发布页](https://github.com/nighty35628/LyraBay/releases/latest)提供 SHA-256 校验文件。macOS 弹出来源提示时可查看 [Apple 的说明](https://support.apple.com/zh-cn/102445)。Mac 版 2.x 使用单独的钥匙串条目和播放记录。想保留 1.0 时，请先给其中一个应用改名。

首次打开时填写 Navidrome 的服务地址、用户名和密码。反向代理带路径前缀时，请填完整地址，使用最终可访问的网址。建议使用 HTTPS。客户端支持明确填写的 HTTP 地址，这类连接传输时不加密。在线版无法连接 HTTP 服务器。

<p align="center">
  <img src="docs/home-iphone.jpg" width="30%" alt="手机端的专辑推荐和最近添加">
  <img src="docs/player-iphone.jpg" width="30%" alt="手机端的沉浸式封面和播放控制">
  <img src="docs/lyrics-iphone.jpg" width="30%" alt="手机端的滚动歌词">
</p>

## 播放页样式

[观看 19 秒静音实录，预览黑胶、歌词翻译和环形频谱](https://github.com/nighty35628/LyraBay/raw/main/docs/player-style.mp4)

在 **设置 → 播放页样式** 或播放页右上角的 **···** 里选择「黑胶」。唱片会缓缓转起来，默认 28 秒一圈。暂停时唱片逐渐停下，继续播放时从停下的角度起转。升级后默认沿用「经典」，还可以试试「沉浸」「律动」「纯净」和「歌词」。调整时可以实时预览，本机最多保存 24 套自定义样式。

- **封面和布局** 可选方形、圆角、圆形或黑胶。想专心看歌词时可以隐藏封面。旋转速度、呼吸效果、控制栏和切歌过渡都能单独调整。
- **光效** 可以把竖条、波浪、频谱或点阵放在右上角、底部或唱片周围，也可以关闭律动。背景支持封面取色、模糊封面、流动渐变和纯色。预览使用示例数据，播放页在设备上分析正在播放的音频，无需麦克风。无法获取采样时，律动保持静止。
- **歌词** 在曲库提供相应版本时，点「译」切换译文，点「音」切换音译。可以只翻译当前句、整页双语或仅看译文。点歌词旁的调节按钮切换版本或以 0.1 秒为单位校准时间，按歌曲保存在本机。逐字高亮需要逐字时间标记。播放器不会把歌词发往翻译服务。
- **桌面和定时** 在设置中开启悬浮迷你播放器和桌面歌词。拖到合适的位置后锁定歌词，鼠标点击就能穿透窗口，回到设置即可解锁。睡眠定时可以指定分钟数或播完当前歌曲后停止。播放和暂停时的淡入淡出可单独开启。

<p align="center">
  <img src="docs/style-studio-cn.jpg" width="30%" alt="播放页样式预览和六款预设">
  <img src="docs/style-ring-cn.jpg" width="30%" alt="圆形封面周围的环形频谱">
  <img src="docs/style-words-cn.jpg" width="30%" alt="双语歌词和翻译开关">
</p>

## 听歌

- 按专辑、艺人、歌曲或歌单浏览，搜索整个曲库。可以收藏音乐、创建歌单和添加歌曲。
- 从一首歌开始私人电台。播放器在本地排列候选歌曲，尽量错开同一位艺人，优先选择最近没听过的歌。
- 插入下一首、追加到末尾、上移、下移或移除。重复歌曲各自保留位置。随机播放时保留当前曲目，关闭随机后恢复原顺序。
- 在封面、歌词和队列间切换。支持时间轴歌词与普通文本歌词。动效遵循系统的“减弱动态效果”，也可以在播放器设置里关闭。
- 再次打开时恢复队列和上次进度，等待你主动播放。网络带宽有限时可优先使用 MP3，需要服务器支持转码。
- Mac 提供菜单栏控制和 AirPlay。Apple 移动端接入系统媒体控制，Android 使用 Media3 ExoPlayer 播放并支持媒体通知控制。网页版后台播放受浏览器限制。

![曲库首页，专辑封套旁露出黑胶唱片，下方是最近添加的专辑和迷你播放器](docs/home-cn.jpg)

截图和视频用实际界面搭配虚构曲库、原创封面与示例歌词录制。还可以查看[专辑详情](docs/album.jpg)和[切歌后的冷色背景](docs/switch-android.jpg)。所有发行版均不预置服务器、账号或音频。

### 桌面快捷键

| 功能 | 快捷键 |
| --- | --- |
| 播放或暂停、快退或快进五秒 | 空格、← / → |
| 上一首或下一首 | ⌘← / ⌘→ |
| 播放页、歌词、队列 | ⌘L、⌘Y、⌘J |
| 搜索、收藏、设置 | ⌘F、⌘D、⌘, |
| 随机、循环 | ⇧⌘S、⇧⌘R |

Windows 和 Linux 使用 Ctrl 代替 ⌘。部分按键可能由浏览器接管。

## 隐私和存储

播放器直连你选择的服务器。[Navidrome 的 Subsonic 接口](https://www.navidrome.org/docs/developers/subsonic-api/)在每次请求中使用用户名、随机盐和由密码计算的令牌。请使用 HTTPS，避免公开请求网址和服务器日志。

- Apple 客户端通过钥匙串保存连接。Android 通过 Android Keystore 中的密钥加密保存。Electron 版使用 [safeStorage](https://www.electronjs.org/docs/latest/api/safe-storage)，受保护的存储不可用时仅在本次会话保留登录。
- 网页版的登录信息只留在内存，刷新或关闭后需重新登录。离线缓存只保存界面资源。播放记录、偏好和队列可保留在设备上。在设置里忘记服务器可移除当前连接和对应的播放状态。
- 播放记录默认不上报。收藏和歌单操作会更新服务器。播放器没有埋点，也不依赖外部推荐服务。

## 构建与测试

使用 Node.js 22.15 或更高版本。无需运行 Electron 时可设置环境变量 `ELECTRON_SKIP_BINARY_DOWNLOAD=1`。

```sh
git clone https://github.com/nighty35628/LyraBay.git
cd LyraBay
npm ci
npm run typecheck
npm test
npm run build
```

| 平台 | 构建方法 |
| --- | --- |
| Web | `npm run dev` 启动本地预览，`npm run pack:web` 生成静态站点压缩包。 |
| macOS | 使用 Swift 6 和 macOS SDK，运行 `swift run LyraChecks` 和 `./scripts/build.sh`。`./scripts/release.sh` 会生成本地签名的双架构压缩包。 |
| iOS | 用装有 iOS SDK 的 Xcode 打开 `ios/LyraBay.xcodeproj`，或完成界面构建后运行 `./scripts/build-ios.sh`。`npm run pack:ios-source` 生成带界面资源的工程包。 |
| Windows 与 Linux | `npm run desktop` 启动开发版。在具备 zip、tar 的 macOS 或 Linux 上运行 `npm run pack:desktop` 打包两个 x64 版本。 |
| Android | 使用 JDK 17 及以上和 Android SDK 35，运行 `cd android && ./gradlew :app:assembleDebug`。正式签名密钥由发布者在仓库外管理。 |

运行 `npx playwright install chromium webkit` 安装测试浏览器，然后执行 `npm run test:ui` 和 `npm run test:desktop`。[持续集成配置](.github/workflows/build.yml)中还包含手机模拟器测试，使用回环地址上的虚构曲库与测试音频。请勿将真实服务器信息提交到测试文件或问题报告。

### 自动发布

推送 `v主版本.次版本.修订号` 标签后，GitHub Actions 自动运行测试、打包、签名 Android、核对下载文件、部署网页版并公开 Release。使用 `-check` 后缀可以演练。详见[发布指南](docs/releasing.md#发布-lyrabay)。

### 源码结构

`app/src` 包含 React 和 TypeScript 界面、浏览器音频引擎与队列。`Sources/HarborKit` 和 `Sources/LyraBay` 实现 Apple 平台的协议、AVPlayer 和系统集成。`ios` 提供 iPhone 与 iPad 工程，`android` 实现媒体服务与播放器，`desktop` 负责 Windows 和 Linux 的沙箱客户端。

### 设计参考

桌面队列的交互参考了 [Supersonic](https://github.com/supersonic-app/supersonic)，曲库浏览与搜索参考了 [Feishin](https://github.com/jeffvli/feishin)，时间轴歌词参考了 [Amperfy](https://github.com/BLeeEZ/amperfy)。协议细节见 [OpenSubsonic 文档](https://opensubsonic.github.io/docs/)。界面使用 Manrope 字体与 Lucide 图标，第三方许可随应用打包在 `licenses.txt` 中，Android 版另附 `media3-license.txt`。

[MIT 许可证](LICENSE)
