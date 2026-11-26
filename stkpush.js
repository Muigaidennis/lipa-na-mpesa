const BASE =
  process.env.MPESA_ENV === "production"
    ? "https://api.safaricom.co.ke"
    : "https://sandbox.safaricom.co.ke";

async function getToken() {
  const auth = Buffer.from(
    `${process.env.MPESA_CONSUMER_KEY}:${process.env.MPESA_CONSUMER_SECRET}`
  ).toString("base64");
  const r = await fetch(`${BASE}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${auth}` },
  });
  if (!r.ok) throw new Error(`Token request failed (${r.status})`);
  return (await r.json()).access_token;
}

// Daraja timestamp: YYYYMMDDHHmmss in Nairobi time (UTC+3)
function timestamp() {
  const d = new Date(Date.now() + 3 * 3600 * 1000);
  return d.toISOString().replace(/[-:T]/g, "").slice(0, 14);
}

// 0712345678 / 0112345678 / +254712345678 / 254712345678 -> 254712345678
function normalizePhone(input) {
  const p = String(input || "").replace(/\D/g, "");
  if (/^0[17]\d{8}$/.test(p)) return "254" + p.slice(1);
  if (/^254[17]\d{8}$/.test(p)) return p;
  return null;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const { phone, amount, reference = "Payment", description = "Payment" } = req.body || {};
  const msisdn = normalizePhone(phone);
  const amt = Math.round(Number(amount));

  if (!msisdn) return res.status(400).json({ error: "Invalid phone number" });
  if (!amt || amt < 1) return res.status(400).json({ error: "Invalid amount" });

  try {
    const token = await getToken();
    const ts = timestamp();
    const shortcode = process.env.MPESA_SHORTCODE;
    const password = Buffer.from(`${shortcode}${process.env.MPESA_PASSKEY}${ts}`).toString("base64");

    const r = await fetch(`${BASE}/mpesa/stkpush/v1/processrequest`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        BusinessShortCode: shortcode,
        Password: password,
        Timestamp: ts,
        TransactionType: process.env.MPESA_TRANSACTION_TYPE || "CustomerPayBillOnline",
        Amount: amt,
        PartyA: msisdn,
        PartyB: process.env.MPESA_PARTY_B || shortcode,
        PhoneNumber: msisdn,
        CallBackURL: `${process.env.SITE_URL}/api/callback`,
        AccountReference: String(reference).slice(0, 12),
        TransactionDesc: String(description).slice(0, 13),
      }),
    });

    const data = await r.json();
    if (data.ResponseCode !== "0") {
      return res.status(400).json({ error: data.errorMessage || data.ResponseDescription || "STK push failed", raw: data });
    }
    // Save CheckoutRequestID: it links this request to the callback result
    return res.status(200).json({
      message: "Check your phone and enter your M-Pesa PIN",
      checkoutRequestId: data.CheckoutRequestID,
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Server error" });
  }
}
