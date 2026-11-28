# Smart Report Scanner

হাতে লেখা অফিস রিপোর্টের ছবি/PDF থেকে Gemini AI দিয়ে ডেটা বের করে Google Sheets-এর নির্দিষ্ট সেকশন ট্যাবে সংরক্ষণ করার ওয়েব অ্যাপ।
**কোনো Dashboard নেই** – লগইনের পরই "Import Report" পেজ খোলে।

> ⚠️ **সৎ স্ট্যাটাস:** কোড সম্পূর্ণ লেখা হয়েছে এবং সার্ভার ফাইলগুলোর সিনট্যাক্স চেক হয়েছে। কিন্তু বিল্ড/টেস্ট চালানোর পরিবেশে ইন্টারনেট ছিল না, তাই `npm install`, `npm run build` এবং আসল Gemini / Google Sheets / স্টোরেজের সাথে end-to-end টেস্ট **এখনও করা হয়নি**। নিচের "টেস্ট চেকলিস্ট" নিজে চালিয়ে নিশ্চিত হয়ে নিন।

## ১. প্রযুক্তি
- Frontend: React + Vite + Tailwind CSS + React Router + Lucide
- Backend: Vercel Serverless (Node.js, `api/` ফোল্ডার)
- OCR: Gemini API (`GEMINI_MODEL`, ডিফল্ট `gemini-2.5-flash-lite`)
- ডেটা: Google Sheets API (Service Account)
- ছবি/PDF স্টোরেজ: S3-compatible bucket (AWS S3, Cloudflare R2, Backblaze B2, MinIO) – ব্রাউজার সরাসরি signed URL-এ আপলোড করে

## ২. দ্রুত শুরু (লোকাল)
```bash
npm install
cp .env.example .env        # তারপর মানগুলো পূরণ করুন
npm run hash-password -- "আপনার-শক্ত-পাসওয়ার্ড"   # আউটপুট ADMIN_PASSWORD_HASH-এ বসান
npm i -g vercel
vercel dev                  # ফ্রন্টএন্ড + API একসাথে চলবে (http://localhost:3000)
```
`.env` ফাইলে hash-এর মান single quote-এর ভেতরে দিন: `ADMIN_PASSWORD_HASH='$2a$12$...'`
(শুধু `npm run dev` চালালে `/api` কাজ করবে না — `vercel dev` ব্যবহার করুন।)

## ৩. Google Cloud / Sheets সেটআপ
1. https://console.cloud.google.com → নতুন Project তৈরি করুন।
2. **APIs & Services → Library → Google Sheets API → Enable**।
3. **IAM & Admin → Service Accounts → Create** (যেকোনো নাম)। তৈরির পর **Keys → Add key → JSON** ডাউনলোড করুন।
4. JSON ফাইলের পুরো কনটেন্ট **এক লাইনে** `GOOGLE_SERVICE_ACCOUNT_JSON`-এ বসান।
5. একটি নতুন Google Sheet খুলুন। URL-এর `/d/` ও `/edit`-এর মাঝের অংশটি হলো `GOOGLE_SHEET_ID`।
6. Sheet-এর **Share** বাটনে Service Account-এর `client_email` যোগ করুন (**Editor** অনুমতি)।
7. অ্যাপ প্রথম ব্যবহারে ১৫টি সেকশন ট্যাব + `_History`, `_Audit`, `_Users` ট্যাব ও হেডার নিজে তৈরি করবে।

## ৪. Gemini API সেটআপ
1. https://aistudio.google.com/apikey থেকে API key নিন → `GEMINI_API_KEY`।
2. Vercel Hobby-র ৬০ সেকেন্ড সীমার জন্য শুরুতে `GEMINI_MODEL=gemini-2.5-flash-lite` ব্যবহার করুন। হাতের লেখা খুব জটিল হলে `gemini-2.5-flash` পরীক্ষা করতে পারেন, তবে এটি ধীর হতে পারে।

## ৫. স্টোরেজ সেটআপ (উদাহরণ: Cloudflare R2)
1. Cloudflare → R2 → Bucket তৈরি করুন → `STORAGE_BUCKET`।
2. **Manage R2 API Tokens** থেকে Object Read & Write token নিন → `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY`।
3. `STORAGE_PROVIDER=r2`, `STORAGE_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com`, `STORAGE_REGION=auto`।
4. **Bucket CORS** (বাধ্যতামূলক, নইলে ব্রাউজার আপলোড ব্যর্থ হবে):
```json
[{ "AllowedOrigins": ["https://YOUR-APP.vercel.app", "http://localhost:3000"],
   "AllowedMethods": ["PUT"], "AllowedHeaders": ["*"], "MaxAgeSeconds": 3600 }]
```
5. Bucket-এ lifecycle rule দিন: `uploads/` প্রিফিক্সের ফাইল ১ দিন পর মুছে যাবে (প্রসেস শেষে ছবি রাখার দরকার নেই)।
AWS S3 হলে `STORAGE_PROVIDER=s3`, endpoint ফাঁকা, region যেমন `ap-southeast-1`।

