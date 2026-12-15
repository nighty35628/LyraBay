"""Validate a tagged LyraBay build and promote only a complete, verified draft."""
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import subprocess
import sys
import tarfile
import zipfile

PACKAGES = ("Android.apk", "iOS-unsigned.ipa", "iOS-Source.zip", "Linux-x64.tar.gz",
            "macOS-universal.zip", "Web.zip", "Windows-x64.zip")
WEB = {"index.html", "app.js", "app.css", "icon-192.png", "icon-512.png",
       "licenses.txt", "logo.png", "manifest.webmanifest", "manrope.woff2", "sw.js"}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(file):
    h = hashlib.sha256()
    with file.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def verify_files(dist, version):
    packages = ["LyraBay-" + version + "-" + name for name in PACKAGES]
    expected = set(packages) | {name + ".sha256" for name in packages}
    require({p.name for p in dist.iterdir()} == expected, "Missing or extra release files")
    result = {}
    for name in sorted(expected):
        f = dist / name
        require(not f.is_symlink() and f.is_file() and f.stat().st_size, "Invalid file " + name)
        result[name] = [f.stat().st_size, "sha256:" + digest(f)]
        if name in packages:
            checksum = (dist / (name + ".sha256")).read_text().split()
            require(checksum == [result[name][1][7:], name], "Bad SHA-256 for " + name)
    return result


def verify_archives(dist, version, build, site):
    base = "LyraBay-" + version + "-"
    with zipfile.ZipFile(dist / (base + "Web.zip")) as web:
        require(sorted(web.namelist()) == sorted(WEB), "Unexpected web contents")
        # Only these regular files go to Pages. No filesystem paths from the archive.
        site.mkdir()
        for name in WEB:
            (site / name).write_bytes(web.read(name))
    require(("LyraBay " + version).encode() in (site / "app.js").read_bytes(), "Incorrect web version")
    for name, prefix in [
        ("Android.apk", "assets/"),
        ("iOS-unsigned.ipa", "Payload/LyraBay.app/web/"),
        ("macOS-universal.zip", "LyraBay.app/Contents/Resources/web/"),
        ("iOS-Source.zip", base + "iOS-Source/out/web/"),
    ]:
        with zipfile.ZipFile(dist / (base + name)) as z:
            require(z.testzip() is None, "Corrupt archive " + name)
            for asset in WEB:
                require(z.read(prefix + asset) == (site / asset).read_bytes(), name + " differs in " + asset)
            if name.startswith(("macOS", "iOS-unsigned")):
                path = "LyraBay.app/Contents/" if name.startswith("macOS") else "Payload/LyraBay.app/"
                info = plistlib.loads(z.read(path + "Info.plist"))
                require(info["CFBundleShortVersionString"] == version and info["CFBundleVersion"] == build,
                        "Incorrect Apple version in " + name)
    with zipfile.ZipFile(dist / (base + "Windows-x64.zip")) as win:
        require(win.testzip() is None, "Windows ZIP failed CRC")
        for path in ("LyraBay/LyraBay.exe", "LyraBay/resources/app.asar"):
            require(win.getinfo(path).file_size > 0, "Missing " + path)
    with tarfile.open(dist / (base + "Linux-x64.tar.gz")) as linux:
        executable = linux.getmember("LyraBay/lyrabay")
        require(executable.isfile() and executable.mode & 0o111, "Linux player is not executable")
        require(linux.getmember("LyraBay/resources/app.asar").size > 0, "Missing Linux app")


def api(path, method="GET", payload=None):
    command = ["gh", "api", "--method", method, "repos/{owner}/{repo}/" + path]
    if payload is not None:
        command += ["--input", "-"]
    data = subprocess.check_output(command, input=json.dumps(payload).encode() if payload is not None else None)
    return json.loads(data) if data else None


def check_ref(tag, sha):
    require(re.fullmatch(r"v\d+\.\d+\.\d+(?:-check)?", tag), "Unexpected version tag")
    ref = api("commits/" + tag)
    require(ref["sha"] == sha, "Tag moved during this release")


