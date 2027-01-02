"use client";

import Link from "next/link";
import { useState } from "react";
import { CONTACT } from "@/content/site";
import { submitLead } from "@/lib/submitLead";
import { useMountainTime } from "@/lib/useMountainTime";
import { Box, Caption, Check, Heading, Ruled, Stamp, btnInk } from "./form";

const OPTIONS = [
  "Aquila EHR/PMS demo",
  "Credentialing",
  "Healthcare Salesforce Solutions",
  "ERP",
  "Custom software",
  "Web & mobile app",
  "EHR/PM deployment",
  "Cloud & DevOps",
  "AI & automation",
  "RCM services",
  "UI/UX & branding",
];

/** Who is contacting us. Providers and facilities must verify an NPI before the rest of the form opens. */
const ROLES = [
  { id: "provider", label: "Individual provider", hint: "Physician, NP, PA, therapist or other clinician", npi: "individual" },
  { id: "facility", label: "Hospital, clinic or group practice", hint: "Organization with its own NPI", npi: "organization" },
  { id: "billing", label: "Billing company", hint: "Medical billing or RCM company" },
  { id: "other", label: "Other business", hint: "Software, web, app or other project" },
] as const;
type RoleId = (typeof ROLES)[number]["id"];

type NpiRecord = {
  number: string;
  type: "individual" | "organization";
  name: string;
  credential?: string;
  specialty?: string;
  city?: string;
  state?: string;
};

const FIELDS = [
  ["name", "Full name", "text", "name"],
  ["email", "Email", "email", "email"],
  ["phone", "Phone", "tel", "tel"],
  ["company", "Organization", "text", "organization"],
] as const;

const EMPTY = { name: "", email: "", phone: "", company: "", msg: "" };

