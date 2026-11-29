'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ArrowLeft, Save, Sliders, CheckCircle2, Clock, Users, Loader2 } from 'lucide-react';
import { AvailabilitySettings } from '@/types';

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<AvailabilitySettings | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState(false);

  // Form fields
  const [openingTime, setOpeningTime] = useState('10:00');
  const [closingTime, setClosingTime] = useState('21:00');
  const [interval, setInterval] = useState('60');
  const [duration, setDuration] = useState('30');
  const [capacity, setCapacity] = useState('1');

  useEffect(() => {
    async function loadSettings() {
      try {
        setIsLoading(true);
        const res = await fetch('/api/settings');
        const data = await res.json();
        if (data.success && data.settings) {
          setSettings(data.settings);
          setOpeningTime(data.settings.opening_time || '10:00');
          setClosingTime(data.settings.closing_time || '21:00');
          setInterval(String(data.settings.slot_interval_minutes || 60));
          setDuration(String(data.settings.appointment_duration_minutes || 30));
          setCapacity(String(data.settings.default_capacity || 1));
        }
      } catch (e) {
        console.error('Failed to load settings', e);
      } finally {
        setIsLoading(false);
      }
    }
    loadSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSaving(true);
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          opening_time: openingTime,
          closing_time: closingTime,
          slot_interval_minutes: Number(interval),
          appointment_duration_minutes: Number(duration),
          default_capacity: Number(capacity),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setSuccessMessage(true);
        setTimeout(() => setSuccessMessage(false), 3000);
      }
    } catch (e) {
      console.error('Save settings failed', e);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 pb-10">
      {/* Top Header */}
      <header className="px-5 pt-6 pb-4 bg-white border-b border-purple-100 sticky top-0 z-30 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/more"
            className="w-8 h-8 rounded-xl bg-purple-50 text-brand-700 flex items-center justify-center"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-base font-black text-brand-900 leading-tight">Salon Operating Settings</h1>
            <p className="text-[11px] text-gray-500">Working Hours & Capacity Rules</p>
          </div>
        </div>
      </header>

      <div className="px-5 pt-4 space-y-4">
        {successMessage && (
          <div className="p-3 bg-green-50 border border-green-200 rounded-xl text-xs text-green-700 font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-green-600" />
            <span>Salon settings updated successfully!</span>
          </div>
        )}

        {isLoading ? (
          <div className="py-16 flex items-center justify-center text-brand-600">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        ) : (
          <form
            onSubmit={handleSave}
            className="bg-white border border-purple-100 rounded-3xl p-5 shadow-sm space-y-4"
          >
            <div className="space-y-4 text-xs">
              <div>
                <h3 className="font-bold text-sm text-brand-900 flex items-center gap-1.5 mb-1">
                  <Clock className="w-4 h-4 text-brand-600" />
                  Daily Operating Hours
                </h3>
                <p className="text-gray-500 text-[11px] mb-3">
                  Controls the automated slot generation window for Today and Tomorrow.
                </p>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Opening Time</label>
                    <input
                      type="time"
                      value={openingTime}
                      onChange={(e) => setOpeningTime(e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-purple-50/50 border border-purple-200 rounded-xl text-gray-900 font-bold"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Closing Time</label>
                    <input
                      type="time"
                      value={closingTime}
                      onChange={(e) => setClosingTime(e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-purple-50/50 border border-purple-200 rounded-xl text-gray-900 font-bold"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-purple-50">
                <h3 className="font-bold text-sm text-brand-900 flex items-center gap-1.5 mb-1">
                  <Sliders className="w-4 h-4 text-brand-600" />
                  Slot & Interval Defaults
                </h3>
                <p className="text-gray-500 text-[11px] mb-3">
                  Configures time increments between slots and default customer capacity per slot.
                </p>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Interval (Mins)</label>
                    <select
                      value={interval}
                      onChange={(e) => setInterval(e.target.value)}
                      className="w-full px-3 py-2 bg-purple-50/50 border border-purple-200 rounded-xl text-gray-900"
                    >
                      <option value="30">30 minutes</option>
                      <option value="45">45 minutes</option>
                      <option value="60">60 minutes</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Default Capacity</label>
                    <input
                      type="number"
                      min="1"
                      max="10"
                      value={capacity}
                      onChange={(e) => setCapacity(e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-purple-50/50 border border-purple-200 rounded-xl text-gray-900 font-bold"
                    />
                  </div>
                </div>
              </div>

              <div className="p-3 bg-purple-50/60 rounded-xl border border-purple-100 text-[11px] text-gray-600">
                <strong>Timezone Notice:</strong> All operating hours are strictly calculated in{' '}
                <span className="font-mono text-brand-800">Asia/Kolkata (IST)</span>.
              </div>
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="w-full py-3.5 bg-brand-600 hover:bg-brand-700 active:scale-95 text-white font-bold text-xs rounded-xl shadow-soft flex items-center justify-center gap-2 transition-all disabled:opacity-50"
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Save Salon Settings</span>
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
