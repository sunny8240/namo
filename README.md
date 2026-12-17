# Nemo AI

Nemo AI is a personal-finance companion built with React Native/Expo, an Express API, MongoDB, Supabase authentication and Gemini AI. It provides financial onboarding, voice-assisted data entry, ledger management, PDF statement review, budgets, goals and AI-assisted guidance.

**Author:** Sunny Sharma

**GitHub:** https://github.com/sunny8240

**Portfolio:** https://www.sunnysharma.dev

## Features

- Supabase email/password authentication
- Expo Router mobile application
- Voice onboarding and Gemini-assisted transcription/extraction
- Editable financial profile and onboarding fields
- Manual and PDF bank statement import
- Budgets, goals, purchase estimates and financial calculations
- MongoDB workspace persistence
- Offline demo data

## Technology

- Expo SDK 58, React Native 0.88, React 19
- Expo Router, Reanimated, Expo Audio and Expo FileSystem
- TypeScript
- Express and Multer
- MongoDB/Mongoose
- Supabase
- Gemini API
- npm workspaces

## Architecture

```mermaid
flowchart LR
  M[Mobile app] -->|HTTPS JSON / multipart| API[Express API]
  M -->|Supabase auth| S[Supabase]
  API -->|JWT validation| S
  API -->|Workspace persistence| DB[(MongoDB Atlas)]
  API -->|Server-side requests| G[Gemini API]
```

## Folder structure

```text
apps/mobile   Expo React Native application
apps/api      Express API and integrations
packages/shared  Shared schemas and financial logic
tests         API, calculation and import tests
kit           Synthetic statement fixtures
docs          Project documentation
```

## Local setup

Use Node.js 24 LTS and npm.

```powershell
npm ci
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/mobile/.env.example apps/mobile/.env.local
```

Fill the local environment files. Never commit real `.env` or `.env.local` files or put Gemini/MongoDB secrets in mobile environment variables.

### MongoDB

Create an Atlas cluster/database and database user. Set `MONGODB_URI` in `apps/api/.env` to a URI scoped to Nemo's database.

### Supabase

Create a Supabase project and enable email/password authentication. Set `SUPABASE_URL` and a publishable key in the API environment. Set the mobile public URL and publishable key in `apps/mobile/.env.local`.

### Gemini

Set `GEMINI_API_KEY` and an available audio-capable `GEMINI_MODEL` in `apps/api/.env`. Keep the key server-side.

## Run

Backend:

```powershell
npm run api
```

API health:

```text
http://localhost:4000/health
```

Mobile:

```powershell
npm run mobile
# or
cd apps/mobile
npx expo start -c
```

For native SDK modules, use a development build:

```powershell
cd apps/mobile
npx expo run:android
```

## Validation

From the repository root:

```powershell
npm run check
npm run lint
npm test
```

From `apps/mobile`:

```powershell
npx expo install --check
npx expo-doctor
```

## Android APK

Generate native Android files and build a development/device APK only after configuring signing and local Android prerequisites:

```powershell
cd apps/mobile
npx expo prebuild --platform android
npx expo run:android
```

For EAS production builds, configure signing and an EAS project using your Expo account.

## Render deployment

`render.yaml` defines the API service. In Render, set:

- `MONGODB_URI`
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `GEMINI_API_KEY`
- `GEMINI_MODEL`

The repository root should be used. The service build is `npm ci --include=dev`, start is `npm start -w api`, and health check is `/health`.

## API

The mobile/API base is `EXPO_PUBLIC_API_URL` and normally ends in `/api/v1`.

- `GET /health` — service health
- `GET /client-config` — public Supabase client configuration
- `GET /api/v1/workspace`
- `PUT /api/v1/workspace`
- `POST /api/v1/statement`
- `POST /api/v1/voice`
- `POST /api/v1/chat`

## Security and privacy

- Never commit `.env`, `.env.local`, private keys or credentials.
- Gemini and database secrets belong only on the server.
- PDF and audio uploads may contain sensitive financial data.
- Review statements and extracted values before applying them.
- Restrict MongoDB Atlas network access and database credentials.
- Use HTTPS and trusted service origins for live mobile builds.
- Keep real bank statements and private documents outside source control.

## Known limitations

- Statement extraction supports unlocked text PDFs and recognizable layouts; scans and unfamiliar layouts may fail.
- Voice processing depends on the configured Gemini model, quota and audio support.
- Local demo storage is not intended for sensitive real financial data.
- Expo Go may not support every native SDK feature; use a development build.