## ৬. GitHub-এ আপলোড
```bash
git init && git add . && git commit -m "Smart Report Scanner"
git branch -M main
git remote add origin https://github.com/<user>/smart-report-scanner.git
git push -u origin main
```
`.env` কখনও commit করবেন না (`.gitignore`-এ আছে)।

## ৭. Vercel ডিপ্লয়
1. https://vercel.com → **Add New → Project** → GitHub repo import করুন (Framework: Vite, Build: `npm run build`, Output: `dist`)।
2. **Settings → Environment Variables**-এ `.env.example`-এর সব ভ্যারিয়েবল যোগ করুন।
3. Deploy করুন। প্রথম লগইন: ইউজারনেম `admin` (বা `ADMIN_USERNAME`) ও আপনার পাসওয়ার্ড।
4. `/api/extract`-এর `maxDuration` 60 সেকেন্ড (`vercel.json`)। Hobby প্ল্যানে এটাই সীমা।

## ৮. কীভাবে কাজ করে
**Import:** সেকশন বাছুন → ক্যালেন্ডার থেকে রিপোর্ট ডেট বাছুন → ক্যামেরা/গ্যালারি/PDF যোগ করুন → ছবি দেখে অপ্রয়োজনীয়গুলো সরান → *Process with AI* → প্রগ্রেস দেখুন → এডিটযোগ্য টেবিলে যাচাই → *Save to Google Sheets*।

