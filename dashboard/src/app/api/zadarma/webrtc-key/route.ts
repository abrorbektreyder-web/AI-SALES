import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { jwtVerify } from 'jose';
import { api as zadarmaApi } from 'zadarma';

export async function GET(req: NextRequest) {
  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const token = authHeader.split(' ')[1];
    const secret = new TextEncoder().encode(process.env.JWT_SECRET || 'super-secret-jwt-key');
    const { payload } = await jwtVerify(token, secret);
    
    if (!payload.userId) {
      return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.userId as string },
      include: { organization: true }
    });

    if (!user || !user.organization || !user.sipExtension || !user.organization.zadarmSipBase) {
      return NextResponse.json({ error: 'SIP sozlamalari yo\'q' }, { status: 400 });
    }

    const org = user.organization;
    if (!org.zadarmApiKey || !org.zadarmApiSecret) {
      return NextResponse.json({ error: 'Zadarma API kalitlari yo\'q' }, { status: 400 });
    }

    const sipFull = `${org.zadarmSipBase}-${user.sipExtension}`;

    const response: any = await zadarmaApi({
      api_method: '/v1/webrtc/get_key/',
      params: { sip: sipFull },
      http_method: 'GET',
      api_user_key: org.zadarmApiKey,
      api_secret_key: org.zadarmApiSecret
    });

    if (response.status === 'success') {
      return NextResponse.json({ 
        success: true, 
        key: response.key,
        sip: sipFull
      });
    } else {
      return NextResponse.json({ error: response.message || 'Zadarma xatosi' }, { status: 400 });
    }

  } catch (error: any) {
    console.error('WebRTC Key Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
