# UnderstandMoney Money Manager (Android)

Android companion app for the UnderstandMoney personal finance workspace.

## What it does
- Requests SMS access only after you tap **Enable transaction SMS**.
- Processes incoming transaction alerts on-device and ignores OTP / verification messages.
- Extracts amount, merchant, category, debit/credit direction, timestamp and a bank code when confidently identified (South Indian Bank or Federal Bank).
- Keeps the full SMS text out of the database and never uploads message bodies, OTPs or contacts.
- Stores parsed transactions locally in Room, with duplicate detection.
- Lets you sign in with the same UnderstandMoney email and password used on the website.
- Syncs extracted transaction fields to your private UnderstandMoney account in Supabase. New eligible alerts sync automatically when connected; **Sync now** can retry local records.
- The website's Money Management module and Home overview show synced SMS transactions alongside manually entered records.

## Setup on your Android phone
1. Install the debug APK from the latest successful **Android Money Manager Build** workflow artifact.
2. Open UnderstandMoney Money.
3. Sign in using the same account as https://johnpaulscaria.github.io/UnderstandMoney/.
4. Tap **Enable transaction SMS** and allow the permission.
5. Keep the app connected to your account. New eligible transaction alerts are parsed locally and synced automatically.
6. Open the UnderstandMoney website and sign in to see the synced transactions.

## Build locally
Open this folder in Android Studio, sync Gradle and run on an Android phone. The project uses Android SDK 35 and Java 17.

## Distribution and limitations
The workflow creates a **debug APK for personal testing / sideloading**, not a production-signed Play Store release. Google Play restricts SMS permissions and requires the app to qualify under its permitted use cases and pass review. Bank alert formats vary; parsing can misclassify or miss alerts, so reconcile records against your bank statement. SMS alerts are not bank statements. This app does not connect to bank accounts or brokers and does not initiate payments.
