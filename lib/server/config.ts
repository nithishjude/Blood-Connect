import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

// Windows editors sometimes save .env as UTF-16, which the usual loaders cannot read.
function loadEnvFile(file: string) {
  if (!fs.existsSync(file)) return;
  const raw = fs.readFileSync(file);
  const utf16 = raw[0] === 0xff && raw[1] === 0xfe;
  const text = raw.toString(utf16 ? 'utf16le' : 'utf8').replace(/^﻿/, '');
  for (const [key, value] of Object.entries(dotenv.parse(text))) {
    if (!process.env[key]) process.env[key] = value;
  }
}

export function loadConfig() {
  for (const name of ['.env.local', '.env']) loadEnvFile(path.join(/*turbopackIgnore: true*/ process.cwd(), name));
  const env = process.env;
  return {
    dbPath: env.DB_PATH || path.join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'bloodbank.db'),
    seedDemo: env.SEED_DEMO ? env.SEED_DEMO === 'true' : env.NODE_ENV !== 'production',
    adminPassword: env.ADMIN_PASSWORD || '',
    // Overrides the per-urgency wait before widening a search; useful for demos.
    widenAfterSeconds: env.WIDEN_AFTER_SECONDS ? Number(env.WIDEN_AFTER_SECONDS) || undefined : undefined,
    // Real messages are sent only when NOTIFY_MODE=live.
    live: env.NOTIFY_MODE === 'live',
    twilio: {
      sid: env.TWILIO_ACCOUNT_SID,
      token: env.TWILIO_AUTH_TOKEN,
      from: env.TWILIO_FROM_NUMBER || env.TWILIO_PHONE_NUMBER,
      messagingServiceSid: env.TWILIO_MESSAGING_SERVICE_SID,
    },
    sendgrid: { key: env.SENDGRID_API_KEY, from: env.SENDGRID_FROM_EMAIL },
    smtp: {
      host: env.SMTP_HOST,
      port: Number(env.SMTP_PORT) || 587,
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
      from: env.SMTP_FROM || env.SMTP_USER,
    },
  };
}
export type Config = ReturnType<typeof loadConfig>;
