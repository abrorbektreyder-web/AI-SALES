import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET as string;

function getUser(req: NextRequest) {
  const auth = req.headers.get('Authorization');
  if (!auth) return null;
  try {
    return jwt.verify(auth.replace('Bearer ', ''), JWT_SECRET) as { userId: string; role: string };
  } catch { return null; }
}

// GET /api/organization — Tashkilot sozlamalarini olish
export async function GET(req: NextRequest) {
  try {
    const user = getUser(req);
    if (!user || user.role !== 'ROP') {
      return NextResponse.json({ error: 'Ruxsat yo\'q' }, { status: 403 });
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: user.userId },
      include: { organization: true }
    });

    if (!dbUser) {
      return NextResponse.json({ error: 'Foydalanuvchi topilmadi' }, { status: 404 });
    }

    return NextResponse.json({ 
      success: true, 
      organization: dbUser.organization,
      userSipExtension: dbUser.sipExtension
    });
  } catch (error: any) {
    console.error('Organization GET Error:', error);
    return NextResponse.json({ error: error.message || 'Server xatosi' }, { status: 500 });
  }
}

// POST /api/organization — Tashkilot yaratish yoki yangilash
export async function POST(req: NextRequest) {
  const user = getUser(req);
  if (!user || user.role !== 'ROP') {
    return NextResponse.json({ error: 'Ruxsat yo\'q' }, { status: 403 });
  }

  const { zadarmApiKey, zadarmApiSecret, zadarmSipBase, name, userSipExtension } = await req.json();

  const dbUser = await prisma.user.findUnique({
    where: { id: user.userId },
    include: { organization: true }
  });

  let org;
  if (dbUser?.organizationId) {
    // Update existing
    org = await prisma.organization.update({
      where: { id: dbUser.organizationId },
      data: {
        name: name || dbUser.organization?.name || 'Mening Tashkilotim',
        zadarmApiKey,
        zadarmApiSecret,
        zadarmSipBase,
      }
    });
    
    // Update user's sip extension
    if (userSipExtension !== undefined) {
      await prisma.user.update({
        where: { id: user.userId },
        data: { sipExtension: userSipExtension || null }
      });
    }
  } else {
    // Create new
    org = await prisma.organization.create({
      data: {
        name: name || 'Mening Tashkilotim',
        zadarmApiKey,
        zadarmApiSecret,
        zadarmSipBase,
        users: { connect: { id: user.userId } }
      }
    });
    
    await prisma.user.update({
      where: { id: user.userId },
      data: { 
        organizationId: org.id,
        sipExtension: userSipExtension || null
      }
    });
  }

  return NextResponse.json({ success: true, organization: org, userSipExtension });
}
