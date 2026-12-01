const products = require("../products.json");

const COMPANY = "Naeem Electronics Pvt Ltd";
const GRAPH_URL = `https://graph.facebook.com/v21.0/${process.env.PHONE_NUMBER_ID}/messages`;

const rs = (n) => "Rs. " + Number(n).toLocaleString("en-PK");
const FOOT = "\n\nMenu ke liye *M* likhein.";

const WELCOME =
  `Assalam o Alaikum! 👋\n*${COMPANY}* mein khush aamdeed.\n\nMenu dekhne ke liye *M* press karein.`;

const MENU =
  "📋 *Main Menu*\n\n" +
  "1️⃣ Products ki info\n" +
  "2️⃣ Cash price\n" +
  "3️⃣ Installment plans\n" +
  "4️⃣ Complaint darj karein\n\n" +
  "Apna option number likh kar bhejein.";

const COMPLAINT_HELP =
  "📝 *Complaint darj karein*\n\n" +
  "Neeche diye format mein ek hi message bhejein:\n\n" +
  "*C Aapka Naam, Product ka naam, Masla*\n\n" +
  "Misal:\n*C Ali Khan, Haier AC, Cooling nahi kar raha*" + FOOT;

const GREETINGS = ["hi", "hello", "hey", "salam", "salaam", "slam", "aoa", "assalam o alaikum", "asalam o alaikum", "assalamualaikum"];

const plansText = (p) =>
  p.plans.map((pl) => `• ${rs(pl.advance)} advance + ${pl.months} mahine x ${rs(pl.monthly)}`).join("\n");

async function sendText(to, body) {
  const r = await fetch(GRAPH_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.WA_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body },
    }),
  });
  if (!r.ok) console.error("WhatsApp send error:", r.status, await r.text());
}

async function saveComplaint(data) {
  try {
    const r = await fetch(process.env.SHEET_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify(data),
    });
    return r.ok;
  } catch (e) {
    console.error("Sheet save error:", e);
    return false;
  }
}

async function buildReply(text, from) {
  const raw = text.trim();
  const t = raw.toLowerCase();

  if (GREETINGS.some((g) => t === g || t.startsWith(g + " "))) return WELCOME;
  if (t === "m" || t === "menu") return MENU;

  if (t === "1") {
    return (
      "📦 *Products*\n\n" +
      products.map((p) => `${p.id} - ${p.name}`).join("\n") +
      "\n\nTafseel ke liye product code likhein (jaise *P1*)." +
      FOOT
    );
  }
  if (t === "2") {
    return (
      "💵 *Cash Prices*\n\n" +
      products.map((p) => `${p.id} - ${p.name}: ${rs(p.cash)}`).join("\n") +
      FOOT
    );
  }
  if (t === "3") {
    return (
      "🗓️ *Installment Plans*\n\n" +
      products.map((p) => `*${p.id} - ${p.name}*\n${plansText(p)}`).join("\n\n") +
      FOOT
    );
  }
  if (t === "4") return COMPLAINT_HELP;

  const prod = products.find((p) => p.id.toLowerCase() === t);
  if (prod) {
    return (
      `*${prod.name}*\n${prod.details}\n\n` +
      `💵 Cash price: ${rs(prod.cash)}\n\n` +
      `🗓️ Installment plans:\n${plansText(prod)}` +
      FOOT
    );
  }

  if (/^c\s+/.test(t)) {
    const parts = raw.slice(1).split(",").map((s) => s.trim());
    if (parts.length < 3 || parts.some((s) => !s)) return COMPLAINT_HELP;
    const id = "NE-" + Date.now().toString().slice(-6);
    const ok = await saveComplaint({
      id,
      date: new Date().toISOString(),
      phone: from,
      name: parts[0],
      product: parts[1],
      issue: parts.slice(2).join(", "),
    });
    if (!ok) return "Maaf kijiye, complaint save nahi ho saki. Thori der baad dobara koshish karein." + FOOT;
    return `✅ Aapki complaint darj ho gayi hai.\n\nComplaint number: *${id}*\nHamari team jald aap se rabta karegi.` + FOOT;
  }

  return "Maaf kijiye, yeh samajh nahi aaya. Menu ke liye *M* press karein.";
}

module.exports = async (req, res) => {
  // Meta webhook verification
  if (req.method === "GET") {
    const mode = req.query["hub.mode"];
    const token = req.query["hub.verify_token"];
    const challenge = req.query["hub.challenge"];
    if (mode === "subscribe" && token === process.env.VERIFY_TOKEN) {
      return res.status(200).send(challenge);
    }
    return res.status(403).send("Forbidden");
  }

  // Incoming messages
  if (req.method === "POST") {
    try {
      const msg = req.body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
      if (msg) {
        const from = msg.from;
        const text = msg.type === "text" ? msg.text.body : "";
        const reply = text
          ? await buildReply(text, from)
          : "Maaf kijiye, main sirf text messages samajhta hoon. Menu ke liye *M* press karein.";
        await sendText(from, reply);
      }
    } catch (e) {
      console.error("Webhook error:", e);
    }
    return res.status(200).send("OK");
  }

  return res.status(405).send("Method Not Allowed");
};
