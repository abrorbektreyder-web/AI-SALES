import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { jwtVerify } from "jose";

export async function POST(req: Request) {
  try {
    const authHeader = req.headers.get("authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const token = authHeader.split(" ")[1];
    const secret = new TextEncoder().encode(process.env.JWT_SECRET || 'super-secret-jwt-key');
    const { payload } = await jwtVerify(token, secret);

    if (payload.role !== "ROP") {
      return NextResponse.json({ error: "Faqat ROP tarifni o'zgartirishi mumkin" }, { status: 403 });
    }

    const { tier } = await req.json(); // "STARTER", "PRO", "ENTERPRISE"
    const validTiers = ["STARTER", "PRO", "ENTERPRISE"];
    if (!validTiers.includes(tier)) {
      return NextResponse.json({ error: "Invalid tier" }, { status: 400 });
    }

    // Bu yerda aslida Payme/Click orqali hisob (invoice) yaratilishi kerak.
    // Biz Mock (shablon) sifatida darhol bazada tarifni o'zgartiramiz.
    
    // ROP ning organizationId sini topish
    const user = await prisma.user.findUnique({
      where: { id: payload.userId as string }
    });

    if (user?.organizationId) {
      // Obuna muddatini 1 oyga cho'zish
      const expiresAt = new Date();
      expiresAt.setMonth(expiresAt.getMonth() + 1);

      await prisma.organization.update({
        where: { id: user.organizationId },
        data: {
          subscriptionTier: tier,
          subscriptionExpiresAt: expiresAt
        }
      });

      return NextResponse.json({ 
        success: true, 
        message: "To'lov muvaffaqiyatli amalga oshirildi! Tarif yangilandi.",
        redirectUrl: "/dashboard" // Aslida bu Click/Payme sahifasiga o'tadi
      });
    }

    return NextResponse.json({ error: "Tashkilot topilmadi" }, { status: 404 });
  } catch (error) {
    console.error("[Billing API Error]:", error);
    return NextResponse.json({ error: "Internal Error" }, { status: 500 });
  }
}
