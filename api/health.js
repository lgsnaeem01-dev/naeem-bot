module.exports = async (req, res) => {
  const id = process.env.PHONE_NUMBER_ID || "";
  const token = process.env.WA_TOKEN || "";

  const out = {
    has_VERIFY_TOKEN: !!process.env.VERIFY_TOKEN,
    has_WA_TOKEN: !!token,
    has_PHONE_NUMBER_ID: !!id,
    has_SHEET_WEBHOOK_URL: !!process.env.SHEET_WEBHOOK_URL,
    phone_id_starts_with: id.slice(0, 4),
  };

  if (token && id) {
    try {
      const r = await fetch(
        `https://graph.facebook.com/v21.0/${id}?fields=display_phone_number`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const d = await r.json();
      out.meta_status = r.status;
      out.meta_response = d.error ? d.error.message : d;
    } catch (e) {
      out.meta_error = String(e);
    }
  }

  res.status(200).json(out);
};
