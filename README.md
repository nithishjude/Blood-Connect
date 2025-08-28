# Blood Bank Notification Service

This project now includes a minimal Node.js backend to send emergency alerts to donors via SMS (Twilio) and Email (SendGrid).

## Setup

1. Create a `.env` by copying `.env.example` and fill values.
2. Install dependencies:

```bash
npm install express cors dotenv twilio @sendgrid/mail
```

(Optional for development auto-reload)
```bash
npm install -D nodemon
```

3. Run the server:
```bash
npm run start
# or during development
npm run dev
```

The server runs at `http://localhost:3000`.

## Frontend
Open `index.html` in a browser. When a donor submits an Emergency Request, the app will call `POST /api/alerts/notify` with the compatible donors determined locally.

## Environment Variables
- Use `.env` or `.env.local` in the project root. If `.env` is ignored by your environment, create `.env.local`.
- Twilio (for SMS):
  - `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and either `TWILIO_MESSAGING_SERVICE_SID` or `TWILIO_FROM_NUMBER` (alias: `TWILIO_PHONE_NUMBER`)
- SendGrid (optional for Email):
  - `SENDGRID_API_KEY`, `SENDGRID_FROM_EMAIL`
- SMTP (optional for Email via Nodemailer):
  - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, optional `SMTP_FROM`
- CORS:
  - `CLIENT_URL` (defaults to `*`)

If SMS or Email configuration is missing, the server will skip that channel. The UI will fall back to simulation if the server is not reachable. 