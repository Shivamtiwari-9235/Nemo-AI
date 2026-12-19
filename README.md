# Nemo Finance (Nemo AI)

**An interactive personal-finance companion that helps people understand their money and ask Nemo questions grounded in their saved financial data.**

Nemo Finance is a hackathon-ready mobile prototype with guided setup, budgets and goals, statement review, money-flow summaries, and an AI chat companion.

## Features

- **Authentication:** Sign up and sign in with Supabase Auth.
- **My Financial Journey:** Guided, progress-based onboarding for profile, income and pay frequency, monthly spending and budget, and savings goals. Use manual inputs or record speech and review the Groq Whisper transcript before applying it.
- **Interactive Nemo mascot:** Animated idle, listening, thinking, speaking, and happy states.
- **Personalized home:** Local-time greeting, dashboard summaries, a Money Flow strip, and category spending bars from saved financial data.
- **Me screen:** Profile, onboarding progress, financial information, notification preferences, chat history, privacy information, and account actions.
- **Budgets and goals:** Create and manage monthly budgets, spending transactions, and savings goals.
- **Bank statements:** Upload a PDF, review and edit extracted draft transactions, then confirm or discard. Confirmed statement duplicates are rejected.
- **Nemo AI Chat:** Ask about saved finances; Nemo displays data-gap hints and is instructed to distinguish actuals, estimates, and missing information.

## Tech Stack

- **Mobile:** React Native `0.88.2`, Expo SDK `58.1.4`, React `19.3.0`, and `expo-audio` `~58.0.12`.
- **Backend:** Node.js, Express `5.3.0`, Multer for uploads, and `pdf-parse` for PDF handling.
- **Data and authentication:** Supabase Auth and PostgreSQL via `@supabase/supabase-js`.
- **AI chat and statement extraction:** `@google/genai`; primary model `gemini-3.5-flash-lite`, with `gemini-3.1-flash-lite` as the fallback. Temporary Gemini `503` errors are retried; quota `429` responses can fail over to the fallback model.
- **Audio transcription:** Groq's transcription API with `whisper-large-v3-turbo`. Audio is transcribed on the backend; it is not sent to Gemini for transcription.

## Project Structure

```text
.
├── .gitignore
├── README.md
├── client/
│   ├── app.json
│   ├── assets/
│   └── src/
│       ├── api/
│       ├── app/
│       ├── components/
│       ├── hooks/
│       ├── screens/
│       └── utils/
└── server/
    ├── src/
    │   ├── config/
    │   ├── controllers/
    │   ├── middleware/
    │   ├── routes/
    │   ├── services/
    │   └── validators/
    └── tests/
```

There is no root `package.json`; install, test, and run each app from its own directory.



## Local Setup

1. Install Node.js and npm, then configure the environment files above.
2. Install and start the backend:

   ```sh
   cd server
   npm install
   npm run dev
   ```

   The API listens on port `5000` by default. Check `http://localhost:5000/api/health`.

3. In a separate terminal, install and start Expo:

   ```sh
   cd client
   npm install
   npm start
   ```

   Open the app in Expo Go or a configured development build. Ensure the phone and backend host can reach each other over the network.

4. Run the backend test suite:

   ```sh
   cd server
   npm test
   ```



### Backend (for example, Render)

1. Create a Node web service with `server/` as its root directory.
2. Use `npm install` as the build command and `npm start` as the start command.
3. Configure the server environment variables above in the hosting dashboard, including the service-role, Gemini, and Groq keys required by the features you enable. Keep all keys server-side.
4. Set `NODE_ENV=production` and `CORS_ORIGIN` to the client origin when using a web client. Use the host-provided `PORT`.
5. Check the deployed service at `/api/health`.

### Expo client

Set `EXPO_PUBLIC_API_URL` to the deployed HTTPS base URL ending in `/api` before creating a production bundle or APK. Rebuild the client after changing it. Never use `localhost` for a phone connecting to a remote backend.

> **Hackathon prototype:** Financial figures are based on information users enter and statement drafts they choose to review and confirm; they are not independently verified financial advice.
