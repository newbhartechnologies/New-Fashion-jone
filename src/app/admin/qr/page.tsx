'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Download,
  Printer,
  Copy,
  Check,
  QrCode as QrIcon,
  Sparkles,
  ExternalLink,
} from 'lucide-react';

export default function AdminQRCodePage() {
  const [bookingUrl, setBookingUrl] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    // Generate URL based on current domain or origin
    const origin =
      typeof window !== 'undefined'
        ? window.location.origin
        : process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const targetUrl = `${origin}/book`;
    setBookingUrl(targetUrl);

    // Generate high resolution QR Code
    QRCode.toDataURL(targetUrl, {
      width: 600,
      margin: 2,
      color: {
        dark: '#1E3153', // Dark blue for scan contrast
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'H',
    })
      .then((url) => {
        setQrDataUrl(url);
      })
      .catch((err) => {
        console.error('Failed to generate QR', err);
      });
  }, []);

  const handleCopy = () => {
    if (bookingUrl) {
      navigator.clipboard.writeText(bookingUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownloadPNG = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `FashionZone-Salon-Booking-QR.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="flex flex-col flex-1 pb-10">
      {/* Top Header */}
      <header className="px-5 pt-6 pb-4 bg-white border-b border-brand-100 sticky top-0 z-30 flex items-center justify-between print:hidden">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/more"
            className="w-8 h-8 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-base font-black text-brand-900 leading-tight">Salon QR Code</h1>
            <p className="text-[11px] text-gray-500">Scan to Book at Reception</p>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-xl space-y-6 px-5 pt-4">
        {/* Printable Counter Stand Card */}
        <div
          id="qr-print-card"
          className="bg-white border-2 border-brand-200 rounded-3xl p-6 shadow-elevated text-center space-y-4 print:border-none print:shadow-none"
        >
          <div>
            <span className="text-[11px] uppercase tracking-widest font-extrabold text-brand-600 block">
              Welcome to
            </span>
            <h2 className="text-2xl font-black text-brand-900 tracking-tight">New Fashion jone</h2>
            <p className="text-xs text-gray-500 mt-0.5">Luxury Salon & Grooming</p>
          </div>

          {/* QR Code Canvas / Image */}
          <div className="relative mx-auto w-56 h-56 p-3 bg-white border border-brand-100 rounded-2xl shadow-soft flex items-center justify-center">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="New Fashion jone Booking QR Code"
                className="w-full h-full object-contain"
              />
            ) : (
              <div className="text-xs text-gray-400">Generating QR...</div>
            )}
          </div>

          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-brand-50 text-brand-700 rounded-full text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5 text-brand-600" />
              Scan with Smartphone Camera
            </span>
            <p className="text-[11px] text-gray-500 pt-1">
              Select treatment & pick an available slot in 45 seconds.
            </p>
          </div>

          <div className="pt-2 border-t border-brand-50 text-[11px] text-gray-400 font-mono break-all">
            {bookingUrl}
          </div>
        </div>

        {/* Action Controls for Admin */}
        <div className="space-y-3 print:hidden">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleDownloadPNG}
              className="py-3 px-4 bg-brand-600 hover:bg-brand-700 active:scale-95 text-white font-bold text-xs rounded-xl shadow-soft flex items-center justify-center gap-2 transition-all"
            >
              <Download className="w-4 h-4" />
              <span>Download PNG</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="py-3 px-4 bg-brand-50 hover:bg-brand-100 active:scale-95 text-brand-700 font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all border border-brand-200"
            >
              <Printer className="w-4 h-4" />
              <span>Print Poster</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="w-full py-3 px-4 bg-white hover:bg-gray-50 active:scale-95 text-gray-700 font-bold text-xs rounded-xl flex items-center justify-center gap-2 border border-brand-100 shadow-sm transition-all"
          >
            {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Booking URL Copied!' : 'Copy Direct Booking Link'}</span>
          </button>

          <Link
            href="/book"
            target="_blank"
            className="w-full py-2.5 text-brand-600 font-semibold text-xs flex items-center justify-center gap-1.5 hover:underline"
          >
            <span>Test Customer Booking Page</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
