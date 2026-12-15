"""Pin the SHA-256 of every certificate reported by Android's APK verifier."""
import base64
import hashlib
import os
from pathlib import Path
import re
import sys


def verify_certificates(report, expected):
    blocks = re.findall(rb"-----BEGIN CERTIFICATE-----(.*?)-----END CERTIFICATE-----", report, re.S)
    if not blocks or report.count(b"-----BEGIN CERTIFICATE-----") != len(blocks):
        raise ValueError("No complete signing certificate from apksigner")
    for block in blocks:
        der = base64.b64decode(b"".join(block.split()), validate=True)
        if not der or hashlib.sha256(der).hexdigest() != expected:
            raise ValueError("Unexpected Android signing certificate")


if __name__ == "__main__":
    verify_certificates(Path(sys.argv[1]).read_bytes(), os.environ["ANDROID_CERT_SHA256"])
