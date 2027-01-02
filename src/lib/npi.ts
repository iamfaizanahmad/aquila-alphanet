/**
 * NPI checks for the contact form.
 * Format: 10 digits with a Luhn check digit (computed with the 80840 prefix, per CMS).
 * Lookup: the public CMS NPPES NPI Registry API (no key needed).
 */

export type NpiType = "individual" | "organization";

export type NpiRecord = {
  number: string;
  type: NpiType;
  name: string;
  credential?: string;
  specialty?: string;
  city?: string;
  state?: string;
};

/** True when the NPI is 10 digits and its check digit is valid. */
export function npiFormatValid(npi: string): boolean {
  if (!/^\d{10}$/.test(npi)) return false;
  const digits = ("80840" + npi.slice(0, 9)).split("").map(Number);
  let sum = 0;
  // Luhn: double every second digit from the right (the check digit is excluded here).
  for (let i = digits.length - 1, dbl = true; i >= 0; i--, dbl = !dbl) {
    let d = digits[i];
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return (10 - (sum % 10)) % 10 === Number(npi[9]);
}

const title = (s?: string) =>
  (s || "")
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase())
    .trim();

type NppesResult = {
  number?: string | number;
  enumeration_type?: string;
  basic?: Record<string, string | undefined>;
  taxonomies?: { desc?: string; primary?: boolean }[];
  addresses?: { city?: string; state?: string; address_purpose?: string }[];
};

/** Look up an NPI in the CMS NPPES registry. Returns null when it is not found or not active. Server-side only. */
export async function lookupNpi(npi: string): Promise<NpiRecord | null> {
  if (!npiFormatValid(npi)) return null;
  const res = await fetch(`https://npiregistry.cms.hhs.gov/api/?version=2.1&number=${npi}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`NPPES responded ${res.status}`);
  const data = (await res.json()) as { result_count?: number; results?: NppesResult[] };
  const r = data.results?.[0];
  if (!r || !data.result_count) return null;
  const b = r.basic || {};
  if (b.status && b.status !== "A") return null;
  const type: NpiType = r.enumeration_type === "NPI-2" ? "organization" : "individual";
  const name =
    type === "organization"
      ? title(b.organization_name)
      : [title(b.first_name), title(b.middle_name), title(b.last_name)].filter(Boolean).join(" ");
  const tax = r.taxonomies?.find((t) => t.primary) || r.taxonomies?.[0];
  const addr = r.addresses?.find((a) => a.address_purpose === "LOCATION") || r.addresses?.[0];
  return {
    number: String(r.number ?? npi),
    type,
    name,
    credential: b.credential || undefined,
    specialty: tax?.desc || undefined,
    city: title(addr?.city) || undefined,
    state: addr?.state || undefined,
  };
}