def notes(tag, sha, previous, marker):
    repo = os.environ["GITHUB_REPOSITORY"]
    changelog = api("releases/generate-notes", "POST", {
        "tag_name": tag, "target_commitish": sha, "previous_tag_name": previous
    })["body"]
    # Releases with direct commits may have no PR entries.
    commits = subprocess.check_output(
        ["git", "log", "-n", "25", "--no-merges", "--format=%h %s", previous + ".." + sha],
        text=True).splitlines()
    changes = "\n".join("- " + chr(96) + c.replace(chr(96), "'") + chr(96) for c in commits)
    return f"""[简体中文](https://github.com/{repo}/blob/{tag}/README.zh-CN.md) · [English](https://github.com/{repo}/blob/{tag}/README.md) · [Web](https://{repo.split('/')[0]}.github.io/{repo.split('/')[1]}/)

| 平台 / Platform | 下载 / Download |
| --- | --- |
| macOS 14+ | Universal ZIP · Apple silicon & Intel · 本地签名，未经公证 / ad-hoc signed |
| Windows x64 | Portable ZIP · 无发布者签名 / unsigned |
| Linux x64 | Portable tar.gz |
| Android 8+ | 已签名 APK / signed APK |
| iOS 17+ | Xcode source kit & unsigned IPA · 安装前需 Apple 签名 / requires signing |
| Web | Static ZIP · HTTPS + CORS |

每个包均附 SHA-256 校验文件。Each download includes a SHA-256 checksum.

## 更新内容 / Changes

{changes}

{changelog}

{marker}"""


def fingerprint(manifest):
    return hashlib.sha256(json.dumps(manifest, sort_keys=True).encode()).hexdigest()


def verify_draft(draft, tag, marker, expected):
    require(draft["tag_name"] == tag and draft["draft"] and marker in draft["body"],
            "Refusing to overwrite an unrelated or public release")
    uploaded = draft["assets"]
    manifest = {a["name"]: [a["size"], a["digest"]] for a in uploaded if a["state"] == "uploaded"}
    require(len(uploaded) == 2 * len(PACKAGES) and fingerprint(manifest) == expected,
            "GitHub release asset set, size or digest mismatch")


def stage(tag, sha, marker):
    version, build = os.environ["RELEASE_VERSION"], os.environ["BUILD_NUMBER"]
    preview = tag == "v" + version + "-check"
    require(preview or tag == "v" + version, "Mismatched release version")
    dist = Path("dist")
    manifest = verify_files(dist, version)
    verify_archives(dist, version, build, Path("site"))
    expected = fingerprint(manifest)
    print("Verified all seven packages and their checksums.", flush=True)
    previous = api("releases/latest")["tag_name"]
    require(preview or previous == os.environ["PREVIOUS_TAG"], "The latest release changed")
    matches = [r for r in api("releases?per_page=100") if r["tag_name"] == tag]
    fields = {"tag_name": tag, "target_commitish": sha, "name": "LyraBay " + tag[1:],
              "body": notes(tag, sha, previous, marker), "draft": True}
    if matches:
        require(len(matches) == 1 and matches[0]["draft"] and marker in (matches[0]["body"] or ""),
                "Tag already has a release that this workflow cannot update")
        draft = api("releases/" + str(matches[0]["id"]), "PATCH", fields)
    else:
        draft = api("releases", "POST", fields)
    path = "releases/" + str(draft["id"])
    try:
        # Replace incomplete files only in the draft owned by this commit.
        subprocess.run(["gh", "release", "upload", tag, "--clobber",
                        *[str(dist / name) for name in manifest]], check=True)
        verify_draft(api(path), tag, marker, expected)
        print("GitHub verified all 14 asset digests.", flush=True)
        with open(os.environ["GITHUB_OUTPUT"], "a") as out:
            out.write(f"release_id={draft['id']}\nmanifest={expected}\n")
    finally:
        if preview:
            candidate = api(path)
            require(candidate["draft"] and marker in candidate["body"], "Cannot remove this release")
            api(path, "DELETE")
            print("Rehearsal complete. Removed the temporary draft.")


def publish(tag, sha, marker):
    require(not tag.endswith("-check"), "A rehearsal cannot be published")
    path = "releases/" + str(int(os.environ["RELEASE_ID"]))
    verify_draft(api(path), tag, marker, os.environ["MANIFEST"])
    require(api("releases/latest")["tag_name"] == os.environ["PREVIOUS_TAG"], "Newer release detected")
    release = api(path, "PATCH", {"draft": False, "make_latest": "true"})
    require(not release["draft"] and release["tag_name"] == tag, "Publication failed")
    print(release["html_url"])


if __name__ == "__main__":
    tag, sha = os.environ["GITHUB_REF_NAME"], os.environ["GITHUB_SHA"]
    check_ref(tag, sha)
    marker = "<!-- lyrabay-release:" + sha + " -->"
    {"stage": stage, "publish": publish}[sys.argv[1]](tag, sha, marker)
