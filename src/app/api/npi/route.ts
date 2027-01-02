import { NextResponse } from "next/server";
import { lookupNpi, npiFormatValid } from "@/lib/npi";

/** GET /api/npi?number=1234567893 → the provider or organization behind an NPI, from the CMS NPPES registry. */
export async function GET(req: Request) {
  const number = (new URL(req.url).searchParams.get("number") || "").replace(/\D/g, "");
  if (!npiFormatValid(number)) {
    return NextResponse.json({ ok: false, error: "That is not a valid NPI number. Please check the 10 digits." }, { status: 400 });
  }
  try {
    const record = await lookupNpi(number);
    if (!record) {
      return NextResponse.json({ ok: false, error: "We couldn't find an active NPI with that number." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, record });
  } catch (err) {
    console.error("[npi] lookup failed", err);
    return NextResponse.json(
      { ok: false, error: "The NPI registry is not responding right now. Please try again in a minute." },
      { status: 503 }
    );
  }
}
