from pathlib import Path
import shutil
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts.install_device_security import install, ANDROID_NS

class NativeIntegrationTests(unittest.TestCase):
    def test_install_and_idempotency(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            shutil.copytree(ROOT / "native", root / "native")
            java = root / "android/app/src/main/java/com/rezwan/ottracker"
            java.mkdir(parents=True)
            (java / "MainActivity.java").write_text("package com.rezwan.ottracker; // generated")
            manifest = root / "android/app/src/main/AndroidManifest.xml"
            manifest.write_text('<manifest xmlns:android="http://schemas.android.com/apk/res/android"><uses-permission android:name="android.permission.INTERNET"/><application/></manifest>')
            install(root); install(root)
            activity = (java / "MainActivity.java").read_text()
            self.assertLess(activity.index("registerPlugin(DeviceSecurityPlugin.class)"), activity.index("super.onCreate"))
            plugin = (java / "DeviceSecurityPlugin.java").read_text()
            self.assertIn("onAuthenticationSucceeded", plugin)
            self.assertIn("result.getResultCode() == Activity.RESULT_OK", plugin)
            self.assertIn("isDeviceSecure()", plugin)
            self.assertIn("public void tapFeedback(PluginCall call)", plugin)
            self.assertIn("performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)", plugin)
            permissions = [e.get("{"+ANDROID_NS+"}name") for e in ET.parse(manifest).getroot().findall("uses-permission")]
            self.assertEqual(permissions.count("android.permission.USE_BIOMETRIC"), 1)
            self.assertFalse(any("SMS" in p for p in permissions))

if __name__ == "__main__":
    unittest.main(verbosity=2)
