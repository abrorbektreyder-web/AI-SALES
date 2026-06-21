'use client';

import React, { useState, useEffect } from 'react';
import { ArrowLeft, PhoneCall } from 'lucide-react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function DialerPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let isMounted = true;

    const initWidget = async () => {
      try {
        const token = localStorage.getItem('token');
        if (!token) {
          router.push('/login');
          return;
        }

        // Zadarma API'dan WebRTC kalitni olish
        const res = await fetch('/api/zadarma/webrtc-key', {
          headers: { Authorization: `Bearer ${token}` }
        });
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || 'Zadarma ulanish xatosi');
        }

        if (isMounted) {
          // Scriptni DOM ga qo'shish
          const script = document.createElement('script');
          script.src = 'https://my.zadarma.com/webrtc/webrtc.js';
          script.async = true;
          
          script.onload = () => {
            // Skript yuklangandan so'ng Widgetni initsializatsiya qilish
            // @ts-ignore
            if (window.zadarmaWidgetFn) {
              // @ts-ignore
              window.zadarmaWidgetFn(data.key, data.sip, 'zadarma-widget-container', {
                lang: 'en'
              });
              setLoading(false);
            }
          };

          document.body.appendChild(script);
        }

      } catch (err: any) {
        if (isMounted) {
          setError(err.message);
          setLoading(false);
        }
      }
    };

    initWidget();

    return () => {
      isMounted = false;
      // Agar zadarma vidjeti tozalash imkonini bersa, uni shu yerda yopamiz
    };
  }, [router]);

  return (
    <div className="min-h-screen bg-[#09090b] text-slate-100 flex flex-col font-sans">
      {/* Header */}
      <header className="border-b border-white/5 bg-[#18181b] p-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/dashboard" className="text-white/50 hover:text-white transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
            <PhoneCall className="w-5 h-5 text-emerald-500" /> Web Dialer
          </h1>
        </div>
      </header>

      {/* Dialer UI */}
      <main className="flex-1 flex flex-col items-center justify-center p-6">
        
        {loading && !error && (
          <div className="flex flex-col items-center gap-4 text-white/50 animate-pulse">
            <div className="size-10 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
            <p>Zadarma xavfsiz tarmog'iga ulanmoqda...</p>
          </div>
        )}

        {error && (
          <div className="bg-rose-500/10 border border-rose-500/20 text-rose-400 p-6 rounded-2xl max-w-md text-center">
            <h3 className="font-bold text-lg mb-2">Ulanish xatosi</h3>
            <p className="text-sm opacity-80">{error}</p>
            <p className="text-xs mt-4 opacity-50">Iltimos, Settings bo'limidan Zadarma API kalitlarini to'g'ri kiritganingizni tekshiring.</p>
          </div>
        )}

        {/* Zadarma Widget Container */}
        <div 
          id="zadarma-widget-container" 
          className={`w-full max-w-sm min-h-[500px] transition-opacity duration-500 ${loading || error ? 'opacity-0 absolute -z-10' : 'opacity-100'}`}
          style={{
             background: 'transparent',
             borderRadius: '24px',
             overflow: 'hidden'
          }}
        />

      </main>
    </div>
  );
}
