const COMPANY = "Naeem Electronics Pvt Ltd";
const GRAPH_URL = `https://graph.facebook.com/v21.0/${process.env.PHONE_NUMBER_ID}/messages`;
const SESSION_MS = 5 * 60 * 1000; // 5 minute khamoshi ke baad session khatam, dobara welcome milega
const CACHE_MS = 60 * 1000; // Sheet ka data 1 minute tak yaad rakha jata hai

const rs = (n) => "Rs. " + Number(n).toLocaleString("en-PK");
const withHint = (hint, text) => (hint ? hint + "\n\n" : "") + text;

const NAV_MAIN = "\n\n⬅️ Pichle menu ke liye *B* press karein.";
const NAV_BOTH = "\n\n⬅️ Pichle menu ke liye *B*\n📋 Main menu ke liye *M*";
const NO_RATES = "Abhi koi rate available nahi hai.";
const BAD = "Maaf kijiye, yeh option sahi nahi.";

// ---------- Rates (Google Sheet ke "Rates" tab se) ----------
// catalog = [{ name: "Haier", cats: [{ name: "LED TV", items: [ {model, price, first, monthly, cash, date} ] }] }]
let catalog = [];
let cache = { at: 0, ok: false };

function buildCatalog(rows) {
  const brands = [];
  for (const r of rows) {
    if (!r.brand || !r.model || !(r.price > 0)) continue; // price 0 wali rows nahi dikhti
    let b = brands.find((x) => x.name === r.brand);
    if (!b) brands.push((b = { name: r.brand, cats: [] }));
    let c = b.cats.find((x) => x.name === r.category);
    if (!c) b.cats.push((c = { name: r.category || "Other", items: [] }));
    c.items.push(r);
  }
  return brands;
}

const getBrand = (b) => catalog[b];
const getCat = (b, c) => (catalog[b] ? catalog[b].cats[c] : undefined);
const getItem = (b, c, m) => (getCat(b, c) ? getCat(b, c).items[m] : undefined);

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
      "📋 *Main Menu*\n\n1️⃣ Products aur Installment rates\n2️⃣ Complaint darj karein\n\nApna option number likh kar bhejein."
    ),
  }),
  brands: (hint) => ({
    state: "brands",
    text: withHint(
      hint,
      catalog.length
        ? "🏷️ *Brand chunein*\n\n" + catalog.map((b, i) => `${i + 1}. ${b.name}`).join("\n") + "\n\nBrand ka number likhein." + NAV_MAIN
        : NO_RATES + NAV_MAIN
    ),
  }),
  cats: (b, hint) => ({
    state: `cats:${b}`,
    text: withHint(
      hint,
      `📂 *${getBrand(b).name}*\n\n` +
        getBrand(b).cats.map((c, i) => `${i + 1}. ${c.name}`).join("\n") +
        "\n\nCategory ka number likhein." +
        NAV_BOTH
    ),
  }),
  models: (b, c, hint) => ({
    state: `models:${b}:${c}`,
    text: withHint(
      hint,
      `📦 *${getBrand(b).name} - ${getCat(b, c).name}*\n\n` +
        getCat(b, c).items.map((m, i) => `${i + 1}. ${m.model} - ${rs(m.price)}`).join("\n") +
        "\n\nTafseel ke liye model ka number likhein." +
        NAV_BOTH
    ),
  }),
  model: (b, c, m, hint) => {
    const it = getItem(b, c, m);
    const hasPlan = it.first > 0 && it.monthly > 0;
    let t = `*${getBrand(b).name} ${it.model}*\n${getCat(b, c).name}\n\n`;
    if (it.cash > 0) t += `💵 Cash price: ${rs(it.cash)}\n`;
    t += `💰 12 mahine ki total price: ${rs(it.price)}\n`;
    t += hasPlan
      ? `🗓️ Pehli installment: ${rs(it.first)}\n🗓️ Baqi 11 mahine: ${rs(it.monthly)} har mahine`
      : "Is model ka installment plan abhi available nahi.";
    if (it.date) t += `\n\n📅 Rates ${it.date} ke mutabiq hain.`;
    return { state: `model:${b}:${c}:${m}`, text: withHint(hint, t + NAV_BOTH) };
  },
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

async function loadRates() {
  if (cache.ok && Date.now() - cache.at < CACHE_MS) return;
  try {
    const d = await sheetCall({ action: "getRates" });
    if (Array.isArray(d.rates)) {
      catalog = buildCatalog(d.rates);
      cache = { at: Date.now(), ok: true };
    }
  } catch (e) {
    console.error("loadRates error:", e); // purani list (agar thi) istemal hoti rahegi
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
const isNum = (t) => /^\d+$/.test(t);

async function route(text, state, from) {
  const raw = text.trim();
  const t = raw.toLowerCase();

  // Session khatam ya naya customer: koi bhi message (M samet) welcome se shuru hota hai
  if (state === "none") return screens.welcome();

  if (t === "m" || t === "menu") return screens.main();
  if (state === "welcome") return screens.welcome();

  const p = state.split(":"); // jaise ["models","0","3"]
  const kind = p[0];
  const b = Number(p[1]);
  const c = Number(p[2]);
  const m = Number(p[3]);

  // B = pichla menu
  if (t === "b") {
    if (kind === "cats") return screens.brands();
    if (kind === "models") return getBrand(b) && getBrand(b).cats.length > 1 ? screens.cats(b) : screens.brands();
    if (kind === "model") return getCat(b, c) ? screens.models(b, c) : screens.main();
    if (kind === "brands") return screens.main();
    return screens.main();
  }

  // Complaint: "C Naam, Product, Masla" (kisi bhi menu se)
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

  const n = isNum(t) ? Number(t) - 1 : -1; // user ka likha number (1 se shuru) -> index

  if (kind === "main") {
    if (t === "1") return screens.brands();
    if (t === "2") return screens.complaint();
    return screens.main(BAD);
  }

  if (kind === "brands") {
    if (getBrand(n)) return getBrand(n).cats.length === 1 ? screens.models(n, 0) : screens.cats(n);
    return screens.brands(BAD);
  }

  if (kind === "cats") {
    if (!getBrand(b)) return screens.brands(BAD);
    if (getCat(b, n)) return screens.models(b, n);
    return screens.cats(b, BAD);
  }

  if (kind === "models") {
    if (!getCat(b, c)) return screens.main(BAD);
    if (getItem(b, c, n)) return screens.model(b, c, n);
    return screens.models(b, c, BAD);
  }

  if (kind === "model") {
    if (!getItem(b, c, m)) return screens.main(BAD);
    return screens.model(b, c, m, BAD);
  }

  if (kind === "complaint") return screens.complaint(BAD);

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
        const [state] = await Promise.all([getState(from), loadRates()]);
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