- রিপোর্ট ডেট **ব্যবহারকারী নিজে** বাছে (স্বয়ংক্রিয় আজকের তারিখ নয়)। শিটে `DD/MM/YY` ফরম্যাটে (যেমন `27/11/26`) থাকে। ডেট শুধু `YYYY-MM-DD` স্ট্রিং/serial number হিসেবে চলে, তাই টাইমজোন-শিফট হয় না।
- **Import Timestamp** আলাদা কলাম (সার্ভারের `TIMEZONE`, ডিফল্ট `Asia/Dhaka`)।
- সবসময় **append** – একই তারিখ আবার বাছলেও আগের ডেটা মোছে/বদলায় না।
- ডুপ্লিকেট সেভ প্রতিরোধ: প্রতিটি import-এর একটি `submissionId` আছে। সেভ ব্যর্থ হলে আবার চাপলে সার্ভার `_History` ও সেকশন ট্যাব দেখে ডুপ্লিকেট এড়ায়।
- **Ditto (〃, ", //):** Gemini শুধু চিহ্নটি শনাক্ত করে; সার্ভার শুধু Buyer ও Customer-এ **একই ফাইলের** আগের মান কপি করে। আগের মান না থাকলে সতর্কবার্তা। কপি-করা ঘরে "filled from ditto" লেখা দেখায়।
- Defect কলামে `—` (ড্যাশ) থাকলে `0` ধরা হয়।
- সন্দেহজনক মান হলুদে, অবৈধ সংখ্যা লালে, ডুপ্লিকেট Job No হলুদ সতর্কতায় দেখায়। QC Pass + Defect ≠ Checked হলে সতর্কতা (মান নিজে বদলায় না)।

## ৯. Google Sheet-এর কলাম
`Report Date | Import Timestamp | Job No | Buyer Name | Customer Name | Order Quantity | Checked Quantity | QC Pass Quantity | Defect Quantity | Imported By | Source File | Source Page` **+ দুটি টেকনিক্যাল কলাম** `Record ID | Submission ID` (নিরাপদ edit/delete ও ডুপ্লিকেট-প্রতিরোধের জন্য — মুছবেন না)।

## ১০. ভূমিকা ও অনুমতি
| | Admin | User |
|---|---|---|
| Import / OCR / Save | ✅ | ✅ |
| All Reports | সব রেকর্ড | শুধু নিজের import করা রেকর্ড |
| Record edit/delete | ✅ | ❌ |
| Import History | সব | শুধু নিজের |
| Users, Clear All | ✅ | ❌ |

Admin = `ADMIN_USERNAME` + `ADMIN_PASSWORD_HASH`। বাকি ইউজার Settings থেকে তৈরি হয় (`_Users` ট্যাবে bcrypt hash)। রোল সবসময় সার্ভারে যাচাই হয়; কুকি `HttpOnly`, `SameSite=Lax`, 12 ঘণ্টা মেয়াদ। ইউজার নিষ্ক্রিয়/রোল বদল সর্বোচ্চ ৬০ সেকেন্ডে কার্যকর হয় (cache)।

## ১১. API
`POST /api/auth/login|logout`, `GET /api/auth/me`, `POST /api/uploads/create|complete`, `POST /api/extract`, `GET /api/extract/status`, `POST /api/save`, `GET /api/sections`, `GET|PUT|DELETE /api/records`, `GET /api/history`, `POST /api/clear-all`, `GET|POST|PATCH|DELETE /api/users`।
Vercel Hobby প্ল্যানে ১২টি function সীমা থাকায় `auth` ও `uploads` এক ফাইলে রাখা হয়েছে এবং `vercel.json` rewrite দিয়ে ঠিক URL চালু রাখা হয়েছে।

**ব্যাচ প্রসেসিং:** ব্রাউজার প্রতিটি ফাইল আলাদাভাবে (১) signed URL নেয়, (২) সরাসরি স্টোরেজে আপলোড করে, (৩) `/api/extract` কল করে। একসাথে `OCR_BATCH_SIZE` (ডিফল্ট ১) টি চলে, যাতে Gemini-তে একসঙ্গে বেশি অনুরোধ গিয়ে timeout না হয়। PDF chunk concurrency ৩ থেকে ২ করা হয়েছে। একটি ব্যর্থ হলে বাকিরা চলতে থাকে; ব্যর্থগুলো *Retry failed* দিয়ে আবার চলে (আপলোড হয়ে থাকলে আবার আপলোড হয় না)। আলাদা background-job কিউ নেই — ব্রাউজার ট্যাব খোলা থাকতে হবে।

## ১২. বাস্তব সীমাবদ্ধতা (দাবি করা হচ্ছে না যে "আনলিমিটেড")
- ডিফল্ট: প্রতি import-এ সর্বোচ্চ `MAX_FILES_PER_IMPORT=100` ফাইল, প্রতি ফাইল `MAX_FILE_MB=20` MB, PDF `MAX_PDF_PAGES=40` পৃষ্ঠা (সব env দিয়ে বদলানো যায়)।
- Vercel function সময়সীমা (Hobby: 60 সেকেন্ড), Gemini API-র rate limit/কোটা, Google Sheets API-র প্রতি মিনিটের কোটা — এগুলোর বাইরে যাওয়া যাবে না। ৪৫ সেকেন্ডের OCR timeout দীর্ঘ অনুরোধকে আগেই থামায়; এটি দীর্ঘ PDF-কে background job-এ রূপান্তর করে না।
- বড় PDF `PDF_PAGES_PER_CALL` পৃষ্ঠার টুকরোয় ভেঙে Gemini-তে পাঠানো হয়; প্রতিটি রো-এর পৃষ্ঠা নম্বর রেকর্ড হয়।
- ক্যামেরা (লাইভ প্রিভিউ) শুধু HTTPS বা localhost-এ কাজ করে।
- Record edit/delete/clear-all শিটের সারি নম্বরে কাজ করে; একসাথে দুজন admin এডিট করলে শেষ লেখাই টিকবে।
- নতুন ট্যাবে ফরম্যাট (তারিখ `dd/mm/yy`, Job No টেক্সট) অ্যাপ নিজে সেট করে; আগে থেকে হাতে বানানো ট্যাবে ফরম্যাট নিজে ঠিক করতে হতে পারে।
- Login-এ rate-limit নেই (শুধু ধীর-করা ব্যর্থ প্রতিক্রিয়া); শক্ত পাসওয়ার্ড ব্যবহার করুন।

## ১৩. টেস্ট চেকলিস্ট (ডিপ্লয়ের পর নিজে চালান)
1. Admin ও User লগইন  2. ১৫টি সেকশন লেবেল ("Narrow PCS" বানানসহ)  3. ক্যালেন্ডার ও `DD/MM/YY`  4. রিপোর্ট ডেট ও Import Timestamp আলাদা  5. একই দিনে একাধিক import ও ভিন্ন তারিখের import — শিটে append অর্ডার  6. ১৫+ ছবি আপলোড  7. একাধিক ক্যামেরা ছবি, Retake  8. গ্যালারি/PDF (একাধিক পৃষ্ঠা)  9. ব্যর্থ ছবি Retry  10. Ditto  11. ডুপ্লিকেট Job No সতর্কতা  12. সেকশন-ভিত্তিক রাউটিং  13. History → রেকর্ড খোলা  14. CSV export  15. Clear All (শুধু admin, `CLEAR ALL` টাইপ)  16. মোবাইল লেআউট  17. `npm run build`

## ১৪. ফোল্ডার
```
api/            Vercel functions (+ _lib: sheets, gemini, storage, auth)
src/components  DatePicker, CameraModal, ReviewTable, SearchableSelect, ui
src/pages       Import, Reports, History, Settings, Login
src/layouts     Layout (sidebar)   src/hooks  useApp   src/services  api
src/utils       date, ocr, csv, image   src/styles  index.css
```
