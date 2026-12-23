import nodemailer from "nodemailer";
import twilio from "twilio";

let mailer = null;
let smsClient = null;

const env = (name) => (process.env[name] || "").trim();

// Email (SMTP, e.g. Brevo or Gmail) - created on first use, then reused
function getMailer() {
  if (mailer) return mailer;

  const host = env("SMTP_HOST");
  const user = env("SMTP_USER");
  const pass = process.env.SMTP_PASS;
  const port = Number(env("SMTP_PORT") || 587);

  if (!host || !user || !pass || !env("MAIL_FROM")) {
    throw new Error("SMTP email credentials are not configured");
  }

  mailer = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    connectionTimeout: 10_000,
    socketTimeout: 15_000,
  });

  return mailer;
}

// SMS provider 1: Twilio - created on first use, then reused.
// A missing or wrong value only fails the SMS request, never the server start.
function getSmsClient() {
  if (smsClient) return smsClient;

  const accountSid = env("TWILIO_ACCOUNT_SID");
  const authToken = env("TWILIO_AUTH_TOKEN");

  if (!accountSid || !authToken || !env("TWILIO_FROM")) {
    throw new Error("Twilio SMS credentials are not configured");
  }

  if (!accountSid.startsWith("AC")) {
    throw new Error(
      "TWILIO_ACCOUNT_SID must be your Twilio Account SID starting with AC"
    );
  }

  smsClient = twilio(accountSid, authToken);
  return smsClient;
}

// SMS provider 2: Fast2SMS (India), "Quick SMS" route.
// Docs: https://docs.fast2sms.com  (GET /dev/bulkV2?route=q&message=...&numbers=...)
async function sendFast2Sms(destination, message) {
  const apiKey = env("FAST2SMS_API_KEY");

  if (!apiKey) {
    throw new Error("FAST2SMS_API_KEY is not configured");
  }

  // Fast2SMS expects a 10-digit Indian number without +91
  const number = destination.replace(/^\+91/, "");

  const url = new URL("https://www.fast2sms.com/dev/bulkV2");
  url.searchParams.set("route", "q");
  url.searchParams.set("message", message);
  url.searchParams.set("numbers", number);

  const response = await fetch(url, {
    method: "GET",
    headers: { authorization: apiKey },
    signal: AbortSignal.timeout(15_000),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok || data.return !== true) {
    // Provider message only; never include the OTP text
    throw new Error(
      `Fast2SMS rejected the SMS: ${String(data.message || response.status)}`
    );
  }

  console.log("[SMS] Fast2SMS accepted. request_id:", data.request_id);
}

export async function sendOtp(channel, destination, code) {
  // DEV MODE: print the code in the terminal instead of sending it.
  // Never active when NODE_ENV=production.
  // DEV_OTP_LOG=true   -> print email AND phone codes
  // DEV_OTP_LOG=phone  -> print only phone codes (email is really sent)
  const devSetting = env("DEV_OTP_LOG").toLowerCase();
  const devLog =
    process.env.NODE_ENV !== "production" &&
    (devSetting === "true" ||
      devSetting.split(",").map((s) => s.trim()).includes(channel));

  if (devLog && (channel === "email" || channel === "phone")) {
    console.log(`\n[DEV OTP] ${channel} -> ${destination}: ${code}\n`);
    return;
  }

  const message =
    `Your NearShop verification code is ${code}. ` +
    "It expires in 5 minutes. Do not share this code.";

  if (channel === "email") {
    const info = await getMailer().sendMail({
      from: env("MAIL_FROM"),
      to: destination,
      subject: "Verify your NearShop account",
      text: message,
    });

    // Does not print the code
    console.log(
      "[EMAIL] accepted:", info.accepted,
      "rejected:", info.rejected,
      "response:", info.response
    );
    return;
  }

  if (channel === "phone") {
    // SMS_PROVIDER=fast2sms  -> Fast2SMS (India)
    // SMS_PROVIDER=twilio    -> Twilio (default)
    if (env("SMS_PROVIDER").toLowerCase() === "fast2sms") {
      await sendFast2Sms(destination, message);
      return;
    }

    const sms = await getSmsClient().messages.create({
      body: message,
      from: env("TWILIO_FROM"),
      to: destination,
    });

    // Does not print the code
    console.log("[SMS] status:", sms.status, "sid:", sms.sid);
    return;
  }

  throw new Error("Unsupported verification channel");
}
