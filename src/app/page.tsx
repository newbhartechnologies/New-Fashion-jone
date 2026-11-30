import Link from 'next/link';
import { Scissors, Sparkles, Clock, ShieldCheck, MapPin, Phone, ArrowRight, Star, Calendar } from 'lucide-react';
import { getServices } from '@/lib/storage';
import { getTwoAllowedDays } from '@/lib/timezone';

export const revalidate = 0; // Dynamic rendering

export default async function HomePage() {
  const services = await getServices().catch(() => null);
  const { today, tomorrow } = getTwoAllowedDays();

  return (
    <div className="flex flex-col flex-1 pb-10">
      {/* Top Salon Header */}
      <header className="px-5 pt-6 pb-4 flex items-center justify-between border-b border-purple-50">
        <div>
          <span className="text-xs uppercase tracking-widest font-semibold text-brand-600">Grooming & Style</span>
          <h1 className="text-2xl font-black text-brand-900 tracking-tight">New Fashion jone</h1>
        </div>
        <div className="flex items-center gap-1.5 px-2.5 py-1 bg-purple-50 text-brand-700 rounded-full text-xs font-semibold">
          <Star className="w-3.5 h-3.5 fill-brand-600 text-brand-600" />
          <span>4.9 (1.2k)</span>
        </div>
      </header>

      {/* Hero Banner Card */}
      <section className="px-5 pt-4">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-900 via-brand-700 to-brand-600 text-white p-6 shadow-elevated">
          {/* Subtle Decorative Pattern */}
          <div className="absolute -right-6 -bottom-6 w-36 h-36 bg-purple-400/20 rounded-full blur-2xl pointer-events-none" />
          <div className="absolute -left-6 -top-6 w-32 h-32 bg-purple-300/20 rounded-full blur-xl pointer-events-none" />

          <div className="relative z-10 flex flex-col items-start">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-white/15 backdrop-blur-md rounded-full text-xs font-medium tracking-wide text-purple-100 mb-3">
              <Sparkles className="w-3.5 h-3.5 text-yellow-300" />
              Instant Salon Appointments
            </span>

            <h2 className="text-2xl font-extrabold leading-tight text-white mb-2">
              Look Sharp.<br />Skip the Waiting Line.
            </h2>

            <p className="text-xs text-purple-100/90 leading-relaxed mb-5 max-w-[280px]">
              Book precision haircuts, beard trims, and revitalizing facials for <strong className="text-white">Today</strong> or <strong className="text-white">Tomorrow</strong> in under 60 seconds.
            </p>

            <Link
              href="/book"
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-white text-brand-700 font-bold text-sm rounded-xl shadow-lg active:scale-[0.98] transition-all hover:bg-purple-50"
            >
              <span>Book Your Appointment</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Two-Day Booking Notice Banner */}
      <section className="px-5 pt-4">
        <div className="bg-brand-50 border border-brand-200/60 rounded-xl p-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-brand-600 text-white flex items-center justify-center shrink-0">
            <Calendar className="w-5 h-5" />
          </div>
          <div className="text-xs">
            <p className="font-semibold text-brand-900">Book for Today & Tomorrow Only</p>
            <p className="text-gray-600">
              Live slots open for <span className="font-medium text-brand-700">{today.shortFormatted}</span> & <span className="font-medium text-brand-700">{tomorrow.shortFormatted}</span>
            </p>
          </div>
        </div>
      </section>

      {/* Services Section */}
      <section className="px-5 pt-6">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-base font-bold text-brand-900">Featured Services</h3>
          <span className="text-xs font-medium text-brand-600">Ready in 20-45 mins</span>
        </div>

        <div className="space-y-3">
          {services === null && <p className="text-sm text-gray-500">Services are temporarily unavailable.</p>}
          {services?.map((service) => (
            <div
              key={service.id}
              className="bg-white border border-purple-100 rounded-xl p-4 shadow-sm flex items-center justify-between hover:border-brand-300 transition-colors"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-purple-50 text-brand-600 flex items-center justify-center shrink-0 mt-0.5">
                  <Scissors className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-brand-900">{service.name}</h4>
                  <p className="text-xs text-gray-500 line-clamp-1 mt-0.5">{service.description}</p>
                  <div className="flex items-center gap-2 mt-2 text-xs font-semibold text-gray-600">
                    <span className="inline-flex items-center gap-1 text-gray-500">
                      <Clock className="w-3.5 h-3.5 text-brand-500" />
                      {service.duration_minutes} mins
                    </span>
                    <span className="text-brand-300">•</span>
                    <span className="text-brand-700 font-bold">₹{service.price}</span>
                  </div>
                </div>
              </div>

              <Link
                href={`/book?service=${service.id}`}
                className="shrink-0 px-3 py-1.5 bg-brand-50 text-brand-700 hover:bg-brand-600 hover:text-white rounded-lg text-xs font-bold transition-colors"
              >
                Select
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Value Badges */}
      <section className="px-5 pt-6">
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-white border border-purple-100 rounded-xl p-3.5 flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-green-50 text-green-600 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-brand-900">Sanitized Tools</p>
              <p className="text-[11px] text-gray-500">Sterilized for each guest</p>
            </div>
          </div>

          <div className="bg-white border border-purple-100 rounded-xl p-3.5 flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-purple-50 text-brand-600 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-brand-900">Zero Wait Time</p>
              <p className="text-[11px] text-gray-500">Guaranteed slot timing</p>
            </div>
          </div>
        </div>
      </section>

      {/* Location & Salon Info */}
      <section className="px-5 pt-6 mt-auto">
        <div className="bg-surface-bg rounded-xl border border-purple-100 p-4 space-y-2.5 text-xs text-gray-600">
          <div className="flex items-start gap-2.5">
            <MapPin className="w-4 h-4 text-brand-600 shrink-0 mt-0.5" />
            <span>N Station Rd, Agarpara, Panihati, West Bengal ,Kolkata - 700001</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Phone className="w-4 h-4 text-brand-600 shrink-0" />
            <a href="tel:+9182401998015" className="hover:text-brand-700 font-medium">
              +91 82401998015
            </a>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-purple-100 text-[11px] text-gray-500">
            <span>Daily Open: 10:00 AM – 09:00 PM</span>
            <Link href="/admin/login" className="text-brand-600 font-semibold hover:underline">
              Admin Login
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
