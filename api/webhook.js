const COMPANY = "Naeem Electronics Pvt Ltd";
const GRAPH_URL = `https://graph.facebook.com/v21.0/${process.env.PHONE_NUMBER_ID}/messages`;
const SESSION_MS = 5 * 60 * 1000; // 5 minute khamoshi ke baad session khatam, dobara welcome milega
const CACHE_MS = 60 * 1000; // Sheet ka data 1 minute tak yaad rakha jata hai

const rs = (n) => "Rs. " + Number(n).toLocaleString("en-PK");
const withHint = (hint, text) => (hint ? hint + "\n\n" : "") + text;

const NAV_MAIN = "\n\n⬅️ Pichle menu ke liye *B* press karein.";
const NAV_PRODUCT = "\n\n⬅️ Products ki list ke liye *B*\n📋 Main menu ke liye *M*";
const NO_PRODUCTS = "Abhi koi product available nahi hai.";

// Products Google Sheet se aate hain
let products = [];
let cache = { at: 0, ok: false };

const plansText = (p) =>
  p.plans.length
    ? p.plans.map((pl) => `• ${rs(pl.advance)} advance + ${pl.months} mahine x ${rs(pl.monthly)}`).join("\n")
    : "Is product ka installment plan abhi available nahi.";

// ---------- Screens ----------
const screens = {
  welcome: () => ({
    state: "welcome",
    text: `Assalam o Alaikum! 👋\n*${COMPANY}* mein khush aamdeed.\n\nMenu dekhne ke liye *M* press karein.`,
  }),
  main: (hint) => ({
    state: "main",
    text: withHint(
      hint,
      "📋 *Main Menu*\n\n1️⃣ Products ki info\n2️⃣ Cash price\n3️⃣ Installment plans\n4️⃣ Complaint darj karein\n\nApna option number likh kar bhejein."
    ),
  }),
  products: (hint) => ({
    state: "products",
    text: withHint(
      hint,
      products.length
        ? "📦 *Products*\n\n" +
            products.map((p) => `${p.id} - ${p.name}`).join("\n") +
            "\n\nTafseel ke liye product code likhein (jaise *" + products[0].id + "*)." +
            NAV_MAIN
        : NO_PRODUCTS + NAV_MAIN
    ),
  }),
  product: (p, hint) => ({
    state: "product:" + p.id,
    text: withHint(
      hint,
      `*${p.name}*\n${p.details}\n\n💵 Cash price: ${rs(p.cash)}\n\n🗓️ Installment plans:\n${plansText(p)}` + NAV_PRODUCT
    ),
  }),
  cash: (hint) => ({
    state: "cash",
    text: withHint(
      hint,
      products.length
        ? "💵 *Cash Prices*\n\n" + products.map((p) => `${p.id} - ${p.name}: ${rs(p.cash)}`).join("\n") + NAV_MAIN
        : NO_PRODUCTS + NAV_MAIN
    ),
  }),
  plans: (hint) => ({
    state: "plans",
    text: withHint(
      hint,
      products.length
        ? "🗓️ *Installment Plans*\n\n" +
            products.map((p) => `*${p.id} - ${p.name}*\n${plansText(p)}`).join("\n\n") +
            NAV_MAIN
        : NO_PRODUCTS + NAV_MAIN
    ),
  }),
  complaint: (hint) => ({
    state: "complaint",
    text: withHint(
      hint,
      "📝 *Complaint darj karein*\n\nNeeche diye format mein ek hi message bhejein:\n\n" +
        "*C Aapka Naam, Product ka naam, Masla*\n\n" +
        "Misal:\n*C Ali Khan, Haier AC, Cooling nahi kar raha*" +
        NAV_MAIN
    ),
  }),
};

const BAD = "Maaf kijiye, yeh option sahi nahi.";

