<p align="center"><img src="docs/icon.png" width="100" alt="LyraBay 图标"></p>
<h1 align="center">LyraBay</h1>
<p align="center">在 Mac 上聆听你的 Navidrome 曲库。</p>
<p align="center"><a href="https://github.com/nighty35628/LyraBay/releases/latest">下载 macOS 版</a> · <a href="README.md">English</a> · <a href="LICENSE">MIT 开源协议</a></p>

![LyraBay 的浅色首页，展示精选唱片、最近添加与随心听](docs/home-cn.jpg)

LyraBay 使用 SwiftUI 和 AVFoundation 编写，支持 macOS 14 及以上版本。内置简体中文、英文、浅色和深色外观，无第三方运行时依赖。

## 安装与连接

1. 在 [Releases](https://github.com/nighty35628/LyraBay/releases/latest) 下载通用版 ZIP，支持 Apple 芯片和 Intel Mac。
2. 解压后将 **LyraBay.app** 放进「应用程序」。发布包使用本地临时签名，未经 Apple 公证。如果 macOS 提示无法验证开发者，请先核对来源并参阅 [Apple 的说明](https://support.apple.com/zh-cn/102445)，也可以按下文从源码构建。
3. 填写你的 Navidrome 服务器地址、用户名和密码。如果使用反向代理，请保留完整的服务路径。建议使用 HTTPS。

校验下载文件时，将同名的 `.sha256` 校验文件放在 ZIP 旁边，在该目录执行 `shasum -a 256 -c LyraBay-1.0.0-macOS-universal.zip.sha256`。

## 听歌

- **搜索与收藏** 支持按歌曲、专辑、艺人搜索，按添加时间、最近播放、播放频率或名称浏览专辑。点爱心收藏，右键歌曲可以新建歌单或加到已有歌单。
- **从这首听起** 以选中的歌开头，从服务器抽取随机歌曲，在本机去重、错开相同艺人，并优先选择近期没听过的歌。
- **管理队列** 可以指定下一首、追加、移除和上下移动。开启随机播放时保留当前歌曲，关闭后还原原有顺序。歌单中的重复歌曲会分别保留。
- **断点续听** 重启时恢复队列和进度，并保持暂停。可通过 Mac 媒体键、菜单栏迷你播放器和 AirPlay 选择器控制播放。
- **同步歌词** 点左下角封面打开放大播放页，点击带时间戳的歌词可以跳转。若服务器只提供纯文本，也能阅读。
- **原音与转码** 优先请求 MP3、M4A、FLAC 等受支持的原文件。遇到 Ogg、Opus 或原文件播放失败时，向 Navidrome 请求 MP3。此功能需要服务器开启转码。也可以在设置中选择所有歌曲优先请求 MP3。

![专辑详情和播放队列](docs/album.jpg)

![同步歌词播放页](docs/player-cn.jpg)

截图中的艺人、音乐和歌词均为演示数据，封面为原创图形。应用不内置服务器、账号或音乐文件。

## 快捷键

| 操作 | 快捷键 |
| --- | --- |
| 播放或暂停 | 空格或 ⌘P |
| 后退或快进 5 秒 | ← / → |
| 上一首或下一首 | ⌘← / ⌘→ |
| 搜索、刷新 | ⌘F / ⌘R |
| 队列、歌词 | ⌘J / ⌘Y |
| 展开或收起播放页 | ⌘L |
| 收藏当前歌曲 | ⌘D |
| 随机播放、切换循环模式 | ⇧⌘S / ⇧⌘R |
| 后退、前进 | ⌘[ / ⌘] |
| 设置 | ⌘, |

## 隐私与数据

服务器地址和登录凭据保存在 macOS 钥匙串中。应用按 [Navidrome 接口文档](https://www.navidrome.org/docs/developers/subsonic-api/) 为每次请求生成随机盐和认证令牌。若显式填写 `http://`，传输未加密，用户名和认证令牌也会经过网络。建议使用可信的 HTTPS 地址，请勿分享完整请求链接或含登录信息的日志。

每个服务器与用户的播放队列、进度和最近 100 首歌曲保存在本机 `~/Library/Application Support/LyraBay/` 中。应用在内存里缓存封面。「移除连接」会清除当前账号的连接及本地播放状态。

播放记录默认只保存在本机。手动开启同步后，应用会向 Navidrome 报告正在播放的歌曲，实际播放达到半首或 4 分钟时提交一次播放记录，取较早的时间。收藏和歌单操作会按你的选择写入服务器。应用没有埋点，封面与歌词来自你的服务器。

## 构建与测试

准备好 Swift 6 和 macOS SDK，安装 Xcode 或 Command Line Tools 即可。

```sh
git clone https://github.com/nighty35628/LyraBay.git
cd LyraBay
swift run LyraChecks
./scripts/build.sh
open dist/LyraBay.app
```

`./scripts/build.sh --universal` 构建通用版。`./scripts/release.sh` 运行离线测试，构建并签名应用，输出 ZIP 和 SHA-256 校验文件到 `dist/`。不会自动发布。

`Sources/HarborKit` 包含网络接口、队列、歌曲排序和歌词逻辑。`Sources/LyraBay` 包含界面、音频引擎、系统媒体控制和本地存储。测试默认使用模拟数据。可选的 `swift run LyraChecks --live` 只读检查从标准输入依次读取三行，分别为服务地址、用户名和密码。请通过可信的本地来源传入，避免凭据进入命令历史。应用可执行文件的 `--check-connection` 参数能检查已保存的连接。

## 设计参考

桌面控制和队列参考 [Supersonic](https://github.com/supersonic-app/supersonic)，曲库和搜索参考 [Feishin](https://github.com/jeffvli/feishin)，歌词交互参考 [Amperfy](https://github.com/BLeeEZ/amperfy)。客户端和图标均为独立实现，协议参考 [OpenSubsonic 文档](https://opensubsonic.github.io/docs/)。

[MIT 开源协议](LICENSE)
