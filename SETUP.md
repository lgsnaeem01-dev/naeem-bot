# Naeem Electronics WhatsApp Bot - Setup (sab free)

## Step 1: Complaints ka Google Sheet
1. sheets.google.com par naya Sheet banayein.
2. Neeche wale tab ka naam `Complaints` rakhein.
3. Pehli row mein headings likhein: `ID | Date | Phone | Name | Product | Issue | Status`
4. Upar menu: **Extensions > Apps Script**. Purana code hata kar `apps-script.gs` ka code paste karein, Save karein.
5. **Deploy > New deployment > Type: Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
6. Deploy karein, permission allow karein, aur jo **Web app URL** mile usay copy kar lein (yeh `SHEET_WEBHOOK_URL` hai).

## Step 2: GitHub
1. github.com par naya repo banayein (naam: `naeem-bot`).
2. Is zip ki saari files upload karein. `api` folder aur uski andar `webhook.js` apni jagah par honi chahiye.

## Step 3: Vercel
1. vercel.com par GitHub se login karein, **Add New > Project**, `naeem-bot` repo chunein.
2. **Environment Variables** mein yeh 4 add karein:
   - `VERIFY_TOKEN` = koi bhi khufia lafz (jaise `naeem2026secret`)
   - `WA_TOKEN` = Meta se mila access token (Step 4)
   - `PHONE_NUMBER_ID` = Meta se mila Phone number ID (Step 4)
   - `SHEET_WEBHOOK_URL` = Step 1 ka URL
3. Deploy karein. Aapka webhook URL hoga: `https://aapka-project.vercel.app/api/webhook`

(Tip: Step 4 pehle karke token/ID le lein, phir Vercel mein daalna aasan rahega. Variables baad mein badlein tu **Redeploy** zaroor karein.)

## Step 4: Meta (WhatsApp Cloud API)
1. developers.facebook.com par login karein > **Create App** > type **Business** > app banayein.
2. App mein **WhatsApp** add karein > **API Setup**.
3. Wahan Meta ek **free test number** deta hai. Yahan se copy karein:
   - **Phone number ID**
   - **Temporary access token** (yeh 24 ghante chalta hai, baad mein permanent token banana hoga)
4. "To" field mein apna personal number add karke verify karein.
5. **WhatsApp > Configuration > Webhook**:
   - Callback URL: Vercel wala `/api/webhook` URL
   - Verify token: wahi jo `VERIFY_TOKEN` mein rakha
   - Verify and save, phir **messages** field ko Subscribe karein.

## Step 5: Test
Apne number se test number ko "hi" bhejein. Welcome message aana chahiye, phir `M`.

## Products badalna
`products.json` mein apne asli products, cash price aur installment plans likhein (GitHub par file edit karein, Vercel khud dobara deploy kar dega).

## Complaint ka format
Customer yeh bheje: `C Ali Khan, Haier AC, Cooling nahi kar raha`
Complaint Sheet mein save hogi aur customer ko complaint number mil jayega.
