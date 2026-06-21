import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(request: NextRequest) {
  // CORS so'rovlarini (Preflight) aniqlash
  const response = NextResponse.next();

  // Barcha API so'rovlari uchun CORS sarlavhalarini qo'shish
  if (request.nextUrl.pathname.startsWith('/api')) {
    response.headers.set('Access-Control-Allow-Origin', '*');
    response.headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS, PATCH');
    response.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept, X-Requested-With');
    
    // OPTIONS (Preflight) so'rovlariga tezda 200 OK qaytarish
    if (request.method === 'OPTIONS') {
      return new NextResponse(null, {
        status: 200,
        headers: response.headers,
      });
    }
  }

  return response;
}

// Middleware faqat /api yo'llarida ishlashi kerak (yoki hamma joyda)
export const config = {
  matcher: '/api/:path*',
};
