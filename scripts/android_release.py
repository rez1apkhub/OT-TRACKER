"""Configure the historic signing identity and verify the finished Android APK."""
from __future__ import annotations

import argparse
import hashlib
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APP_ID = "com.rezwan.ottracker"
BASE_VERSION_CODE = 2400000
VERSION_PREFIX = "2.4.0"
KEYSTORE_NAME = "debug.keystore"
KEY_ALIAS = "androiddebugkey"
KEY_PASSWORD = "android"
SIGNING_START = "// OT TRACKER SIGNING CONFIG START"
SIGNING_END = "// OT TRACKER SIGNING CONFIG END"

def version_details(run: int) -> tuple[int, str]:
    code = BASE_VERSION_CODE + run
    if run < 1 or code > 2100000000:
        raise ValueError("Invalid Android versionCode")
    return code, f"{VERSION_PREFIX}.{run}"

def configure_gradle(root: Path, run: int) -> None:
    code, version = version_details(run)
    key = root / KEYSTORE_NAME
    if not key.is_file():
        raise FileNotFoundError(f"Original signing keystore missing: {key}")
    path = root / "android/app/build.gradle"
    src = path.read_text(encoding="utf-8")
    src, n = re.subn(r"(?m)^([ \t]*versionCode[ \t]+)\d+[ \t]*$", lambda m: m[1] + str(code), src)
    if n != 1:
        raise ValueError("Could not find a single versionCode in android/app/build.gradle")
    src, n = re.subn(r'(?m)^([ \t]*versionName[ \t]+)"[^"]+"[ \t]*$', lambda m: m[1] + f'"{version}"', src)
    if n != 1:
        raise ValueError("Could not find a single versionName in android/app/build.gradle")
    # Explicit project-local signing prevents a GitHub runner or ANDROID_USER_HOME
    # from selecting a newly generated ~/.android/debug.keystore.
    signing = f"""\n{SIGNING_START}
android {{
    signingConfigs {{
        debug {{
            storeFile rootProject.file('../{KEYSTORE_NAME}')
            storeType 'PKCS12'
            storePassword '{KEY_PASSWORD}'
            keyAlias '{KEY_ALIAS}'
            keyPassword '{KEY_PASSWORD}'
        }}
    }}
    buildTypes {{
        debug {{
            signingConfig signingConfigs.debug
        }}
    }}
}}
{SIGNING_END}
"""
    src = re.sub(r"\n?" + re.escape(SIGNING_START) + r".*?" + re.escape(SIGNING_END) + r"\n?", "\n", src, flags=re.S)
    path.write_text(src.rstrip() + signing, encoding="utf-8")
    print(f"Configured {APP_ID}, versionCode={code}, versionName={version}")
    print(f"Debug signing uses the original repository keystore: {key}")

