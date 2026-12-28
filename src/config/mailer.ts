import { Resend } from 'resend';
import config from './index.js';

let resendClient: Resend | null = null;

const getResend = (): Resend | null => {
  if (!config.resendApiKey) return null;
  if (!resendClient) resendClient = new Resend(config.resendApiKey);
  return resendClient;
};

export async function sendMail(options: { to: string; subject: string; html: string; text?: string }) {
  const resend = getResend();
  if (!resend) {
    console.log(`[mailer:dev] Resend not configured. Mail to ${options.to}: ${options.subject}`);
    if (options.text) console.log(`[mailer:dev] ${options.text}`);
    return { delivered: false as const };
  }

  const { data, error } = await resend.emails.send({
    from: config.mailFrom,
    to: [options.to],
    subject: options.subject,
    html: options.html,
    ...(options.text ? { text: options.text } : {}),
  });

  if (error) {
    console.error(`[mailer] Resend send failed for ${options.to}: ${error.message}`);
    return { delivered: false as const, error: error.message };
  }

  return { delivered: true as const, id: data?.id };
}

export async function sendPasswordResetEmail(to: string, resetLink: string) {
  return sendMail({
    to,
    subject: 'Reset your GreenBasket password',
    text: `Reset your password using this link (valid for a short time): ${resetLink}`,
    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #17231B;">
        <h2 style="color: #166534;">Reset your GreenBasket password</h2>
        <p>We received a request to reset your password.</p>
        <p><a href="${resetLink}" style="display:inline-block;background:#166534;color:#ffffff;padding:10px 18px;border-radius:6px;text-decoration:none;">Reset Password</a></p>
        <p>If the button does not work, open this link:</p>
        <p style="word-break: break-all;">${resetLink}</p>
        <p>If you did not ask for this, you can ignore this email.</p>
      </div>
    `,
  });
}

export default sendMail;
