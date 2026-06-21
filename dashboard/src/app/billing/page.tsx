'use client';

import React, { useState } from 'react';
import { CreditCard, Check, Zap, Star, Shield, ArrowLeft } from 'lucide-react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function BillingPage() {
  const router = useRouter();
  const [loadingTier, setLoadingTier] = useState<string | null>(null);

  const handleSubscribe = async (tier: string) => {
    setLoadingTier(tier);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ tier })
      });
      const data = await res.json();
      if (res.ok) {
        alert(data.message);
        router.push(data.redirectUrl || '/dashboard');
      } else {
        alert(data.error);
      }
    } catch (e) {
      alert("Xatolik yuz berdi");
    } finally {
      setLoadingTier(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-slate-100 font-sans">
      <header className="border-b border-white/5 bg-[#18181b] p-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/dashboard" className="text-white/50 hover:text-white transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <h1 className="text-xl font-bold tracking-tight text-white">To'lov va Ta'riflar</h1>
        </div>
      </header>

      <main className="max-w-[1200px] mx-auto py-16 px-6">
        <div className="text-center mb-16">
          <h2 className="text-4xl md:text-5xl font-light tracking-tight mb-4 text-white">Sizning biznesingiz uchun mos <br /> tarifni tanlang</h2>
          <p className="text-white/50 text-lg">AI Sales Pilot orqali savdolaringizni yangi darajaga olib chiqing</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Starter */}
          <div className="bg-[#18181b] border border-white/10 rounded-3xl p-8 flex flex-col relative overflow-hidden">
            <h3 className="text-xl font-bold text-white mb-2">Starter</h3>
            <p className="text-white/40 text-sm mb-6 h-10">Kichik bizneslar va yakka tartibdagi sotuvchilar uchun</p>
            <div className="mb-6">
              <span className="text-4xl font-bold text-white">199,000</span>
              <span className="text-white/40 text-sm"> UZS / oy</span>
            </div>
            <ul className="space-y-4 mb-8 flex-1">
              {['5 ta gacha xodim', 'Oylik 1000 ta qo\'ng\'iroq tahlili', 'Asosiy AI xulosalari', '1 haftalik saqlash muddati'].map((f, i) => (
                <li key={i} className="flex items-start gap-3 text-sm text-white/70">
                  <Check className="w-5 h-5 text-emerald-500 shrink-0" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <button 
              onClick={() => handleSubscribe('STARTER')}
              disabled={loadingTier !== null}
              className="w-full h-12 rounded-xl bg-white/5 hover:bg-white/10 text-white font-medium transition-colors border border-white/10"
            >
              {loadingTier === 'STARTER' ? 'Kuting...' : 'Tanlash'}
            </button>
          </div>

          {/* Pro */}
          <div className="bg-gradient-to-b from-[#1e2a4a] to-[#18181b] border border-blue-500/30 rounded-3xl p-8 flex flex-col relative overflow-hidden transform md:-translate-y-4 shadow-2xl shadow-blue-500/10">
            <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-blue-400 to-emerald-400" />
            <div className="absolute top-4 right-4 bg-blue-500/20 text-blue-400 text-[10px] uppercase tracking-widest font-bold px-3 py-1 rounded-full">
              Eng Mashhur
            </div>
            <h3 className="text-xl font-bold text-white mb-2 flex items-center gap-2">
              <Zap className="w-5 h-5 text-blue-400" /> Pro
            </h3>
            <p className="text-white/40 text-sm mb-6 h-10">Rivojlanayotgan savdo bo'limlari uchun</p>
            <div className="mb-6">
              <span className="text-4xl font-bold text-white">499,000</span>
              <span className="text-white/40 text-sm"> UZS / oy</span>
            </div>
            <ul className="space-y-4 mb-8 flex-1">
              {['20 ta gacha xodim', 'Oylik 5000 ta qo\'ng\'iroq tahlili', 'Kengaytirilgan AI reytingi', 'Oylik hisobotlar', 'Zadarma WebRTC dialer', '1 oylik saqlash muddati'].map((f, i) => (
                <li key={i} className="flex items-start gap-3 text-sm text-white/70">
                  <Check className="w-5 h-5 text-blue-400 shrink-0" />
                  <span className="text-white/90">{f}</span>
                </li>
              ))}
            </ul>
            <button 
              onClick={() => handleSubscribe('PRO')}
              disabled={loadingTier !== null}
              className="w-full h-12 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold transition-colors shadow-lg shadow-blue-500/20"
            >
              {loadingTier === 'PRO' ? 'Kuting...' : 'Pro ga o\'tish'}
            </button>
          </div>

          {/* Enterprise */}
          <div className="bg-[#18181b] border border-white/10 rounded-3xl p-8 flex flex-col relative overflow-hidden">
            <h3 className="text-xl font-bold text-white mb-2 flex items-center gap-2">
              <Shield className="w-5 h-5 text-rose-500" /> Enterprise
            </h3>
            <p className="text-white/40 text-sm mb-6 h-10">Katta kompaniyalar va Call-markazlar uchun</p>
            <div className="mb-6">
              <span className="text-4xl font-bold text-white">Shartnoma</span>
              <span className="text-white/40 text-sm"> asosida</span>
            </div>
            <ul className="space-y-4 mb-8 flex-1">
              {['Cheklanmagan xodimlar', 'Cheklanmagan audio tahlil', 'Shaxsiy AI modellar', 'API orqali ulanish', '1 yillik ma\'lumotlar', 'Shaxsiy menejer'].map((f, i) => (
                <li key={i} className="flex items-start gap-3 text-sm text-white/70">
                  <Check className="w-5 h-5 text-rose-500 shrink-0" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <button 
              onClick={() => handleSubscribe('ENTERPRISE')}
              disabled={loadingTier !== null}
              className="w-full h-12 rounded-xl bg-white/5 hover:bg-white/10 text-white font-medium transition-colors border border-white/10"
            >
              {loadingTier === 'ENTERPRISE' ? 'Kuting...' : 'Bog\'lanish'}
            </button>
          </div>
        </div>

        <div className="mt-16 flex items-center justify-center gap-8 opacity-50 grayscale">
          {/* Mockup Payment Logos */}
          <div className="text-xl font-black italic tracking-tighter">Payme</div>
          <div className="text-xl font-bold tracking-tight text-blue-500">CLICK</div>
          <div className="text-xl font-bold tracking-tight text-orange-500">Uzum Pay</div>
        </div>
      </main>
    </div>
  );
}
