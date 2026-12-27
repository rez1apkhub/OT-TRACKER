# OT TRACKER 2.3.0

Android / Capacitor source update for the original OT Tracker project. Runs offline.

## Deploy
1. In the installed old app, Settings > Backup > Show / Copy. Store the complete JSON outside the app before upgrading.
2. Extract this ZIP and upload its contents (including the hidden `.github` directory and `debug.keystore`) to the ROOT of the **same existing GitHub repository**. Do not make a nested project folder.
3. Run the Build APK workflow; it will test the calculation logic, password protection and backup migration, install dependencies, assemble the APK, then verify its version, package identity and signing certificate.
4. Download the OT-Tracker-APK artifact. Install as an update, not an uninstall/reinstall. The package ID and debug signing key are unchanged, and the workflow now uses Android versionCode 2,300,000 + GitHub run number, which is higher than the previous run-number-only scheme (assuming an older versionCode below this base). Continue using the same repository/workflow and a higher run number. The Android package installer still requires an equal signing certificate and a higher versionCode than the installed APK.
5. On first launch after installing an updated build, the app checks for existing data on that device. It asks for permission before loading the previous records. Select Restore previous data to continue, or Start with blank data to archive the old data locally and open a new empty profile. A phone without previous data starts blank with the calculation rules intact. If previous records are absent despite having used the old app, paste the previous JSON or import the saved file, preview, and confirm restore. A restore replaces records and keeps a local pre-restore safety copy.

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
- In Settings, optionally set a 6–128-character password, confirm it, or change it after verifying the old password. Once enabled, edits/replacements/deletions of existing records/notes/salary entries, settings changes, backup copy/export, restore and erase require authentication. New entries and viewing remain available. For legacy monthly entries, nonzero amounts count as previously entered; V2.1 also tracks explicitly saved zero amounts.
- The password verifier is salted PBKDF2-SHA-256 (600,000 iterations), stored separately from data and never exported; importing old or new backups does not change it. This is an in-app edit/access gate, not encrypted data or encrypted backup storage. Keep the password safe: there is no automatic recovery. Clearing/uninstalling the app removes local data and the password; do not do that without a verified backup.

## V2.2 first-launch restore consent
- The APK contains no employee-specific records or passwords. Name, designation, salary and records are blank on a fresh install; standard designation and calculation rules remain included.
- When earlier data is detected on the same-device in-place update, select Restore previous data to load it, or explicitly confirm Start with blank data. The original data stays untouched until consent. If a password is configured, either choice requires it.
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

## V2.3.0 App lock
- Settings > App lock > Enable app lock. Use your existing OT Tracker password, or create a new one when prompted. Existing edit-only password users opt in manually so an update cannot unexpectedly lock them out.
- Once enabled, the app starts locked on every new launch, locks when Android sends background/pause/resume events, also locks on WebView visibility changes, and supports manual Lock now.
- The lock screen does not render private records or navigation. Unlock uses the existing salted PBKDF2 verifier. After five incorrect passwords there is a 30-second cooldown, including after a restart.
- Disabling app lock requires the current password and does not disable protection for sensitive edits, backup, restore, or erase actions. Lock preferences and retry metadata remain on this device, separate from backups and restored data.
- No automatic forgotten-password recovery. The lock is an in-app privacy gate, not encryption of the local database or exported backup; it is not a replacement for Android's device lock. Android recent-app screenshot protection is not guaranteed.
- The Android build includes the Capacitor App lifecycle plugin. Test the lock on a physical device after installing the APK: open, background/resume, manual lock, incorrect password, correct password, and disable.
 
## Validation
Run `node tests/logic.test.cjs`, `node tests/password.test.cjs` `node tests/startup.test.cjs` and `node tests/app-lock.test.cjs` from the project root, and run `python3 tests/android_release_test.py` for the signing-configuration and identity-metadata regression. The regression test covers designation defaults, two-decimal rates, ON scenarios, data persistence, parameter updates and old-format backup/restore. It uses a JavaScript DOM/storage test harness, not a physical Android device.
The build workflow additionally checks the actual APK package name, expected versionCode and signing certificate before uploading. The actual Android APK build, in-place installation, mobile layout, and native file-share integration need verification through GitHub Actions and on a device.
