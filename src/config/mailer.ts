import nodemailer, { type Transporter } from 'nodemailer';
import config from './index';

let transporter: Transporter | null = null;

const getTransporter = (): Transporter | null => {
  if (!config.smtpHost || !config.smtpUser || !config.smtpPass) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtpHost,
      port: config.smtpPort,
      secure: config.smtpPort === 465,
      auth: { user: config.smtpUser, pass: config.smtpPass },
    });
  }
  return transporter;
};

export async function sendMail(options: { to: string; subject: string; html: string; text?: string }) {
  const mailer = getTransporter();
  if (!mailer) {
    console.log(`[mailer:dev] SMTP not configured. Mail to ${options.to}: ${options.subject}`);
    if (options.text) console.log(`[mailer:dev] ${options.text}`);
    return { delivered: false };
  }
  await mailer.sendMail({
    from: config.mailFrom,
    to: options.to,
    subject: options.subject,
    html: options.html,
    text: options.text,
  });
  return { delivered: true };
}

export async function sendPasswordResetEmail(to: string, resetLink: string) {
  if (!getTransporter()) {
    console.log(`[mailer:dev] Password reset link for ${to}: ${resetLink}`);
  }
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