def run_text(command: list[str], label: str) -> str:
    result = subprocess.run(command, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if result.stderr.strip():
        print(f"{label} stderr:\n{result.stderr}", flush=True)
    if result.returncode:
        print(f"{label} stdout:\n{result.stdout}", flush=True)
        raise RuntimeError(f"{label} failed (exit {result.returncode})")
    return result.stdout

def certificate_digest(key: Path) -> str:
    result = subprocess.run(
        ["keytool", "-exportcert", "-keystore", str(key), "-storepass", KEY_PASSWORD, "-alias", KEY_ALIAS],
        capture_output=True
    )
    if result.returncode or not result.stdout:
        print(result.stderr.decode("utf-8", errors="replace"), flush=True)
        raise RuntimeError("Could not export original signing certificate")
    return hashlib.sha256(result.stdout).hexdigest()

def signer_digest(output: str) -> str:
    """Read both legacy apksigner and Android Build Tools 37+ layouts.

    Legacy: Signer #1 certificate SHA-256 digest: ...
    Current: V2 Signer: certificate SHA-256 digest: ...
    Only certificate digests are used (never public-key or SHA-1 digests).
    Refuse multiple signers or conflicting scheme-specific digests.
    """
    counts = re.findall(r"(?im)^\s*Number of signers\s*:\s*(\d+)\s*$", output)
    if any(int(count) != 1 for count in counts):
        raise ValueError("Expected exactly one APK signer")
    digests: list[str] = []
    legacy = re.compile(
        r"\s*Signer\s+#(\d+)\s+certificate\s+SHA-256\s+digest\s*:\s*(.+?)\s*", re.I
    )
    modern = re.compile(
        r"\s*V[1-4](?:\.\d+)?\s+Signer(?:\s+#(\d+))?\s*:\s*certificate\s+SHA-256\s+digest\s*:\s*(.+?)\s*", re.I
    )
    for line in output.splitlines():
        match = legacy.fullmatch(line) or modern.fullmatch(line)
        if not match:
            continue
        if match[1] and int(match[1]) != 1:
            raise ValueError("Unexpected additional APK signer")
        digest = re.sub(r"[:\s]", "", match[2]).lower()
        if not re.fullmatch(r"[0-9a-f]{64}", digest):
            raise ValueError("Invalid APK signer certificate SHA-256 digest")
        digests.append(digest)
    if not digests:
        raise ValueError("apksigner output did not contain a recognized signer certificate SHA-256 digest")
    if len(set(digests)) != 1:
        raise ValueError("Conflicting APK signer certificate digests")
    return digests[0]

def verify_metadata(badging: str, sign_output: str, expected_digest: str, run: int) -> None:
    expected_code, expected_version = version_details(run)
    package = next((line for line in badging.splitlines() if line.startswith("package: ")), "")
    if not package:
        raise ValueError("aapt did not report APK package identity")
    print("APK manifest:", package, flush=True)
    fields = dict(re.findall(r"([A-Za-z][A-Za-z0-9_]*)='([^']*)'", package))
    if fields.get("name") != APP_ID:
        raise ValueError(f"Wrong APK package: {fields.get('name')!r}; expected {APP_ID!r}")
    if fields.get("versionCode") != str(expected_code):
        raise ValueError(f"Wrong APK versionCode: {fields.get('versionCode')!r}; expected {expected_code}")
    if fields.get("versionName") != expected_version:
        raise ValueError(f"Wrong APK versionName: {fields.get('versionName')!r}; expected {expected_version}")
    actual_digest = signer_digest(sign_output)
    print("Original keystore SHA-256:", expected_digest, flush=True)
    print("Built APK signer SHA-256: ", actual_digest, flush=True)
    if actual_digest != expected_digest:
        raise ValueError("APK signing certificate mismatch. Publishing was stopped to protect existing installations.")

def sdk_tools() -> tuple[Path, Path]:
    sdk = os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT")
    if not sdk:
        raise RuntimeError("ANDROID_HOME or ANDROID_SDK_ROOT is not configured")
    dirs = list((Path(sdk) / "build-tools").glob("*"))
    def version_key(path: Path):
        return tuple(map(int, re.findall(r"\d+", path.name))) or (0,)
    for directory in sorted(dirs, key=version_key, reverse=True):
        aapt, apksigner = directory / "aapt", directory / "apksigner"
        if aapt.is_file() and apksigner.is_file():
            return aapt, apksigner
    raise RuntimeError("No Android build-tools installation contains both aapt and apksigner")

def verify_apk(root: Path, run: int) -> None:
    apk = root / "android/app/build/outputs/apk/debug/app-debug.apk"
    if not apk.is_file():
        raise FileNotFoundError(f"APK missing: {apk}")
    aapt, apksigner = sdk_tools()
    print("Android build-tools:", aapt.parent, flush=True)
    badging = run_text([str(aapt), "dump", "badging", str(apk)], "aapt")
    sign_output = run_text([str(apksigner), "verify", "--verbose", "--print-certs", str(apk)], "apksigner")
    print("APK signing report:\n" + sign_output, flush=True)
    expected_digest = certificate_digest(root / KEYSTORE_NAME)
    verify_metadata(badging, sign_output, expected_digest, run)
    print("APK package, versionCode, versionName and original signing certificate verified.", flush=True)

def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=("configure", "verify"))
    args = parser.parse_args()
    try:
        run = int(os.environ["GITHUB_RUN_NUMBER"])
        if args.action == "configure":
            configure_gradle(ROOT, run)
        else:
            verify_apk(ROOT, run)
        return 0
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr, flush=True)
        return 1

if __name__ == "__main__":
    sys.exit(main())
