import type { Config } from './config.ts';

type Person = { phone: string | null; email: string | null };
export type Delivery = { mode: 'simulated' | 'live'; sms: number; email: number; failed: number };

export async function notify(config: Config, people: Person[], subject: string, message: string): Promise<Delivery> {
  const result: Delivery = { mode: config.live ? 'live' : 'simulated', sms: 0, email: 0, failed: 0 };
  if (!config.live) {
    result.sms = people.filter((p) => p.phone).length;
    result.email = people.filter((p) => p.email).length;
    return result;
  }

  const jobs: Promise<void>[] = [];
  const track = (job: Promise<unknown>, channel: 'sms' | 'email') =>
    jobs.push(
      job.then(
        () => void result[channel]++,
        (error) => {
          result.failed++;
          console.error(`${channel} delivery failed:`, error.message);
        },
      ),
    );

  const { twilio, sendgrid, smtp } = config;
  if (twilio.sid && twilio.token && (twilio.from || twilio.messagingServiceSid)) {
    const client = (await import('twilio')).default(twilio.sid, twilio.token);
    const sender = twilio.messagingServiceSid ? { messagingServiceSid: twilio.messagingServiceSid } : { from: twilio.from };
    for (const p of people) if (p.phone) track(client.messages.create({ ...sender, to: p.phone, body: message }), 'sms');
  }

  if (sendgrid.key && sendgrid.from) {
    const mail = (await import('@sendgrid/mail')).default;
    mail.setApiKey(sendgrid.key);
    for (const p of people) if (p.email) track(mail.send({ to: p.email, from: sendgrid.from, subject, text: message }), 'email');
  } else if (smtp.host && smtp.from) {
    const transport = (await import('nodemailer')).default.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.port === 465,
      auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
    });
    for (const p of people) if (p.email) track(transport.sendMail({ to: p.email, from: smtp.from, subject, text: message }), 'email');
  }

  await Promise.all(jobs);
  return result;
}
