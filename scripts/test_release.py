"""Exercise release gates without contacting GitHub or loading signing material."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import patch

from check_certificate import verify_certificates
import publish

ROOT = Path(__file__).resolve().parents[1]
VERSION_TOOL = ROOT / "scripts/release-version.mjs"


class VersionTests(unittest.TestCase):
    def test_tag_gate(self):
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / "output"

            def plan(tag):
                output.write_text("")
                env = dict(os.environ, GITHUB_REF_NAME=tag, GITHUB_OUTPUT=str(output), LATEST_TAG="v2.4.0")
                run = subprocess.run(["node", VERSION_TOOL, "--plan"], env=env, capture_output=True)
                return run.returncode, output.read_text()

            for tag in ("v2.4.0", "v2.3.999", "v02.4.1", "v2.4.1-dev", "v2.1000.0", "v2101.0.0"):
                code, message = plan(tag)
                self.assertNotEqual(code, 0, tag)
                self.assertEqual(message, "")
            self.assertEqual(plan("v2.4.1"), (0, "version=2.4.1\nbuild=2004001\ncheck=false\n"))
            self.assertEqual(plan("v2.4.1-check"), (0, "version=2.4.1\nbuild=2004001\ncheck=true\n"))

    def test_stamp_every_client(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            files = ["package.json", "package-lock.json", "Resources/Info.plist", "android/app/build.gradle",
                     "ios/project.yml", "ios/LyraBay.xcodeproj/project.pbxproj", "app/src/sheets.tsx"]
            for name in files:
                (root / name).parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(ROOT / name, root / name)
            subprocess.run(["node", VERSION_TOOL], cwd=root, check=True, env=dict(os.environ, RELEASE_VERSION="3.1.7"))
            for name in files:
                self.assertIn("3.1.7", (root / name).read_text())
            for name in files[2:6]:
                self.assertIn("3001007", (root / name).read_text())
            self.assertEqual(json.loads((root / files[1]).read_text())["packages"][""]["version"], "3.1.7")


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.dist = Path(folder.name)
        self.tag, self.sha, self.marker = "v2.4.1", "aa11", "<!-- lyrabay-release:aa11 -->"
        for suffix in publish.PACKAGES:
            f = self.dist / ("LyraBay-2.4.1-" + suffix)
            f.write_text(suffix)
            f.with_name(f.name + ".sha256").write_text(publish.digest(f) + "  " + f.name + "\n")
        manifest = publish.verify_files(self.dist, "2.4.1")
        self.assertEqual(len(manifest), 14)
        self.checksum = publish.fingerprint(manifest)
        self.draft = dict(tag_name=self.tag, draft=True, body=self.marker, assets=[
            dict(name=key, size=size, digest=digest, state="uploaded") for key, (size, digest) in manifest.items()
        ])

    def test_missing_extra_or_corrupt_file(self):
        package = self.dist / "LyraBay-2.4.1-Web.zip"
        extra = self.dist / "unrelated.txt"
        extra.write_text("extra")
        with self.assertRaises(ValueError):
            publish.verify_files(self.dist, "2.4.1")
        extra.unlink()
        package.write_text("corrupt")
        with self.assertRaises(ValueError):
            publish.verify_files(self.dist, "2.4.1")
        package.unlink()
        with self.assertRaises(ValueError):
            publish.verify_files(self.dist, "2.4.1")

    def test_certificate_pin_uses_bytes_not_sdk_labels(self):
        expected = hashlib.sha256(b"fixture").hexdigest()
        pem = b"-----BEGIN CERTIFICATE-----\r\nZml4dHVyZQ==\r\n-----END CERTIFICATE-----\n"
        for label in (b"Signer #1", b"Signer (minSdkVersion=28, maxSdkVersion=35)"):
            verify_certificates(label + b" certificate\n" + pem, expected)
        for report in (b"", b"Signer #1 certificate SHA-256 digest: " + expected.encode(),
                       pem + pem.replace(b"Zml4", b"Qml4"), pem[:-14]):
            with self.assertRaises(ValueError):
                verify_certificates(report, expected)

    def test_moved_tag(self):
        with patch.object(publish, "api", return_value={"sha": "wrong"}):
            with self.assertRaises(ValueError):
                publish.check_ref(self.tag, self.sha)

    def test_preview_never_promotes(self):
        with patch.object(publish, "api") as api:
            with self.assertRaises(ValueError):
                publish.publish(self.tag + "-check", self.sha, self.marker)
            api.assert_not_called()

    def test_draft_gate(self):
        def validate(draft):
            publish.verify_draft(draft, self.tag, self.marker, self.checksum)
        validate(self.draft)
        for change in ({"draft": False}, {"body": "another draft"}, {"tag_name": "v3.0.0"},
                       {"assets": self.draft["assets"][:-1]}):
            with self.assertRaises(ValueError):
                validate({**self.draft, **change})
        self.draft["assets"][0]["digest"] = "changed"
        with self.assertRaises(ValueError):
            validate(self.draft)

    def test_promotion_rechecks_latest_and_manifest(self):
        with patch.dict(os.environ, RELEASE_ID="42", MANIFEST=self.checksum, PREVIOUS_TAG="v2.4.0"):
            with patch.object(publish, "api", side_effect=[self.draft, {"tag_name": "v3.0.0"}]) as api:
                with self.assertRaises(ValueError):
                    publish.publish(self.tag, self.sha, self.marker)
                self.assertEqual(api.call_count, 2)
            live = dict(tag_name=self.tag, draft=False, html_url="Test release")
            with patch.object(publish, "api", side_effect=[self.draft, {"tag_name": "v2.4.0"}, live]) as api:
                publish.publish(self.tag, self.sha, self.marker)
                api.assert_called_with("releases/42", "PATCH", {"draft": False, "make_latest": "true"})


if __name__ == "__main__":
    unittest.main()
