module.exports = async (req, res) => {
  // Sirf wohi chala sake jise VERIFY_TOKEN pata ho
  if (!process.env.VERIFY_TOKEN || req.query.key !== process.env.VERIFY_TOKEN) {
    return res.status(403).send("Forbidden");
  }

  const waba = req.query.waba || "1566457305515652";
  const headers = { Authorization: `Bearer ${process.env.WA_TOKEN}` };
  const subUrl = `https://graph.facebook.com/v21.0/${waba}/subscribed_apps`;
  const out = {};

  try {
    out.before = await (await fetch(subUrl, { headers })).json();
    out.subscribe = await (await fetch(subUrl, { method: "POST", headers })).json();
    out.after = await (await fetch(subUrl, { headers })).json();

    if (req.query.to) {
      const r = await fetch(
        `https://graph.facebook.com/v21.0/${process.env.PHONE_NUMBER_ID}/messages`,
        {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: req.query.to,
            type: "text",
            text: { body: "Test message from Naeem Electronics bot" },
          }),
        }
      );
      out.send_status = r.status;
      out.send_response = await r.json();
    }
  } catch (e) {
    out.error = String(e);
  }

  res.status(200).json(out);
};
