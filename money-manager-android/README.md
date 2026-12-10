# InvestIQ Money Manager (Android)

Free-forever, local-first Android expense tracker. No subscription, ads, analytics, cloud account, paid API or AI API. SMS processing and categorisation run on-device; transactions stay in Room local storage. SMS permission is optional and requested only after the user taps Enable. OTP/verification messages are ignored. Includes transaction parsing, duplicate protection, categories, income/expense totals and offline spending insights.

Open this folder in Android Studio (Hedgehog+), sync Gradle and run on an Android phone. SMS permissions are restricted by Google Play policy; this personal-use MVP is intended for local testing/sideloading. Bank SMS formats vary, so review categories. SMS alerts are not bank statements. Never collect another person's messages without informed consent.


## Build and download

GitHub Actions builds a debug APK on changes to this folder. The APK is attached as a workflow artifact. A version tag named `money-manager-vX.Y.Z` triggers a GitHub Release with the APK attached. Debug builds are for testing, not a production-signed distribution.
