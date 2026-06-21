# AI SALES PILOT - Vazifalar Ro'yxati (Task Tracker)

Ushbu hujjat loyihadagi barcha ishlarning amaliy ro'yxati (Checklist) hisoblanadi. Ish jarayonida qaysi vazifa bajarilganligini quyidagi belgilar yordamida kuzatib boramiz:

* `\[ ]` Bajarilmagan vazifa (Kutishda)
* `\[/]` Bajarilmoqda (Jarayonda)
* `\[x]` Bajarildi (Yakunlandi)

\---

## 1\. Xavfsizlik va Ma'lumotlarni Himoyalash (Kritik)

* `\[ ]` `PAROLLAR` papkasini butunlay o'chirib tashlash.
* `\[ ]` Barcha eski bazadagi parollarni (Supabase DB, JWT, Groq API, Zadarma) o'zgartirish (Secret Rotation).
* `\[ ]` `dashboard/.env` va `ai-engine/.env` fayllaridan kalitlarni o'chirib, toza `.env.example` yaratish.
* `\[ ]` JWT Secret kalitini kuchli 64 belgili shifrga almashtirish va loyihaga ulab chiqish.

## 2\. Arxitektura va Asinxron Tahlil (Backend)

* `\[ ]` Alohida VPS Server (yoki Background Worker xizmati) yaratish va AI tahlil logikasini (Whisper + Llama) o'sha yerga ko'chirish.
* `\[ ]` `/api/upload/audio` marshrutini o'zgartirish: Audio kelganda bazaga faqat `status: "PENDING"` deb yozish.
* `\[ ]` Background Worker orqali audioni tahlil qilish va tugagach `status: "COMPLETED"` ga o'zgartirish.
* `\[ ]` Tahlil yakunlangach, ROP Dashboard va Agent ilovasiga WebSocket/Push yuborishni ishonchli qilish.

## 3\. Ma'lumotlar Bazasi va Multi-Tenancy (B2B SaaS)

* `\[ ]` Prisma sxemasiga `Company` jadvalini qo'shish va migratsiya qilish.
* `\[ ]` Barcha mavjud modellarni (`User`, `CallRecord`, `SipCredentials`) `companyId` bilan bog'lash.
* `\[ ]` Har bir API so'rovga RLS (Row Level Security) mantiqini qo'llash (Agent/ROP faqat o'z firmasini ko'radi).
* `\[ ]` Firma ro'yxatdan o'tishi uchun `/register` API va UI yaratish.

## 4\. Mobil Ilova va WebRTC

* `\[ ]` `react-native-webrtc` ishlashi uchun `eas.json` faylini to'g'rilash va Android APK/AAB build olish.
* `\[ ]` Mobil ilovaga *Foreground Service* xizmatini ulash (Orqa fonda suhbat uzilmasligi uchun).
* `\[ ]` ROP kiritgan Zadarma SIP ma'lumotlarini Agent ilovasiga API orqali uzatish va ulanish.

## 5\. ROP Dashboard (Browser Dialer \& Billing)

* `\[ ]` Dashboard ichiga "Telefon Klaviaturasi" (Browser Dialer UI) yasash.
* `\[ ]` `sip.js` yordamida brauzerdan kompyuter mikrofoni bilan Zadarma orqali qo'ng'iroq qilishni ulash.
* `\[ ]` Zadarma Webhook (`/api/webhook/zadarma`) yaratish: Suhbat tugagach server avtomat yozuvni tortib olishi uchun.
* `\[ ]` Obuna tizimi: `Starter`, `Pro`, `Enterprise` tariflari uchun Payme yoki Click orqali to'lov integratsiyasi.

## 6\. Yakuniy Testlash (Verification)

* `\[ ]` Xavfsizlik bo'yicha yakuniy audit o'tkazish.
* `\[ ]` 15+ daqiqalik suhbatlarni AI Engine qotib qolmasdan tahlil qilishini testdan o'tkazish.
* `\[ ]` To'liq zanjir (Qo'ng'iroq -> Audio yozish -> AI Tahlil -> Dashboard va Mobil Push xabar) ning uzluksiz ishlashini sinash.

