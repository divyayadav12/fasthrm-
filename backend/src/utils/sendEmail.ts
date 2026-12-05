import nodemailer from 'nodemailer';

export const sendEmail = async (options: {
  to: string | string[];
  subject: string;
  text: string;
  html?: string;
  attachments?: Array<{
    filename: string;
    content: Buffer | string;
    contentType?: string;
  }>;
}): Promise<boolean> => {
  const recipientsList = Array.isArray(options.to)
    ? options.to
    : options.to.split(',').map((e) => e.trim()).filter(Boolean);

  const user = process.env.SMTP_USER || process.env.EMAIL_USER || 'divyayadav141203@gmail.com';
  const pass = process.env.SMTP_PASS || process.env.EMAIL_PASS || 'yzjxbbseybwhjiuo';
  const from = process.env.SMTP_FROM || process.env.EMAIL_FROM || `"FAST HRM - Work Reports" <${user}>`;
  const cleanPass = pass.replace(/\s+/g, '');

  const sendViaSmtp = async (
    port: number,
    secure: boolean,
    recipient: string
  ): Promise<boolean> => {
    const label = secure ? `Port ${port} SSL` : `SMTP ${port}`;
    try {
      const transporter = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port,
        secure,
        auth: { user: user.trim(), pass: cleanPass },
        tls: { rejectUnauthorized: false },
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 12000,
      });

      const info = await transporter.sendMail({
        from,
        to: recipient,
        subject: options.subject,
        text: options.text,
        html: options.html || options.text,
        attachments: options.attachments,
      });
      console.log(`[Email Service - ${label}] Successfully sent to ${recipient}: ${info.messageId || 'OK'}`);
      return true;
    } catch (err: any) {
      console.warn(`[Email Service - ${label} failed for ${recipient}]:`, err?.message);
      return false;
    }
  };

  const sendViaWebApp = async (recipient: string): Promise<boolean> => {
    const scriptUrl =
      process.env.GMAIL_SCRIPT_URL ||
      'https://script.google.com/macros/s/AKfycbySSRoh5lgjv5ieQFFJ-_3IH4RJ0NNAcmUyotN2iB5xfnGqjxd_EEVH5eLcgITmWJvdNg/exec';

    if (!scriptUrl) return false;

    try {
      // Google Apps Script doPost reads form parameters (e.parameter.to, etc.)
      const formParams = new URLSearchParams({
        to: recipient,
        subject: options.subject,
        html: options.html || options.text,
        text: options.text,
      });

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);

      const response = await fetch(scriptUrl, {
        method: 'POST',
        body: formParams,
        redirect: 'follow',
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const resText = await response.text();
      console.log(`[Email Service - WebApp POST] Status: ${response.status}, Response: ${resText.substring(0, 150)}`);

      let parsed: any = null;
      try {
        parsed = JSON.parse(resText);
      } catch {
        // Response may be plain text or HTML
      }

      const isJsonError =
        parsed !== null &&
        (parsed.status === 'error' || parsed.success === false || Boolean(parsed.error));
      const isJsonSuccess =
        parsed !== null &&
        (parsed.status === 'success' ||
          parsed.status === 'ok' ||
          parsed.result === 'success' ||
          parsed.success === true);
      const isTextSuccess =
        parsed === null &&
        response.ok &&
        !/error|exception|failed|unauthorized/i.test(resText);

      if (response.ok && !isJsonError && (isJsonSuccess || isTextSuccess)) {
        console.log(`[Email Service - WebApp] Successfully dispatched to ${recipient}`);
        return true;
      }

      console.warn(`[Email Service - WebApp rejected dispatch for ${recipient}]:`, resText.substring(0, 200));
      return false;
    } catch (scriptError: any) {
      console.warn(`[Email Service - WebApp failed for ${recipient}]:`, scriptError?.message);
      return false;
    }
  };

  const hasAttachments = Boolean(options.attachments && options.attachments.length > 0);

  const sendToRecipient = async (recipient: string): Promise<boolean> => {
    // WebApp form POST does not support binary attachments; use SMTP first when attachments are present
    if (!hasAttachments && (await sendViaWebApp(recipient))) {
      return true;
    }
    if (await sendViaSmtp(465, true, recipient)) {
      return true;
    }
    if (await sendViaSmtp(587, false, recipient)) {
      return true;
    }
    if (hasAttachments && (await sendViaWebApp(recipient))) {
      return true;
    }
    return false;
  };

  const results = await Promise.all(recipientsList.map((r) => sendToRecipient(r)));
  return results.some((r) => r === true);
};
