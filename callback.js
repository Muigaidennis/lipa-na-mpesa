// Safaricom POSTs the payment result here.
// TODO (next step): save to a database keyed by CheckoutRequestID.
export default async function handler(req, res) {
  const cb = req.body?.Body?.stkCallback;
  if (!cb) return res.status(200).json({ ResultCode: 0, ResultDesc: "Accepted" });

  const items = cb.CallbackMetadata?.Item || [];
  const get = (name) => items.find((i) => i.Name === name)?.Value;

  const result = {
    checkoutRequestId: cb.CheckoutRequestID,
    success: cb.ResultCode === 0,
    resultCode: cb.ResultCode,
    resultDesc: cb.ResultDesc,
    receipt: get("MpesaReceiptNumber"),
    amount: get("Amount"),
    phone: get("PhoneNumber"),
  };

  console.log("STK callback:", JSON.stringify(result));
  return res.status(200).json({ ResultCode: 0, ResultDesc: "Accepted" });
}
