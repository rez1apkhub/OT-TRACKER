# OT TRACKER 2.4.2 — Auto PIN Unlock & Colorful Monthly Reports

Android / Capacitor source update for the original OT Tracker project. Runs offline.

## Deploy
1. In the installed old app, Settings > Backup > Show / Copy. Store the complete JSON outside the app before upgrading.
2. Extract this ZIP and upload its contents (including the hidden `.github` directory, `native/`, `scripts/` and original `debug.keystore`) to the ROOT of the **same existing GitHub repository**. Do not make a nested project folder.
3. Run the Build APK workflow; it will test calculations, mandatory PIN, recovery flow, native bridge installation and backup migration, install dependencies, assemble the APK, then verify its version, package identity and signing certificate.
4. Download the OT-Tracker-APK artifact. Install as an update, not an uninstall/reinstall. The package ID and debug signing key are unchanged, and the workflow now uses Android versionCode 2,420,000 + GitHub run number, which is higher than the previous run-number-only scheme (assuming an older versionCode below this base). Continue using the same repository/workflow and a higher run number. The Android package installer still requires an equal signing certificate and a higher versionCode than the installed APK.
5. On first launch, verify your Android screen lock and set an App PIN with an optional hint. Existing password users can enter their previous password or use device verification to migrate to a new PIN. The app then checks for existing data on that device. It asks for permission before loading the previous records. Select Restore previous data to continue, or Start with blank data to archive the old data locally and open a new empty profile. A phone without previous data starts blank with the calculation rules intact. If previous records are absent despite having used the old app, paste the previous JSON or import the saved file, preview, and confirm restore. A restore replaces records and keeps a local pre-restore safety copy.

## Rules
- OT rate = rounded-to-two-decimals (gross × basic percentage / divisor). Earnings use that rounded rate.
- Sixteen designation options, with internal defaults of 45% / 40% basic, divisor 104, and night bill 200 / 250 / 350 BDT as applicable.
- ON default schedule: 07:00 to 07:15 next day; six intervals totaling 180 minutes; deduct 8 hours for each general day. General/general = 5.25 h, general/holiday and holiday/general = 13.25 h, holiday/holiday = 21.25 h.
- ON records count toward the duty start date/month/year. Current and next date types can each be chosen manually, in addition to the default Friday/Saturday holiday.
- Settings apply globally (including old records), except the gross salary is stored per year. Changing designation resets its basic %, divisor and night bill defaults. Update other parameters as required.
- Expected salary includes night bill from the following salary month by default; change the Night bill paid in salary setting if paid in the same month.
- New users start with blank name and designation. Existing explicitly saved names are retained.
- Export JSON opens Android's share/save sheet or downloads a file in a compatible web browser. The original copy/paste backup method remains available.

## V2.1 additions
- Monthly graph displays the actual OT-hour data label on each bar.
- Records shows a larger highlighted Total OT Hours card.
- Bonus/arrear/leave encashment note is saved for the selected month and shown with that month in All Data. Notes are included in backup/restore.
- Monthly entries retain explicitly saved zero amounts. V2.4 removes the previous separate internal edit/backup password; ordinary app actions use the unlocked session.

## V2.2 first-launch restore consent
- The APK contains no employee-specific records or passwords. Name, designation, salary and records are blank on a fresh install; standard designation and calculation rules remain included.
- When earlier data is detected on the same-device in-place update, select Restore previous data to load it, or explicitly confirm Start with blank data. The original data stays untouched until consent. Both choices appear only after opening the app with its PIN (or first securely setting the PIN).
- Blank start saves the old JSON in a device-local archive before resetting. Settings > Backup & restore > Recover previous installation previews an archive for later restoration. Archive creation must succeed before reset.
- The build-specific release token is stamped before Android sync; after making a choice, later openings of the same build do not prompt again. Each new build asks again only if earlier data exists.
- The consent system cannot recover data removed by Android uninstall/clear storage; use a separately saved JSON file for manual restore in that situation.
- Package ID, signing key and original localStorage key remain identical to the old release.

## V2.2.1 signing hotfix
The V2.2 GitHub build reached assembleDebug but failed the post-build identity verification. This hotfix explicitly points the debug build to the existing repository PKCS12 keystore, with its existing alias, instead of depending on the runner's default debug signing directory. Gradle's signing report is printed before assembly. The verifier prints the APK certificate and compares its SHA-256 digest against the original key's certificate, and checks package name, versionCode and versionName. Verification failures remain blocking, with a descriptive error to avoid publishing an APK with an incompatible signing key.
The package identifier, original keystore, application data key, startup permission dialog and all previous calculation/password/backup features are unchanged. A different certificate on the already-installed APK would still prevent a normal Android update.

## Build Tools 37 verification format fix
The actual GitHub build log confirmed that the APK was signed successfully and its SHA-256 certificate digest matched the original repository keystore. New Build Tools 37.0.0 reported the digest as `V2 Signer: certificate SHA-256 digest:` rather than the older `Signer #1 certificate SHA-256 digest:`. The verifier now accepts both representations, still rejects conflicting digests, multiple signers and mismatches, and tests the reported modern format. The workflow's build-token stamp now accepts any existing valid RELEASE declaration rather than requiring one exact literal. No application data or business rules changed.

For an already-uploaded V2.2.1 project, replacing just `scripts/android_release.py` fixes the specific signing-parser failure. To also get the more robust release stamp and updated regression test, upload the full corrected source, including `.github/workflows/build-apk.yml`, then run a new workflow on the latest commit (not a rerun of the old commit).