export function ContactForm() {
  const [f, setF] = useState(EMPTY);
  const [picked, setPicked] = useState<string[]>([]);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [role, setRole] = useState<RoleId | null>(null);
  const [npi, setNpi] = useState("");
  const [npiBusy, setNpiBusy] = useState(false);
  const [npiRec, setNpiRec] = useState<NpiRecord | null>(null);
  const [npiErr, setNpiErr] = useState("");

  const roleDef = ROLES.find((r) => r.id === role);
  const needsNpi = !!roleDef && "npi" in roleDef;
  const npiOk = !needsNpi || (!!npiRec && npiRec.type === (roleDef as { npi: string }).npi);
  const formOpen = !!role && npiOk;

  const chooseRole = (id: RoleId) => {
    setRole(id);
    setNpiRec(null);
    setNpiErr("");
  };

  const verifyNpi = async (value: string) => {
    const n = value.replace(/\D/g, "");
    if (n.length !== 10 || !roleDef || !("npi" in roleDef)) return;
    setNpiBusy(true);
    setNpiErr("");
    setNpiRec(null);
    try {
      const res = await fetch(`/api/npi?number=${n}`);
      const data = (await res.json()) as { ok: boolean; record?: NpiRecord; error?: string };
      if (!data.ok || !data.record) {
        setNpiErr(data.error || "We couldn't verify that NPI.");
        return;
      }
      const rec = data.record;
      if (rec.type !== roleDef.npi) {
        setNpiErr(
          rec.type === "organization"
            ? `This NPI belongs to an organization (${rec.name}). Please choose "Hospital, clinic or group practice", or enter your individual NPI.`
            : `This NPI belongs to an individual provider (${rec.name}). Please choose "Individual provider", or enter your organization's NPI.`
        );
        return;
      }
      setNpiRec(rec);
      setF((s) => ({
        ...s,
        name: rec.type === "individual" && !s.name ? rec.name : s.name,
        company: rec.type === "organization" && !s.company ? rec.name : s.company,
      }));
    } catch {
      setNpiErr("We couldn't reach the NPI registry. Please try again.");
    } finally {
      setNpiBusy(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !formOpen) return;
    setBusy(true);
    setFailed(false);
    const ok = await submitLead("contact-form", {
      ...f,
      interests: picked,
      role,
      roleLabel: roleDef?.label,
      npi: needsNpi ? npiRec?.number : undefined,
    });
    setBusy(false);
    if (ok) setSent(true);
    else setFailed(true);
  };
  const reset = () => {
    setSent(false);
    setPicked([]);
    setF(EMPTY);
    setRole(null);
    setNpi("");
    setNpiRec(null);
    setNpiErr("");
  };

  if (sent) {
    return (
      <div role="status" className="border-2 border-form p-6 sm:p-8">
        <Stamp label="RECEIVED" sub={new Date().toLocaleDateString("en-US")} rot={-6} className="!mix-blend-normal" />
        <Heading as="h3" className="mt-6">
          Thanks — message received.
        </Heading>
        <p className="mt-3 mb-0 text-[16px] text-graphite">
          Our team will get back to you shortly at <span className="font-mono text-ink">{f.email}</span>.
        </p>
        <button type="button" onClick={reset} className="mt-6 text-[15px] font-bold text-form underline underline-offset-4">
          Send another message
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="border-2 border-form">
      <div className="border-b border-form p-4 sm:p-6">
        <Heading as="h3">Send us a message</Heading>
        <p className="mt-1 mb-0 text-[15px] text-muted">Request a demo or tell us about your project.</p>
      </div>
      <fieldset className="m-0 border-0 border-b border-form p-4 sm:px-6">
        <legend className="caption float-left mb-3 w-full p-0 text-[12.5px]">I am a</legend>
        <div className="clear-both grid gap-2 sm:grid-cols-2">
          {ROLES.map((r) => {
            const on = role === r.id;
            return (
              <button
                key={r.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => chooseRole(r.id)}
                className={`flex items-start gap-2.5 border px-3 py-2.5 text-left ${on ? "border-form bg-form-tint" : "border-form/40 hover:border-form"}`}
              >
                <Check on={on} className="mt-[3px]" />
                <span>
                  <span className="block text-[15px] font-semibold text-ink">{r.label}</span>
                  <span className="block text-[13px] text-muted">{r.hint}</span>
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>
      {needsNpi && (
        <div className="border-b border-form p-4 sm:px-6">
          <label className="block">
            <Caption>{role === "provider" ? "Your individual NPI (Type 1)" : "Organization NPI (Type 2)"}</Caption>
            <div className="mt-1 flex flex-wrap gap-2">
              <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={10}
                value={npi}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, "").slice(0, 10);
                  setNpi(v);
                  setNpiRec(null);
                  setNpiErr("");
                  if (v.length === 10) verifyNpi(v);
                }}
                placeholder="10-digit NPI"
                className="field min-w-0 flex-1 font-mono"
              />
              <button
                type="button"
                onClick={() => verifyNpi(npi)}
                disabled={npiBusy || npi.length !== 10}
                className="border-2 border-form px-4 py-2 text-[14px] font-bold text-form disabled:opacity-50"
              >
                {npiBusy ? "Checking…" : "Verify NPI"}
              </button>
            </div>
          </label>
          {npiRec && (
            <p role="status" className="mt-3 mb-0 border border-form bg-form-tint px-3 py-2 text-[14.5px] text-ink">
              <strong>✓ NPI verified:</strong> {npiRec.name}
              {npiRec.credential ? `, ${npiRec.credential}` : ""}
              {npiRec.specialty ? ` · ${npiRec.specialty}` : ""}
              {npiRec.city || npiRec.state ? ` · ${[npiRec.city, npiRec.state].filter(Boolean).join(", ")}` : ""}
            </p>
          )}
          {npiErr && (
            <p role="alert" className="mt-3 mb-0 text-[14.5px] font-semibold text-form">
              {npiErr}
            </p>
          )}
          {!npiRec && !npiErr && (
            <p className="mt-2 mb-0 text-[13px] text-muted">
              We verify every NPI with the CMS NPPES registry before the form opens.
            </p>
          )}
        </div>
      )}
      {formOpen && (
      <>
      <div className="grid sm:grid-cols-2">
        {FIELDS.map(([key, label, type, ac], i) => (
          <label key={key} className={`block border-b border-form p-4 sm:px-6 ${i % 2 === 0 ? "sm:border-r" : ""}`}>
            <Caption>{label}</Caption>
            <input
              type={type}
              autoComplete={ac}
              value={f[key]}
              onChange={(e) => setF((s) => ({ ...s, [key]: e.target.value }))}
              placeholder={label}
              className="field mt-1"
            />
          </label>
        ))}
      </div>
      <fieldset className="m-0 border-0 border-b border-form p-4 sm:px-6">
        <legend className="caption float-left mb-3 w-full p-0 text-[12.5px]">I’m interested in</legend>
        <div className="clear-both grid gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
          {OPTIONS.map((label) => {
            const on = picked.includes(label);
            return (
              <button
                key={label}
                type="button"
                aria-pressed={on}
                onClick={() => setPicked((p) => (on ? p.filter((x) => x !== label) : p.concat(label)))}
                className="flex items-center gap-2.5 py-1 text-left text-[15px] text-ink hover:text-form"
              >
                <Check on={on} />
                {label}
              </button>
            );
          })}
        </div>
      </fieldset>
      <label className="block border-b border-form p-4 sm:px-6">
        <Caption>How can we help?</Caption>
        <textarea
          value={f.msg}
          onChange={(e) => setF((s) => ({ ...s, msg: e.target.value }))}
          placeholder="How can we help?"
          rows={5}
          className="field mt-1 resize-y leading-[1.6]"
        />
      </label>
      {failed && (
        <p role="alert" className="m-0 border-b border-form px-4 py-3 text-[15px] font-semibold text-form sm:px-6">
          Something went wrong. Please try again or email{" "}
          <a className="underline" href={`mailto:${CONTACT.email}`}>
            {CONTACT.email}
          </a>
          .
        </p>
      )}
      </>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6">
        <p className="m-0 text-[13.5px] text-muted">
          By submitting you agree to our{" "}
          <Link href="/privacy-policy" className="text-form underline underline-offset-2">
            Privacy Policy
          </Link>
          .
        </p>
        <button
          type="submit"
          disabled={busy || !formOpen}
          className={`${btnInk} !bg-form hover:!brightness-110 disabled:cursor-not-allowed disabled:opacity-50`}
        >
          Send message
        </button>
      </div>
    </form>
  );
}

const linkRow = "flex items-center justify-between gap-3 hover:bg-form-tint";

export function ContactDetails() {
  const mtTime = useMountainTime();
  return (
    <Ruled>
      <Box caption={<>Kalispell, MT · {mtTime || "—"} local</>}>
        <p className="mt-3 mb-0 max-w-[24ch] text-[22px] leading-[1.25] font-extrabold text-ink stretch-head">{CONTACT.address}</p>
        <a href={CONTACT.mapsUrl} className="mt-4 inline-block text-[15px] font-bold text-form underline underline-offset-4">
          Open in Maps
        </a>
      </Box>
      <a href={CONTACT.phoneHref} className={`${linkRow} p-4 sm:p-5`}>
        <span>
          <Caption>Contact #</Caption>
          <span className="mt-1 block font-mono text-[20px] text-ink">{CONTACT.phone}</span>
        </span>
      </a>
      <a href={`mailto:${CONTACT.email}`} className={`${linkRow} p-4 sm:p-5`}>
        <span className="min-w-0">
          <Caption>Email</Caption>
          <span className="mt-1 block font-mono text-[clamp(15px,1.6vw,18px)] text-ink [overflow-wrap:anywhere]">{CONTACT.email}</span>
        </span>
      </a>
      <div className="grid grid-cols-2 p-0">
        <Box caption="Fax #" className="border-r border-form">
          <div className="mt-1 font-mono text-[18px] text-ink">{CONTACT.fax}</div>
        </Box>
        <Box caption="Follow">
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[15px] font-bold">
            <a className="text-ink underline underline-offset-4 hover:text-form" href={CONTACT.linkedin}>
              LinkedIn
            </a>
            <a className="text-ink underline underline-offset-4 hover:text-form" href={CONTACT.instagram}>
              Instagram
            </a>
          </div>
        </Box>
      </div>
      <a href={CONTACT.website} className="p-4 font-mono text-[13.5px] text-muted hover:text-ink sm:px-5">
        Website: https://alphanetssolutions.com/
      </a>
    </Ruled>
  );
}
