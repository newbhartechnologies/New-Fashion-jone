'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Scissors,
  Plus,
  ArrowLeft,
  Clock,
  Sparkles,
  CheckCircle2,
  XCircle,
  Edit2,
  Trash2,
  Loader2,
  Save,
} from 'lucide-react';
import { Service } from '@/types';

export default function AdminServicesPage() {
  const [services, setServices] = useState<Service[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);

  // Form inputs
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formPrice, setFormPrice] = useState('250');
  const [formDuration, setFormDuration] = useState('30');
  const [formIsActive, setFormIsActive] = useState(true);

  const loadServices = async () => {
    try {
      setIsLoading(true);
      const res = await fetch('/api/services?all=true');
      const data = await res.json();
      if (data.success) {
        setServices(data.services || []);
      }
    } catch (e) {
      console.error('Failed to load services', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadServices();
  }, []);

  const handleOpenAdd = () => {
    setEditingService(null);
    setFormName('');
    setFormDesc('');
    setFormPrice('250');
    setFormDuration('30');
    setFormIsActive(true);
    setShowModal(true);
  };

  const handleOpenEdit = (s: Service) => {
    setEditingService(s);
    setFormName(s.name);
    setFormDesc(s.description || '');
    setFormPrice(String(s.price));
    setFormDuration(String(s.duration_minutes));
    setFormIsActive(s.is_active);
    setShowModal(true);
  };

  const handleToggleActive = async (s: Service) => {
    try {
      await fetch('/api/services', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: s.id, is_active: !s.is_active }),
      });
      await loadServices();
    } catch (e) {
      console.error('Failed to toggle status', e);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formPrice || !formDuration) return;

    try {
      setIsSaving(true);
      const method = editingService ? 'PUT' : 'POST';
      const body: any = {
        name: formName.trim(),
        description: formDesc.trim(),
        price: Number(formPrice),
        duration_minutes: Number(formDuration),
        is_active: formIsActive,
      };
      if (editingService) {
        body.id = editingService.id;
      }

      const res = await fetch('/api/services', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await res.json();
      if (data.success) {
        setShowModal(false);
        await loadServices();
      }
    } catch (e) {
      console.error('Save failed', e);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 pb-10">
      {/* Top Header */}
      <header className="px-5 pt-6 pb-4 bg-white border-b border-brand-100 sticky top-0 z-30 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/more"
            className="w-8 h-8 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-base font-black text-brand-900 leading-tight">Service Catalog</h1>
            <p className="text-[11px] text-gray-500">Configure salon treatments, pricing & timing</p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="py-1.5 px-3 bg-brand-600 hover:bg-brand-700 active:scale-95 text-white font-bold text-xs rounded-xl shadow-soft flex items-center gap-1 transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>Add Service</span>
        </button>
      </header>

      <div className="grid gap-3 px-5 pt-4 lg:grid-cols-2">
        {isLoading ? (
          <div className="col-span-full flex items-center justify-center py-16 text-brand-600">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        ) : services.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-brand-100 bg-white p-8 text-center text-xs text-gray-500 shadow-sm">
            No services found. Click <strong>Add Service</strong> to add one.
          </div>
        ) : (
          services.map((service) => (
            <div
              key={service.id}
              className={`flex min-w-0 flex-col justify-between space-y-3 rounded-2xl border bg-white p-4 shadow-sm transition-colors ${
                service.is_active ? 'border-brand-100' : 'border-gray-200 opacity-60'
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-start gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      service.is_active ? 'bg-brand-50 text-brand-600' : 'bg-gray-100 text-gray-400'
                    }`}
                  >
                    <Scissors className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-sm text-brand-900">{service.name}</h3>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.2 rounded-md ${
                          service.is_active
                            ? 'bg-green-50 text-green-700 border border-green-200'
                            : 'bg-gray-100 text-gray-500'
                        }`}
                      >
                        {service.is_active ? 'Active' : 'Disabled'}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">{service.description}</p>
                    <div className="flex items-center gap-3 mt-2 text-xs font-semibold text-gray-600">
                      <span className="flex items-center gap-1 text-gray-500">
                        <Clock className="w-3.5 h-3.5 text-brand-500" />
                        {service.duration_minutes} mins
                      </span>
                      <span>•</span>
                      <span className="text-brand-900 font-extrabold text-sm">₹{service.price}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 border-t border-brand-50 flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => handleToggleActive(service)}
                  className={`py-1.5 px-3 rounded-xl font-bold flex items-center gap-1.5 transition-all ${
                    service.is_active
                      ? 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                      : 'bg-green-50 hover:bg-green-100 text-green-700'
                  }`}
                >
                  {service.is_active ? <XCircle className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>{service.is_active ? 'Disable' : 'Enable'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenEdit(service)}
                  className="py-1.5 px-3 bg-brand-50 hover:bg-brand-100 active:scale-95 text-brand-700 font-bold rounded-xl flex items-center gap-1 transition-all"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit Details</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* ADD / EDIT MODAL */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-brand-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 animate-fadeIn">
          <form
            onSubmit={handleSave}
            className="admin-dialog-panel w-full max-w-lg space-y-4 rounded-2xl bg-white p-5 shadow-elevated sm:p-6"
          >
            <div className="flex items-center justify-between pb-2 border-b border-brand-50">
              <h3 className="font-black text-base text-brand-900">
                {editingService ? 'Edit Service' : 'Add New Service'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-500"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Service Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Hair Cut & Wash"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full px-3 py-2 bg-brand-50/50 border border-brand-200 rounded-xl text-gray-900"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Description</label>
                <input
                  type="text"
                  placeholder="Short description of the treatment"
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  className="w-full px-3 py-2 bg-brand-50/50 border border-brand-200 rounded-xl text-gray-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Price (₹)</label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                    className="w-full px-3 py-2 bg-brand-50/50 border border-brand-200 rounded-xl text-gray-900 font-bold"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Duration (Mins)</label>
                  <input
                    type="number"
                    required
                    min="5"
                    step="5"
                    value={formDuration}
                    onChange={(e) => setFormDuration(e.target.value)}
                    className="w-full px-3 py-2 bg-brand-50/50 border border-brand-200 rounded-xl text-gray-900"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="isActiveToggle"
                  checked={formIsActive}
                  onChange={(e) => setFormIsActive(e.target.checked)}
                  className="w-4 h-4 text-brand-600 rounded"
                />
                <label htmlFor="isActiveToggle" className="font-semibold text-gray-700 cursor-pointer">
                  Service is Active & Bookable by Customers
                </label>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="w-full py-3.5 bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs rounded-xl shadow-soft flex items-center justify-center gap-1.5 transition-all active:scale-95 disabled:opacity-50"
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>{editingService ? 'Update Service' : 'Save Service'}</span>
                </>
              )}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
