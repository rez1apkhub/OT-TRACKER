"""Install the native, Android-only device authentication bridge after cap sync."""
from pathlib import Path
import shutil
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
ANDROID_NS = "http://schemas.android.com/apk/res/android"

def install(root: Path = ROOT) -> None:
    src = root / "native"
    java = root / "android/app/src/main/java/com/rezwan/ottracker"
    manifest = root / "android/app/src/main/AndroidManifest.xml"
    if not (java / "MainActivity.java").is_file() or not manifest.is_file():
        raise FileNotFoundError("Generate/sync the original Android project with npx cap add android and npx cap sync android first.")
    for filename in ("MainActivity.java", "DeviceSecurityPlugin.java"):
        shutil.copy2(src / filename, java / filename)
    ET.register_namespace("android", ANDROID_NS)
    tree = ET.parse(manifest)
    m = tree.getroot()
    key = "{" + ANDROID_NS + "}name"
    if not any(e.get(key) == "android.permission.USE_BIOMETRIC" for e in m.findall("uses-permission")):
        ET.SubElement(m, "uses-permission", {key: "android.permission.USE_BIOMETRIC"})
    tree.write(manifest, encoding="utf-8", xml_declaration=True)
    print("Registered native Android screen-lock verification (no SMS or network required).")

if __name__ == "__main__":
    install()
