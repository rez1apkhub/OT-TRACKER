# OT TRACKER 2.0

Android / Capacitor source update for the original OT Tracker project. Runs offline.

## Deploy
1. In the installed old app, Settings > Backup > Show / Copy. Store the complete JSON outside the app before upgrading.
2. Extract this ZIP and upload its contents (including the hidden `.github` directory and `debug.keystore`) to the ROOT of the **same existing GitHub repository**. Do not make a nested project folder.
3. Run the Build APK workflow; it will test the calculation logic, install dependencies, create the Android project and assemble the APK.
4. Download the OT-Tracker-APK artifact. Install as an update, not an uninstall/reinstall. The package ID and debug signing key are unchanged, and the workflow still uses the GitHub run number as Android versionCode. It must be higher than the installed versionCode.
5. On first use, choose your designation in Settings. If previous records are absent, paste the previous JSON or import the saved file, preview, and confirm restore. A restore replaces records and keeps a local pre-restore safety copy.

## Rules
- OT rate = rounded-to-two-decimals (gross × basic percentage / divisor). Earnings use that rounded rate.
- Sixteen designation options, with internal defaults of 45% / 40% basic, divisor 104, and night bill 200 / 250 / 350 BDT as applicable.
- ON default schedule: 07:00 to 07:15 next day; six intervals totaling 180 minutes; deduct 8 hours for each general day. General/general = 5.25 h, general/holiday and holiday/general = 13.25 h, holiday/holiday = 21.25 h.
- ON records count toward the duty start date/month/year. Current and next date types can each be chosen manually, in addition to the default Friday/Saturday holiday.
- Settings apply globally (including old records), except the gross salary is stored per year. Changing designation resets its basic %, divisor and night bill defaults. Update other parameters as required.
- Expected salary includes night bill from the following salary month by default; change the Night bill paid in salary setting if paid in the same month.
- New users start with blank name and designation. Existing explicitly saved names are retained.
- Export JSON opens Android's share/save sheet or downloads a file in a compatible web browser. The original copy/paste backup method remains available.

## Validation
Run `node tests/logic.test.cjs` from the project root. The regression test covers designation defaults, two-decimal rates, ON scenarios, data persistence, parameter updates and old-format backup/restore. It uses a JavaScript DOM/storage test harness, not a physical Android device.
The actual Android APK build, mobile layout, and native file-share integration need verification through GitHub Actions and on a device.
