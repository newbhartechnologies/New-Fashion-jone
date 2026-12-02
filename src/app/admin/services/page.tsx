'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  Plus,
  ArrowLeft,
  Clock,
  CheckCircle2,
  XCircle,
  Edit2,
  Trash2,
  Loader2,
  Save,
  X,
} from 'lucide-react';
import { Service } from '@/types';
import SalonPhoto, { salonPhotos, servicePhoto } from '@/components/SalonPhoto';
import { catalogueCategories, posterService, posterServices, serviceCategory } from '@/lib/service-catalogue';

export default function AdminServicesPage() {
  const [services, setServices] = useState<Service[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const editorDialog = useRef<HTMLDialogElement>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [listError, setListError] = useState('');
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [serviceToDelete, setServiceToDelete] = useState<Service | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const deletedServiceIds = useRef(new Set<string>());

  useEffect(() => {
    if (serviceToDelete && !deleteDialog.current?.open) deleteDialog.current?.showModal();
  }, [serviceToDelete]);

  useEffect(() => {
    const dialog = editorDialog.current;
    if (showModal && dialog && !dialog.open) dialog.showModal();
    if (!showModal && dialog?.open) dialog.close();
  }, [showModal]);

  async function handleDelete() {
    if (!serviceToDelete || isDeleting) return;
    const { id } = serviceToDelete;
    setIsDeleting(true);
    setDeleteError('');
    try {
      const response = await fetch('/api/services?' + new URLSearchParams({ id }), { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Could not delete this service.');
      deletedServiceIds.current.add(id);
      setServices(current => current.filter(service => service.id !== id));
      deleteDialog.current?.close();
      requestAnimationFrame(() => addButton.current?.focus());
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Could not delete this service.');
    } finally {
      setIsDeleting(false);
    }
  }

  // Form inputs
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formPrice, setFormPrice] = useState('');
  const [formDuration, setFormDuration] = useState('');
  const [formIsActive, setFormIsActive] = useState(true);
  const [formCategory, setFormCategory] = useState('');
  const [formPhoto, setFormPhoto] = useState('');

  const loadServices = async () => {
    try {
      setIsLoading(true);
      setListError('');
      const res = await fetch('/api/services?all=true');
      const data = await res.json();
      if (data.success) {
        const loaded: Service[] = data.services || [];
        setServices(loaded.filter(service => !deletedServiceIds.current.has(service.id)));
      } else throw new Error(data.error);
    } catch (e) {
      console.error('Failed to load services', e);
      setListError('Could not load the service list. Try again.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadServices();
  }, []);

  const handleOpenAdd = (entry?: typeof posterServices[number]) => {
    setEditingService(null);
    setFormError('');
    setFormName(entry?.name ?? '');
    setFormDesc(entry?.description ?? '');
    setFormPrice('');
    setFormDuration('');
    setFormCategory('');
    setFormPhoto('');
    setFormIsActive(!entry);
    setShowModal(true);
  };

  const handleOpenEdit = (s: Service) => {
    setEditingService(s);
    setFormError('');
    setFormName(s.name);
    setFormDesc(s.description || '');
    setFormPrice(String(s.price));
    setFormDuration(String(s.duration_minutes));
    setFormIsActive(s.is_active);
    setFormCategory(s.catalogue_category ?? '');
    setFormPhoto(s.catalogue_photo ?? '');
    setShowModal(true);
  };

  const handleToggleActive = async (s: Service) => {
    try {
      const response = await fetch('/api/services', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: s.id, is_active: !s.is_active }),
      });
      if (!response.ok) throw new Error('Could not update service availability.');
      await loadServices();
    } catch (e) {
      console.error('Failed to toggle status', e);
      setListError('Could not update service availability. Try again.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formPrice || !formDuration) return;
    const poster = posterService(formName);
    if (poster && services.some(service => service.id !== editingService?.id && posterService(service.name) === poster)) {
      setFormError('This poster service already exists. Edit the existing service to preserve its booking history.');
      return;
    }

    try {
      setIsSaving(true);
      setFormError('');
      const method = editingService ? 'PUT' : 'POST';
      const body: any = {
        name: formName.trim(),
        description: formDesc.trim(),
        price: Number(formPrice),
        duration_minutes: Number(formDuration),
        is_active: formIsActive,
        ...(formCategory || editingService?.catalogue_category ? { catalogue_category: formCategory || null } : {}),
        ...(formPhoto || editingService?.catalogue_photo ? { catalogue_photo: formPhoto || null } : {}),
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
      } else setFormError(data.error || 'Could not save this service.');
    } catch (e) {
      console.error('Save failed', e);
      setFormError('Could not save this service. Try again.');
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
          ref={addButton}
          onClick={() => handleOpenAdd()}
          className="py-1.5 px-3 bg-brand-600 hover:bg-brand-700 active:scale-95 text-white font-bold text-xs rounded-xl shadow-soft flex items-center gap-1 transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>Add Service</span>
        </button>
      </header>

      <div className="grid gap-3 px-5 pt-4 lg:grid-cols-2">
        {listError && <p className="col-span-full rounded-lg p-3 text-sm text-red-700" role="alert">{listError} <button className="underline" type="button" onClick={loadServices}>Retry</button></p>}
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
                service.is_active ? 'border-brand-100' : 'border-gray-200'
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-start gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      service.is_active ? 'bg-brand-50 text-brand-600' : 'bg-gray-100 text-gray-400'
                    }`}
                  >
                    <div className="h-10 w-10 overflow-hidden rounded-xl [&>.salon-photo]:h-full">
                      <SalonPhoto photo={servicePhoto(service.name, service.catalogue_photo)} decorative />
                    </div>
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
                    <p className="text-xs text-gray-500 mt-0.5">{serviceCategory(service)}</p>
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
              <div className="flex flex-wrap items-center gap-2 border-t border-brand-50 pt-2 text-xs">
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
                <button
                  type="button"
                  aria-label={`Delete ${service.name}`}
                  onClick={event => {
                    event.currentTarget.focus();
                    setServiceToDelete(service);
                    setDeleteError('');
                  }}
                  className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-red-50 px-3 font-bold text-red-700 hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {!isLoading && !listError && posterServices.some(entry => !services.some(service => posterService(service.name) === entry)) && (
        <section className="mx-5 mt-6 rounded-2xl border border-brand-100 bg-white p-4">
          <h2 className="text-lg font-bold">Poster services to configure</h2>
          <p className="mt-1 text-sm text-gray-600">Set the price and duration before making a service bookable.</p>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">{posterServices
            .filter(entry => !services.some(service => posterService(service.name) === entry))
            .map(entry => <li key={entry.name} className="flex items-center justify-between gap-2 border-t border-brand-100 text-sm">
              <span>{entry.name}</span><button className="min-h-11 p-2 font-semibold text-brand-700" type="button"
                aria-label={`Configure ${entry.name}`} onClick={() => handleOpenAdd(entry)}>Configure</button>
            </li>)}</ul>
        </section>
      )}

      <dialog
        ref={deleteDialog}
        aria-labelledby="delete-service-title"
        aria-describedby="delete-service-description"
        onClose={() => setServiceToDelete(null)}
        onCancel={event => { if (isDeleting) event.preventDefault(); }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl p-5 shadow-elevated backdrop:bg-black/55"
      >
        <h2 id="delete-service-title" className="text-xl font-bold">Delete {serviceToDelete?.name}?</h2>
        <p id="delete-service-description" className="mt-2 text-sm text-gray-600">
          This service will be removed from the catalog. Existing appointments and booking history will be kept.
        </p>
        {deleteError && <p role="alert" className="mt-3 rounded-lg p-2 text-sm text-red-700">{deleteError}</p>}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button type="button" disabled={isDeleting} onClick={() => deleteDialog.current?.close()}
            className="min-h-11 rounded-xl bg-brand-50 px-4 text-sm font-semibold text-brand-700">Cancel</button>
          <button type="button" disabled={isDeleting} onClick={handleDelete}
            className="min-h-11 rounded-xl bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60">
            {isDeleting ? 'Deleting…' : 'Delete service'}
          </button>
        </div>
      </dialog>

      {/* ADD / EDIT MODAL */}
      <dialog ref={editorDialog} aria-labelledby="service-editor-title" onClose={() => setShowModal(false)}
        onCancel={event => { if (isSaving) event.preventDefault(); }}
        className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl shadow-elevated backdrop:bg-black/55">
        {showModal && (
          <form
            onSubmit={handleSave}
            className="space-y-4 p-5 sm:p-6"
          >
            <div className="flex items-center justify-between pb-2 border-b border-brand-50">
              <h2 id="service-editor-title" className="font-black text-base text-brand-900">
                {editingService ? 'Edit Service' : 'Add New Service'}
              </h2>
              <button
                type="button"
                aria-label="Close service editor"
                disabled={isSaving}
                onClick={() => setShowModal(false)}
                className="w-11 h-11 rounded-full bg-gray-100 flex items-center justify-center text-gray-700"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label htmlFor="admin-service-name" className="block font-semibold text-gray-700 mb-1">Service Name</label>
                <input
                  id="admin-service-name"
                  type="text"
                  required
                  placeholder="e.g. Hair Cut & Wash"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full px-3 py-2 bg-brand-50/50 border border-brand-200 rounded-xl text-gray-900"
                />
              </div>

              <div>
                <label htmlFor="admin-service-description" className="block font-semibold text-gray-700 mb-1">Description</label>
                <input
                  id="admin-service-description"
                  type="text"
                  placeholder="Short description of the treatment"
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  className="w-full px-3 py-2 bg-brand-50/50 border border-brand-200 rounded-xl text-gray-900"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 font-semibold text-gray-700">Category
                  <select className="rounded-xl border border-brand-200 p-2" value={formCategory} onChange={event => setFormCategory(event.target.value)}>
                    <option value="">Default category</option>
                    {catalogueCategories.map(category => <option key={category}>{category}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 font-semibold text-gray-700">Catalogue photo
                  <select className="rounded-xl border border-brand-200 p-2" value={formPhoto} onChange={event => setFormPhoto(event.target.value)}>
                    <option value="">Default photo</option>
                    {Object.entries(salonPhotos).map(([photo, description]) => <option key={photo} value={photo}>{description}</option>)}
                  </select>
                </label>
              </div>
              <div className="aspect-video max-w-40 overflow-hidden rounded-lg [&>.salon-photo]:h-full">
                <SalonPhoto photo={servicePhoto(formName, formPhoto)} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="admin-service-price" className="block font-semibold text-gray-700 mb-1">Price (₹)</label>
                  <input
                    id="admin-service-price"
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                    className="w-full px-3 py-2 bg-brand-50/50 border border-brand-200 rounded-xl text-gray-900 font-bold"
                  />
                </div>

                <div>
                  <label htmlFor="admin-service-duration" className="block font-semibold text-gray-700 mb-1">Duration (Mins)</label>
                  <input
                    id="admin-service-duration"
                    type="number"
                    required
                    min="1"
                    step="1"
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

            {formError && <p role="alert" className="rounded-lg p-2 text-sm text-red-700">{formError}</p>}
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
        )}
      </dialog>
    </div>
  );
}
