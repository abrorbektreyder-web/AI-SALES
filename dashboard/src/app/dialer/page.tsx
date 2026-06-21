'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Phone, PhoneOff, Mic, MicOff, Delete, User, ArrowLeft } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { webSipClient } from '@/lib/sipClient';
import Link from 'next/link';

export default function DialerPage() {
  const router = useRouter();
  const [number, setNumber] = useState('');
  const [callState, setCallState] = useState<'IDLE' | 'CALLING' | 'CONNECTED'>('IDLE');
  const [timer, setTimer] = useState(0);
  const [muted, setMuted] = useState(false);
  const [statusText, setStatusText] = useState('Ulanish kutilmoqda...');
  
  const audioRef = useRef<HTMLAudioElement>(null);
  const timerInterval = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    // Initialize SIP client on mount
    const initSip = async () => {
      try {
        const token = localStorage.getItem('token');
        if (!token) {
          router.push('/login');
          return;
        }

        const res = await fetch('/api/auth/me', {
          headers: { Authorization: `Bearer ${token}` }
        });
        const data = await res.json();
        
        if (!data.user?.zadarmSipBase || !data.user?.sipExtension || !data.user?.sipPassword) {
          setStatusText('SIP parollari yo\'q (Mock rejimda ishlaydi)');
        }

        const sipUsername = data.user?.zadarmSipBase ? `${data.user.zadarmSipBase}-${data.user.sipExtension}` : 'mock';
        const sipPassword = data.user?.sipPassword || 'mock';

        if (audioRef.current) {
          await webSipClient.initialize(
            sipUsername,
            sipPassword,
            audioRef.current,
            () => {
              // On End
              setCallState('IDLE');
              clearInterval(timerInterval.current!);
              setTimer(0);
            },
            () => {
              // On Answer
              setCallState('CONNECTED');
              timerInterval.current = setInterval(() => setTimer(t => t + 1), 1000);
            }
          );
          setStatusText('Qo\'ng\'iroq qilishga tayyor');
        }
      } catch (err) {
        console.error("Init SIP Error:", err);
        setStatusText("Xatolik yuz berdi");
      }
    };
    initSip();

    return () => {
      webSipClient.hangup();
      if (timerInterval.current) clearInterval(timerInterval.current);
    };
  }, [router]);

  const handleDial = async () => {
    if (!number) return;
    try {
      // Browser mikrofoniga ruxsat so'rash
      await navigator.mediaDevices.getUserMedia({ audio: true });
      
      setCallState('CALLING');
      setStatusText(`Qo'ng'iroq qilinmoqda: ${number}`);
      await webSipClient.makeCall(number);
    } catch (error) {
      console.error("Call error:", error);
      alert("Mikrofonga ruxsat berilmagan yoki SIP xatosi.");
      setCallState('IDLE');
    }
  };

  const handleHangup = () => {
    webSipClient.hangup();
    setCallState('IDLE');
    if (timerInterval.current) clearInterval(timerInterval.current);
    setTimer(0);
    setStatusText('Qo\'ng\'iroq yakunlandi');
    setTimeout(() => setStatusText('Qo\'ng\'iroq qilishga tayyor'), 2000);
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-slate-100 flex flex-col font-sans">
      <audio ref={audioRef} style={{ display: 'none' }} />

      {/* Header */}
      <header className="border-b border-white/5 bg-[#18181b] p-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button onClick={() => router.back()} className="text-white/50 hover:text-white transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-xl font-bold tracking-tight text-white">Web Dialer</h1>
        </div>
        <div className="text-xs text-white/40">{statusText}</div>
      </header>

      {/* Dialer UI */}
      <main className="flex-1 flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-sm bg-[#18181b] border border-white/5 rounded-[32px] p-8 shadow-2xl flex flex-col items-center relative overflow-hidden">
          
          {/* Status Bar */}
          <div className="mb-8 text-center h-16 flex flex-col justify-center">
            {callState === 'IDLE' ? (
              <input
                type="text"
                value={number}
                readOnly
                className="bg-transparent text-center text-4xl font-light text-white outline-none w-full tracking-widest placeholder:text-white/20"
                placeholder="Raqam"
              />
            ) : (
              <>
                <div className="text-lg font-medium text-white/90 mb-1">{number}</div>
                <div className={`text-sm font-bold ${callState === 'CONNECTED' ? 'text-emerald-500' : 'text-blue-400 animate-pulse'}`}>
                  {callState === 'CONNECTED' ? formatTime(timer) : 'Chaqirilmoqda...'}
                </div>
              </>
            )}
          </div>

          {/* Numpad */}
          <div className={`grid grid-cols-3 gap-4 mb-8 transition-opacity duration-300 ${callState !== 'IDLE' ? 'opacity-20 pointer-events-none' : 'opacity-100'}`}>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, '*', 0, '#'].map((btn) => (
              <button
                key={btn}
                onClick={() => setNumber(prev => prev + btn)}
                className="w-16 h-16 rounded-full bg-white/5 hover:bg-white/10 active:bg-white/20 text-2xl font-light text-white flex items-center justify-center transition-colors"
              >
                {btn}
              </button>
            ))}
          </div>

          {/* Controls */}
          <div className="flex items-center gap-6">
            {callState === 'IDLE' ? (
              <>
                <div className="w-12" /> {/* Spacer */}
                <button
                  onClick={handleDial}
                  className="w-16 h-16 rounded-full bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-white flex items-center justify-center shadow-lg shadow-emerald-500/20 transition-all"
                >
                  <Phone className="w-7 h-7 fill-current" />
                </button>
                <button
                  onClick={() => setNumber(prev => prev.slice(0, -1))}
                  className="w-12 h-12 rounded-full flex items-center justify-center text-white/40 hover:text-white/80 transition-colors"
                >
                  <Delete className="w-6 h-6" />
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => setMuted(!muted)}
                  className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors ${muted ? 'bg-white/20 text-white' : 'bg-white/5 text-white/70 hover:bg-white/10'}`}
                >
                  {muted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
                </button>
                <button
                  onClick={handleHangup}
                  className="w-16 h-16 rounded-full bg-rose-500 hover:bg-rose-400 active:scale-95 text-white flex items-center justify-center shadow-lg shadow-rose-500/20 transition-all"
                >
                  <PhoneOff className="w-7 h-7 fill-current" />
                </button>
                <button className="w-14 h-14 rounded-full bg-white/5 text-white/70 hover:bg-white/10 flex items-center justify-center transition-colors">
                  <User className="w-6 h-6" />
                </button>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
