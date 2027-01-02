import { NextResponse } from "next/server";
import { lookupNpi } from "@/lib/npi";

/**
 * Receives leads from the home estimate wizard and the contact form.
 *
 * Contact-form leads are emailed to LEAD_TO_EMAIL (default haroonsher04@gmail.com) through Resend
 * when RESEND_API_KEY is set. Every lead is also forwarded to LEAD_WEBHOOK_URL (CRM / automation)
 * when that is set. With neither configured, the lead is logged so local development still works.
 */

const TO = process.env.LEAD_TO_EMAIL || "haroonsher04@gmail.com";
const FROM = process.env.LEAD_FROM_EMAIL || "AlphaNets Website <onboarding@resend.dev>";

const LABELS: Record<string, string> = {
  roleLabel: "I am a",
  npi: "NPI",
  npiName: "NPI registered name",
  npiSpecialty: "Specialty (NPPES)",
  npiLocation: "Location (NPPES)",
  npiStatus: "NPI check",
  name: "Full name",
  email: "Email",
  phone: "Phone",
  company: "Organization",
  interests: "Interested in",
  msg: "Message",
};

const esc = (v: unknown) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const show = (v: unknown) => (Array.isArray(v) ? v.join(", ") : String(v ?? "")).trim();

function contactEmail(lead: Record<string, unknown>) {
  const rows = Object.keys(LABELS)
    .filter((k) => show(lead[k]))
    .map(
      (k) =>
        `<tr><td style="padding:8px 12px;border:1px solid #dde3ee;font-weight:600;background:#f5f7fb;vertical-align:top">${LABELS[k]}</td>` +
        `<td style="padding:8px 12px;border:1px solid #dde3ee;white-space:pre-wrap">${esc(show(lead[k]))}</td></tr>`
    )
    .join("");
  const html =
    `<div style="font-family:Arial,sans-serif;font-size:14px;color:#0b1f4b">` +
    `<h2 style="margin:0 0 12px">New contact form submission</h2>` +
    `<table style="border-collapse:collapse;max-width:640px">${rows}</table>` +
    `<p style="color:#5b6b8c;margin-top:16px">Received ${esc(lead.receivedAt)} from alphanetssolutions.com/contact</p></div>`;
  const text = Object.keys(LABELS)
    .filter((k) => show(lead[k]))
    .map((k) => `${LABELS[k]}: ${show(lead[k])}`)
    .join("\n");
  const who = show(lead.name) || show(lead.email) || "Website visitor";
  return { subject: `New contact form lead: ${who}`, html, text };
}

async function sendEmail(lead: Record<string, unknown>) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return "skipped" as const;
  const { subject, html, text } = contactEmail(lead);
  const replyTo = show(lead.email);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: FROM,
      to: [TO],
      subject,
      html,
      text,
      ...(replyTo.includes("@") ? { reply_to: replyTo } : {}),
    }),
  });
  if (!res.ok) throw new Error(`Resend responded ${res.status}: ${await res.text()}`);
  return "sent" as const;
}

async function forwardWebhook(lead: Record<string, unknown>) {
  const hook = process.env.LEAD_WEBHOOK_URL;
  if (!hook) return "skipped" as const;
  const res = await fetch(hook, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(lead),
  });
  if (!res.ok) throw new Error(`Webhook responded ${res.status}`);
  return "sent" as const;
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }
  const lead: Record<string, unknown> = { ...(body as Record<string, unknown>), receivedAt: new Date().toISOString() };

  // Providers and facilities must send a valid, active NPI of the right type; re-check it with NPPES on the server.
  const needType = lead.role === "provider" ? "individual" : lead.role === "facility" ? "organization" : null;
  if (lead.source === "contact-form" && needType) {
    const npi = String(lead.npi ?? "").replace(/\D/g, "");
    try {
      const rec = await lookupNpi(npi);
      if (!rec || rec.type !== needType) {
        return NextResponse.json({ ok: false, error: "NPI could not be verified" }, { status: 400 });
      }
      lead.npi = rec.number;
      lead.npiName = [rec.name, rec.credential].filter(Boolean).join(", ");
      lead.npiSpecialty = rec.specialty;
      lead.npiLocation = [rec.city, rec.state].filter(Boolean).join(", ");
      lead.npiStatus = "Verified with CMS NPPES";
    } catch (err) {
      // Registry down: the browser already verified it, so keep the lead and flag it for a manual check.
      console.error("[lead] NPI re-check failed", err);
      lead.npi = npi;
      lead.npiStatus = "Verified in the browser; server re-check unavailable, please confirm manually";
    }
  }

  const results = await Promise.allSettled([
    lead.source === "contact-form" ? sendEmail(lead) : Promise.resolve("skipped" as const),
    forwardWebhook(lead),
  ]);
  const failed = results.filter((r) => r.status === "rejected");
  const sent = results.some((r) => r.status === "fulfilled" && r.value === "sent");
  failed.forEach((r) => console.error("[lead] delivery failed", (r as PromiseRejectedResult).reason));
  if (!sent && !failed.length) console.info("[lead]", JSON.stringify(lead));
  // Succeed when at least one channel delivered (or none is configured); fail only if every configured channel failed.
  if (failed.length && !sent) {
    console.error("[lead] undelivered", JSON.stringify(lead));
    return NextResponse.json({ ok: false }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
