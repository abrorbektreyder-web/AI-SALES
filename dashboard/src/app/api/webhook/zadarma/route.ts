import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";

// Zadarma Webhook Handler
export async function GET(req: NextRequest) {
  // Zadarma o'zining webhook URL to'g'ri ishlashini tekshirish uchun "zd_echo" yuboradi
  const { searchParams } = new URL(req.url);
  const echo = searchParams.get('zd_echo');

  if (echo) {
    return new NextResponse(echo, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }

  return NextResponse.json({ message: "Zadarma Webhook OK" });
}

export async function POST(req: NextRequest) {
  try {
    // Zadarma datani x-www-form-urlencoded sifatida yuboradi
    const bodyText = await req.text();
    const formData = new URLSearchParams(bodyText);

    const event = formData.get('event'); // NOTIFY_END yoki NOTIFY_RECORD

    if (event === 'NOTIFY_END') {
      const internal = formData.get('internal'); // Sotuvchining ATS raqami (masalan 100)
      const callerId = formData.get('caller_id');
      const calledDid = formData.get('called_did');
      const duration = formData.get('duration');
      const disposition = formData.get('disposition'); // "answered"

      console.log(`[Zadarma Webhook] Call Ended: Agent ${internal} talked for ${duration}s. Status: ${disposition}`);

      // Hozircha bu yerda faqat log qilamiz. Asosiy ish NOTIFY_RECORD da bo'ladi
      // Chunki MP3 faqat NOTIFY_RECORD da keladi.
      return NextResponse.json({ status: "ok" });
    }

    if (event === 'NOTIFY_RECORD') {
      const internal = formData.get('internal'); 
      const callIdString = formData.get('call_id_with_rec'); // Zadarma qongiroq ID
      const duration = parseInt(formData.get('duration') || '0', 10);
      const isRecorded = formData.get('is_recorded'); // 1
      const callRecordLink = formData.get('call_record_link'); // Yozuv MP3 havolasi

      if (isRecorded === '1' && callRecordLink && internal) {
        // Sotuvchini topamiz
        const user = await prisma.user.findFirst({
          where: { sipExtension: internal }
        });

        if (user) {
          // Baza uchun CallRecord yaratamiz
          const callRecord = await prisma.callRecord.create({
            data: {
              userId: user.id,
              customerPhone: formData.get('destination') || formData.get('caller_id') || 'Unknown',
              durationSec: duration,
              audioUrl: callRecordLink,
              status: "ANALYZING"
            }
          });

          // AI Engine ga avtomatik yuborish (Backgroundda)
          // Bunda zadarma linkini yuboramiz, u yuklab olib tahlil qiladi
          console.log(`[Zadarma Webhook] Saved call for user ${user.name}. Triggering AI Analysis...`);
          
          fetch(`${req.nextUrl.origin}/api/calls/analyze`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
              callId: callRecord.id,
              audioUrl: callRecordLink // AI ga to'g'ridan to'g'ri link beramiz
            })
          }).catch(e => console.error("Error triggering AI:", e));
        } else {
          console.log(`[Zadarma Webhook] User with extension ${internal} not found.`);
        }
      }

      return NextResponse.json({ status: "ok" });
    }

    return NextResponse.json({ status: "ignored" });
  } catch (error) {
    console.error("[Zadarma Webhook] Error processing webhook:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
