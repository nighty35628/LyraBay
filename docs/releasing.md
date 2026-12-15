# Publishing LyraBay

[简体中文](#发布-lyrabay) · [Release runs](https://github.com/nighty35628/LyraBay/actions/workflows/release.yml)

## Release from main

Push one new stable version tag on a commit already on `main`. For example, after 2.4.0, the following commands release 2.4.1.

```sh
git fetch origin main --tags
git tag v2.4.1 origin/main
git push origin refs/tags/v2.4.1
```

The [Release workflow](../.github/workflows/release.yml) creates the GitHub release. Leave the GitHub **Publish release** button to the workflow. Plain pushes and pull requests run [Build and test](../.github/workflows/build.yml) without signing or publishing.

Use `vMAJOR.MINOR.PATCH` with decimal components and no leading zeros. Each of the last two components must fit in three digits. The workflow rejects a version at or below the latest public release. In its disposable checkouts, it sets the package versions, the About label, the Gradle version, the macOS property list and the iOS project versions. Apple build numbers and Android version codes use `major × 1,000,000 + minor × 1,000 + patch`, up to 2,100,000,000. The release job leaves the source branch unchanged.

## Rehearse without publishing

Use a fresh **-check** tag for a complete rehearsal. It uses the release signing identity, verifies a temporary GitHub draft, removes the draft and uploads the Pages artifact. It skips live deployment and publication.

```sh
git fetch origin main --tags
git tag v2.4.1-check origin/main
git push origin refs/tags/v2.4.1-check
```

Follow the run in [Actions](https://github.com/nighty35628/LyraBay/actions/workflows/release.yml). A successful rehearsal has green **plan**, **build** and **stage** jobs. **pages** and **publish** are skipped. The tag itself is separate from a release. You can remove a rehearsal tag after its run finishes. Use a stable tag on the tested commit when ready.

## Publication and recovery

1. The workflow checks that the commit is on main, then runs desktop, browser, Android emulator and iPhone simulator tests. It packages Apple silicon and Intel together, builds both desktop x64 archives, and prepares the Android, iOS and Web assets.
2. The `android-release` environment signs the APK on a clean runner. Its keystore and password are available only to the signing step. It compares the certificate against the existing Android release identity and checks the app ID, version and APK alignment.
3. The workflow expects seven packages and seven individual SHA-256 files. It checks archive contents, generates notes from the last release, uploads a draft, and compares the sizes and SHA-256 digests reported by GitHub. The Web ZIP supplies the exact files for Pages.
4. A stable tag deploys GitHub Pages, rechecks the tag, latest release and draft assets, and publishes the draft as **Latest**. A failed build never reaches the signing job. A failed deployment leaves the draft unpublished.

For a temporary runner or network failure, use **Re-run failed jobs** on the same run. A retry can update only the workflow's own draft for the same commit. A new tag is needed after a code change. If only the final publication step fails, the Web update may already be live. Check the draft and deployment before retrying. Never move a public release tag. To run the release checks locally with Python 3 and Node.js installed, use `python3 -B scripts/test_release.py`. No signing identity or network access is needed for those tests.

## Repository settings

- The environment `android-release` permits **tags** matching `v*.*.*`. Restrict who can push release tags. Keep the existing app signing identity for upgrades. The environment holds Secrets `ANDROID_KEYSTORE_BASE64` (base64 PKCS#12, alias `lyrabay`) and `ANDROID_KEYSTORE_PASSWORD`, plus the variable `ANDROID_CERT_SHA256` (lowercase hexadecimal without colons). Missing values or a certificate mismatch stop publication. Keep a separate backup of the key.
- Pages uses **GitHub Actions** as its publishing source. The `github-pages` environment must permit the same tags. The deployment job uses `pages: write` and `id-token: write`. The draft and publication jobs use `contents: write`.
- macOS uses an ad-hoc signature without Apple notarization. Windows is unsigned. iOS includes an Xcode project with the built interface and an unsigned IPA. iPhone installation still requires Apple signing. No Navidrome account or server belongs in release settings.

## 发布 LyraBay

正式发布时，将新的版本标签推到已合入 `main` 的提交。例如在 2.4.0 之后发布 2.4.1，可以执行以下命令。

```sh
git fetch origin main --tags
git tag v2.4.1 origin/main
git push origin refs/tags/v2.4.1
```

GitHub Actions 会创建 Release。无需在网页提前创建或公开同名版本。普通推送和 PR 只做构建与测试。

- **演练**　把两条标签命令中的 `v2.4.1` 都换成 `v2.4.1-check`。流程会使用正式签名、上传并校验临时草稿，然后删除草稿。网页部署和正式发布会跳过。可以在[发布记录](https://github.com/nighty35628/LyraBay/actions/workflows/release.yml)查看结果。
- **版本号**　使用三段数字，后两段各不超过三位，禁止前导零。正式版本必须高于最新公开版本。打包时自动写入各端版本和构建号，源码分支保持原样。
- **发布顺序**　所有平台测试通过后，签名并核对 Android 证书，检查 7 个包和 7 份 SHA-256 文件，自动生成更新日志，上传草稿并比对 GitHub 校验值。网页版从同一份 Web ZIP 部署。部署成功后再次核对标签和草稿，再公开 Release。
- **故障处理**　临时网络或运行环境故障可以在 Actions 中选择 “Re-run failed jobs”。部署失败时草稿保持未公开。若最后的公开步骤失败，网页版可能已经更新。代码有改动时使用新标签，保留已发布标签的原始指向。
- **签名**　Android 沿用项目密钥，配置项见上方 Repository settings。macOS 为本地签名，未经公证。Windows 暂无发布者签名。iOS 提供未签名 IPA 和 Xcode 工程，安装到真机需 Apple 签名。
