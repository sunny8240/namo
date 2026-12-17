# Verification record • 17 December 2026

## Passed

- npm ci from a clean extraction, TypeScript checks for both workspaces and ESLint.
- 18 of 18 Expo Doctor checks. Expo Android export and native Gradle ARM64 release assembly using JDK 17, SDK 36 and NDK 27.1.12297006.
- 10 automated tests, including PDF.js and local import of all eight rows, alternate CR/DR layout, duplicate rejection, estimate reconciliation, edits, alternative purchases, refunds, transfers, month boundaries and HTTP owner isolation.
- Separate loopback MongoDB 7 integration check covering creation, reload, ownership, stale writes and concurrent updates with a test identity adapter. Run with TEST_MONGODB_URI set to an isolated mongodb://127.0.0.1 database and node --import tsx tests/mongo.ts.
- Separate React renderer smoke test with stubbed native APIs for the offline workspace, simulator, purchase confirmation, chat, Plan, Profile and manual setup. This is a component check, not a device test.

## Differences and limitations

The source uses a revisioned workspace API instead of one database collection and CRUD route per entity. It preserves a consistent snapshot on save. The local demo is explicitly user-selected and isolated from connected accounts. Gemini enriches supported finance intents and voice setup. The deterministic fallback cannot replace general natural-language conversation. Supported PDF formats are limited. The original mascot files were not supplied locally, so a custom animated SVG is used.

This build environment used an installed JDK 17 instead of the optional Foojay toolchain resolver in the local React Native Gradle plugin. No dependency source or local proxy configuration is shipped. Metro reported a package export fallback for a hashing dependency and successfully resolved it. The APK is an ARM64 preview signed for local testing only. Keep a separately managed signing identity for future releases.

## Still requires live verification

No physical phone was attached. Check first launch, a fresh install without Metro, PDF picker and preview, microphone permission denial, audio quality, Android keyboard, animations, app restart and notification delivery and deep links. Verify sign up, email recovery, account separation and AI answers with your deployed HTTPS backend and live credentials. Inspect provider privacy and billing settings before any use with personal data. No live Supabase, Gemini or Atlas account has been provisioned, no API has been deployed publicly and no submission has been made.
