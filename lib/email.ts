import 'server-only';

type EmailResult = { sent: boolean; error?: string };

export async function sendPasswordResetEmail({
  to, name, employeeId, temporaryPassword,
}: { to: string; name: string; employeeId: string; temporaryPassword: string }): Promise<EmailResult> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM;
  if (!apiKey) return { sent: false, error: 'Email is not configured: RESEND_API_KEY is missing from .env.local.' };
  if (!from) return { sent: false, error: 'Email is not configured: RESEND_FROM must be an address on a verified Resend domain.' };

  try {
    const isReset = Boolean(temporaryPassword);
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to: [to],
        subject: isReset ? 'Your Aljazeer portal password was reset' : 'Your Aljazeer portal account is ready',
        text: isReset
          ? `Hello ${name},\n\nAn administrator reset your Aljazeer portal password.\n\nEmployee ID: ${employeeId}\nTemporary password: ${temporaryPassword}\nSign in: ${process.env.APP_URL || 'http://localhost:3000'}/login\n\nYou must choose a new password after signing in. If you did not request this reset, contact an administrator.`
          : `Hello ${name},\n\nYour Aljazeer portal account has been created.\n\nEmployee ID: ${employeeId}\nSign in: ${process.env.APP_URL || 'http://localhost:3000'}/login\n\nUse the password shared with you by your administrator.`,
      }),
    });
    if (response.ok) return { sent: true };
    let detail = `Email provider returned HTTP ${response.status}.`;
    try {
      const body = await response.json() as { message?: string; error?: string };
      detail = body.message || body.error || detail;
    } catch {}
    return { sent: false, error: detail };
  } catch (error) {
    return { sent: false, error: error instanceof Error ? error.message : 'Could not connect to the email provider.' };
  }
}