// ---------- Google Sheet (Apps Script) se baat ----------
async function sheetCall(payload) {
  const r = await fetch(process.env.SHEET_WEBHOOK_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error("Sheet HTTP " + r.status);
  return r.json();
}

async function loadProducts() {
  if (cache.ok && Date.now() - cache.at < CACHE_MS) return;
  try {
    const d = await sheetCall({ action: "getProducts" });
    if (Array.isArray(d.products)) {
      products = d.products;
      cache = { at: Date.now(), ok: true };
    }
  } catch (e) {
    console.error("loadProducts error:", e); // purani list (agar thi) istemal hoti rahegi
  }
}

async function getState(from) {
  try {
    const d = await sheetCall({ action: "getState", phone: from });
    if (d.state && d.updated && Date.now() - Number(d.updated) < SESSION_MS) return d.state;
  } catch (e) {
    console.error("getState error:", e);
  }
  return "none";
}

async function setState(from, state) {
  try {
    await sheetCall({ action: "setState", phone: from, state });
  } catch (e) {
    console.error("setState error:", e);
  }
}

async function saveComplaint(data) {
  try {
    const d = await sheetCall({ action: "complaint", ...data });
    return !!d.ok;
  } catch (e) {
    console.error("saveComplaint error:", e);
    return false;
  }
}

// ---------- Routing ----------
async function route(text, state, from) {
  const raw = text.trim();
  const t = raw.toLowerCase();

  // Session khatam ya naya customer: koi bhi message (M samet) welcome se shuru hota hai
  if (state === "none") return screens.welcome();

  if (t === "m" || t === "menu") return screens.main();
  if (state === "welcome") return screens.welcome();

  if (t === "b") {
    if (state.startsWith("product:")) return screens.products();
    return screens.main();
  }

  const prod = products.find((p) => p.id.toLowerCase() === t);
  if (prod) return screens.product(prod);

  if (/^c\s+/.test(t)) {
    const parts = raw.slice(1).split(",").map((s) => s.trim());
    if (parts.length < 3 || parts.some((s) => !s)) return screens.complaint("Complaint ka format theek nahi.");
    const id = "NE-" + Date.now().toString().slice(-6);
    const ok = await saveComplaint({
      id,
      date: new Date().toISOString(),
      phone: from,
      name: parts[0],
      product: parts[1],
      issue: parts.slice(2).join(", "),
    });
    if (!ok) return { state: "main", text: "Maaf kijiye, complaint save nahi ho saki. Thori der baad dobara koshish karein.\n\nMain menu ke liye *M* press karein." };
    return {
      state: "main",
      text: `✅ Aapki complaint darj ho gayi hai.\n\nComplaint number: *${id}*\nHamari team jald aap se rabta karegi.\n\nMain menu ke liye *M* press karein.`,
    };
  }

  if (state === "main") {
    if (t === "1") return screens.products();
    if (t === "2") return screens.cash();
    if (t === "3") return screens.plans();
    if (t === "4") return screens.complaint();
    return screens.main(BAD);
  }
  if (state === "products") return screens.products(BAD);
  if (state === "cash") return screens.cash(BAD);
  if (state === "plans") return screens.plans(BAD);
  if (state === "complaint") return screens.complaint(BAD);
  if (state.startsWith("product:")) {
    const cur = products.find((p) => p.id === state.slice(8));
    return cur ? screens.product(cur, BAD) : screens.main(BAD);
  }

  return screens.main(BAD);
}

async function sendText(to, body) {
  const r = await fetch(GRAPH_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.WA_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to, type: "text", text: { body } }),
  });
  if (!r.ok) console.error("WhatsApp send error:", r.status, await r.text());
}

module.exports = async (req, res) => {
  if (req.method === "GET") {
    const mode = req.query["hub.mode"];
    const token = req.query["hub.verify_token"];
    const challenge = req.query["hub.challenge"];
    if (mode === "subscribe" && token === process.env.VERIFY_TOKEN) return res.status(200).send(challenge);
    return res.status(403).send("Forbidden");
  }

  if (req.method === "POST") {
    try {
      const msg = req.body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
      if (msg) {
        const from = msg.from;
        const text = msg.type === "text" ? msg.text.body : "";
        const [state] = await Promise.all([getState(from), loadProducts()]);
        const screen = await route(text, state, from);
        await sendText(from, screen.text);
        await setState(from, screen.state);
      }
    } catch (e) {
      console.error("Webhook error:", e);
    }
    return res.status(200).send("OK");
  }

  return res.status(405).send("Method Not Allowed");
};
