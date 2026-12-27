"""Verify Gradle signing patch and both success/failure paths of APK identity checking."""
import contextlib
import io
from pathlib import Path
import shutil
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts.android_release import (
    APP_ID, BASE_VERSION_CODE, VERSION_PREFIX, configure_gradle, certificate_digest,
    signer_digest, verify_metadata, version_details, SIGNING_START
)

class AndroidReleaseTests(unittest.TestCase):
    def test_configure_original_signing(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            shutil.copy(ROOT / "debug.keystore", root / "debug.keystore")
            gradle = root / "android/app/build.gradle"
            gradle.parent.mkdir(parents=True)
            gradle.write_text('android {\n  defaultConfig {\n    applicationId "com.rezwan.ottracker"\n    versionCode 1\n    versionName "1.0"\n  }\n}\n')
            configure_gradle(root, 4)
            text = gradle.read_text()
            self.assertIn("versionCode 2400004", text)
            self.assertIn('versionName "2.4.0.4"', text)
            self.assertIn("storeFile rootProject.file('../debug.keystore')", text)
            self.assertIn("keyAlias 'androiddebugkey'", text)
            self.assertIn("storeType 'PKCS12'", text)
            self.assertIn("signingConfig signingConfigs.debug", text)
            configure_gradle(root, 5)
            text = gradle.read_text()
            self.assertEqual(text.count(SIGNING_START), 1)
            self.assertIn("versionCode 2400005", text)
            self.assertGreater(BASE_VERSION_CODE + 1, 2201005)

    def test_identity_matches_and_rejects_mismatch(self):
        digest = certificate_digest(ROOT / "debug.keystore")
        self.assertEqual(len(digest), 64)
        code, name = version_details(4)
        badging = f"package: name='{APP_ID}' versionCode='{code}' versionName='{name}' platformBuildVersionName='14'\n"
        actual = "Signer #1 certificate SHA-256 digest: " + ":".join(digest[i:i+2].upper() for i in range(0,64,2))
        self.assertEqual(signer_digest(actual), digest)
        verify_metadata(badging, actual, digest, 4)
        with self.assertRaisesRegex(ValueError, "mismatch"):
            verify_metadata(badging, "Signer #1 certificate SHA-256 digest: " + "0"*64, digest, 4)
        with self.assertRaisesRegex(ValueError, "Wrong APK versionCode"):
            verify_metadata(badging.replace(str(code), "1"), actual, digest, 4)
        with self.assertRaisesRegex(ValueError, "Wrong APK package"):
            verify_metadata(badging.replace(APP_ID, "wrong.app"), actual, digest, 4)
        with self.assertRaisesRegex(ValueError, "recognized signer certificate"):
            signer_digest("unrecognized output")
        # Android build-tools 37.0.0 report observed in the actual GitHub build.
        modern = (
            "Verifies\n"
            "Verified using v1 scheme (JAR signing): true\n"
            "Verified using v2 scheme (APK Signature Scheme v2): true\n"
            "Number of signers: 1\n"
            "V2 Signer: certificate DN: CN=Android Debug, O=Android, C=US\n"
            "V2 Signer: certificate SHA-256 digest: " + digest + "\n"
            "V2 Signer: public key SHA-256 digest: " + "a"*64 + "\n"
        )
        self.assertEqual(signer_digest(modern), digest)
        verify_metadata(badging, modern, digest, 4)
        with self.assertRaisesRegex(ValueError, "mismatch"):
            verify_metadata(badging, modern.replace(digest, "0"*64), digest, 4)
        with self.assertRaisesRegex(ValueError, "exactly one"):
            signer_digest(modern.replace("Number of signers: 1", "Number of signers: 2"))
        with self.assertRaisesRegex(ValueError, "Conflicting"):
            signer_digest(modern + "V3 Signer: certificate SHA-256 digest: " + "0"*64)


if __name__ == "__main__":
    unittest.main(verbosity=2)