## V2.4.0 Smart App Lock & Device Verification
- A single mandatory 6–8 digit App PIN, including leading zeroes, with an optional user-defined hint. No internal edit, delete, backup or restore password prompts remain.
- First launch on a new or upgraded installation requires a secure Android screen lock (system authentication) to set the PIN. An old password verifier is retained until a new PIN is successfully saved. Previous data is not overwritten.
- Every new launch and background/foreground return locks the session. Lock Now is available in Settings. After five failed PIN attempts, a persisted 30-second cooldown applies.
- Forgot PIN: tap Show Hint; if unable to recall the PIN, select Verify Device Security. Android 11+ uses the native BiometricPrompt with strong biometrics or device screen-lock credential. Older supported Android versions use the system PIN/pattern/password confirmation. Biometric availability depends on the device. Cancelled or failed checks cannot change the PIN.
- The user sets a new PIN and hint after successful verification. Recovery never changes OT, salary, profile or restore consent data. There is no SMS, server, account, recovery code, or internet requirement. If no secure phone lock is configured, set one in Android Settings first. Anyone who can authenticate with the phone's security can reset the App PIN.
- Settings > App PIN & Security > Change PIN / hint requires the current App PIN; Forgot PIN can use Android device authentication.
- A salted PBKDF2-SHA-256 verifier and hint are stored separately from backups. The hint can be displayed from the lock screen, so never put the actual PIN into it. Database and exported backup files are not encrypted by this in-app lock. It cannot protect against a compromised/rooted device or someone who knows the device credential.
- The GitHub workflow installs the native Java bridge and biometric permission after Capacitor sync. Do not omit the native folder or the installer script. A browser-only copy cannot perform Android recovery or initial PIN setup. Updating without uninstalling is recommended; uninstall/clear storage removes local data and the App PIN.
- Check this on a physical device: first PIN setup, old password migration, system biometric/device credential prompt, cancellation, background/resume, manual lock, five incorrect attempts, PIN reset, and backup/restore. For device recovery, confirm that no data changes and that a new PIN (not the old one) opens the app.

## V2.4.1 Navigation and compact UI fixes
- Android Back button and the system Back gesture: close an open record or restore dialog first (without committing changes); return from Records, Salary, All Data or Settings to Home; exit from Home, the basic locked screen or startup/setup when no valid Home is available. Back cancels a PIN setup/change grant or hides a displayed hint before exiting. The application locks before a native exit. The existing Capacitor App plugin receives the native back event, rather than attempting to navigate WebView/browser history.
- Normal 6–8 digit PIN entry now uses a compact in-app numeric keypad with clear/delete, show PIN, unlock, hint and device verification. The numeric field is read-only to avoid opening the system keyboard. Legacy alphanumeric passwords, initial/change PIN setup and optional hint editing still use the system keyboard as appropriate. Small/large-text screens may need vertical scrolling.
- All Data displays each month in a responsive card/row layout with Days, ON, OT hours, OT earnings, Night bill, Total earnings and Salary received all labelled. Bonus/arrear/leave amounts and notes occupy a separate full-width block. No horizontal table scrolling is required. Tap the month heading to open its record list. Existing data, calculations, security records and signing identity are unchanged.
- New navigation/UI test verifies the native listener and exit call using simulated Android callbacks; test on an actual Android device with both button and gesture navigation.

## V2.4.2 Auto PIN, keyboard feedback and header improvements
- The normal numeric lock-screen keypad verifies automatically after the configured 6–8 digit PIN is entered. There is no Unlock OT Tracker button. PIN setup/reset still needs explicit Save PIN confirmation; legacy nonnumeric passwords can still be verified during migration.
- Existing V2.4.0/2.4.1 PINs had no stored length. At first unlock, a 6- or 7-digit candidate is automatically checked after a one-second typing pause (eight digits check immediately). If it does not match, type the remaining digits or tap Clear to retry. Successful verification records only the length; the existing salt, hash, hint, and stored OT data are retained. Failed checks still count toward the previous cooldown. Subsequent unlocks check immediately on the last digit.
- The existing Android native device-security bridge provides standard keyboard-tap haptic feedback on accepted keypad presses using `performHapticFeedback(KEYBOARD_TAP)`. It respects Android touch-vibration preferences and does not receive any digits, require SMS, or introduce a new npm dependency. Actual strength/availability depends on hardware and system settings.
- All Data assigns a distinct deep-colored glass gradient to each calendar month while keeping its complete figures and full-width bonus note. A compact Current Gross Salary line uses the gross salary effective in the device's current calendar year, even when historical data is selected. The year is explicitly labelled; this line is never shown before unlock or previous-data consent.
- The original signing key, package identity, local data keys, calculation logic and backup compatibility are preserved.

## Validation
Run `node tests/logic.test.cjs`, `node tests/password.test.cjs`, `node tests/startup.test.cjs`, `node tests/app-lock.test.cjs`, and `node tests/navigation-ui.test.cjs` from the project root, and run `python3 tests/device_security_test.py` and `python3 tests/android_release_test.py` for the signing-configuration and identity-metadata regression. The regression test covers designation defaults, two-decimal rates, ON scenarios, data persistence, parameter updates and old-format backup/restore. Tests use a JavaScript DOM/storage harness with simulated Android authentication results and a native project installer test; they do not invoke Android system authentication on a physical device.
The build workflow additionally checks the actual APK package name, expected versionCode and signing certificate before uploading. The actual Android APK build, in-place installation, mobile layout, Android device-authentication dialog and native file-share integration need verification through GitHub Actions and on a device.
