'use client';

import { useState, useEffect } from 'react';
import {
  Search,
  Phone,
  ChevronRight,
  Loader2,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { Customer, Booking } from '@/types';
import { formatTime12h } from '@/lib/timezone';

export default function AdminCustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isClearingHistory, setIsClearingHistory] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [refreshCount, setRefreshCount] = useState(0);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [customerDetails, setCustomerDetails] = useState<{
    customer: Customer;
    bookings: Booking[];
  } | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setLoadError(false);
    const timer = setTimeout(async () => {
      try {
        const query = searchQuery.trim();
        const params = new URLSearchParams({ query });
        const res = await fetch(`/api/customers?${params}`, { signal: controller.signal, cache: 'no-store' });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error('Failed to load customers');
        if (controller.signal.aborted) return;
        setCustomers(data.customers || []);
      } catch {
        if (!controller.signal.aborted) setLoadError(true);
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, refreshCount]);

  const handleOpenDetails = async (customerId: string) => {
    setSelectedCustomerId(customerId);
    setCustomerDetails(null);
    try {
      setIsLoadingDetails(true);
      const res = await fetch(`/api/customers/${customerId}`);
      const data = await res.json();
      if (data.success) {
        setCustomerDetails({ customer: data.customer, bookings: data.bookings });
      }
    } catch (e) {
      console.error('Failed to load customer details', e);
    } finally {
      setIsLoadingDetails(false);
    }
  };

  const handleClearHistory = async (customerId: string) => {
    if (!confirm('Clear past entries from this profile? Confirmed bookings and payment records will be kept.')) return;
    setIsClearingHistory(true);
    try {
      const res = await fetch(`/api/customers/${customerId}`, { method: 'PATCH' });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error('Could not clear customer history');
      setCustomerDetails((current) => current?.customer.id === customerId
        ? { customer: data.customer, bookings: data.bookings }
        : current);
    } catch {
      alert('Could not clear customer history. Please try again.');
    } finally {
      setIsClearingHistory(false);
    }
  };

  const handleDelete = async (customer: Customer) => {
    if (!confirm(`Permanently delete ${customer.full_name} and all their bookings and payment records? This cannot be undone.`)) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/customers/${customer.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Could not permanently delete customer');
      }
      setCustomers((current) => current.filter((item) => item.id !== customer.id));
      setRefreshCount((count) => count + 1);
    } catch (error) {
      console.error('Failed to permanently delete customer', error);
      alert('Could not permanently delete the customer. Please try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 pb-10">
      {/* Top Header */}
      <header className="px-5 pt-6 pb-4 bg-white border-b border-brand-100 sticky top-0 z-30 flex items-center justify-between">
        <div>
          <h1 className="text-lg font-black text-brand-900 leading-tight">Customer Directory</h1>
          <p className="text-xs text-gray-500">Guest Profiles & Visit History</p>
        </div>
        <button
          type="button"
          aria-label="Refresh customers"
          onClick={() => setRefreshCount((count) => count + 1)}
          className="w-8 h-8 rounded-full bg-brand-50 text-brand-700 flex items-center justify-center hover:bg-brand-100 transition-all"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
      </header>

      <div className="px-5 pt-4 space-y-4">
        {/* Search Bar */}
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
            <Search className="w-4 h-4" />
          </div>
          <input
            type="text"
            placeholder="Search by name or mobile number..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2.5 bg-white border border-brand-200/80 rounded-2xl text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:border-brand-600 shadow-sm"
          />
        </div>

        {/* Customer List */}
        {isLoading ? (
          <div className="py-16 flex items-center justify-center text-brand-600">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        ) : loadError ? (
          <div role="alert" className="bg-white border border-brand-100 rounded-2xl p-8 text-center text-xs text-gray-500 shadow-sm">
            Could not load customers. Use Refresh customers to try again.
          </div>
        ) : customers.length === 0 ? (
          <div className="bg-white border border-brand-100 rounded-2xl p-8 text-center text-xs text-gray-500 shadow-sm">
            {searchQuery.trim()
              ? 'No customers match your search.'
              : 'Customers appear here after they make a booking.'}
          </div>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {customers.map((customer) => (
              <div
                key={customer.id}
                className="bg-white border border-brand-100 rounded-2xl p-4 shadow-sm hover:border-brand-200 transition-all space-y-3"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-brand-50 text-brand-600 font-bold text-sm flex items-center justify-center shrink-0">
                      {customer.full_name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-brand-900">{customer.full_name}</h3>
                      <p className="text-xs text-gray-500 font-mono mt-0.5">+91 {customer.phone}</p>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-xs font-bold text-brand-700 bg-brand-50 px-2 py-0.5 rounded-md">
                      {customer.total_bookings} {customer.total_bookings === 1 ? 'Visit' : 'Visits'}
                    </span>
                    <p className="text-[10px] text-gray-400 mt-1">
                      Last: {customer.last_visit || 'Recent'}
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-brand-50 flex flex-wrap items-center gap-2">
                  <a
                    href={`tel:+91${customer.phone}`}
                    className="flex-1 py-2 px-3 bg-green-50 hover:bg-green-100 active:scale-95 text-green-700 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Call Guest</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => handleOpenDetails(customer.id)}
                    className="py-2 px-4 bg-brand-50 hover:bg-brand-100 active:scale-95 text-brand-700 font-bold text-xs rounded-xl flex items-center justify-center gap-1 transition-all"
                  >
                    <span>History</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={() => handleDelete(customer)}
                    aria-label={`Permanently delete ${customer.full_name}`}
                    className="flex items-center justify-center gap-1 rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* CUSTOMER DETAILS BOTTOM SHEET */}
      {selectedCustomerId && (
        <div className="fixed inset-0 z-50 bg-brand-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 animate-fadeIn">
          <div className="admin-dialog-panel w-full max-w-lg space-y-4 rounded-2xl bg-white p-5 shadow-elevated sm:p-6">
            <div className="flex items-center justify-between pb-2 border-b border-brand-50">
              <h3 className="font-black text-base text-brand-900">Customer Profile</h3>
              <button
                type="button"
                onClick={() => setSelectedCustomerId(null)}
                className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-500"
              >
                ✕
              </button>
            </div>

            {isLoadingDetails ? (
              <div className="py-12 flex items-center justify-center text-brand-600">
                <Loader2 className="w-6 h-6 animate-spin" />
              </div>
            ) : !customerDetails ? (
              <p role="alert" className="py-8 text-center text-xs text-gray-500">
                Could not load booking history. Close this profile and try again.
              </p>
            ) : (
              <div className="space-y-4 text-xs">
                {/* Profile Box */}
                <div className="bg-brand-50/60 border border-brand-100 rounded-2xl p-4 text-center">
                  <div className="w-12 h-12 rounded-full bg-brand-600 text-white font-bold text-base flex items-center justify-center mx-auto mb-2">
                    {customerDetails.customer.full_name.charAt(0).toUpperCase()}
                  </div>
                  <h4 className="font-bold text-base text-brand-900">
                    {customerDetails.customer.full_name}
                  </h4>
                  <p className="text-xs text-gray-600 font-mono mt-0.5">
                    +91 {customerDetails.customer.phone}
                  </p>

                  <a
                    href={`tel:+91${customerDetails.customer.phone}`}
                    className="inline-flex items-center justify-center gap-1.5 mt-3 px-4 py-2 bg-green-600 text-white rounded-xl font-bold text-xs shadow-sm active:scale-95 transition-all"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Call Now</span>
                  </a>
                </div>

                {/* Visit History */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-bold text-xs text-gray-700">
                      Booking History ({customerDetails.bookings.length})
                    </h4>
                    <button
                      type="button"
                      disabled={isClearingHistory || !customerDetails.bookings.some((booking) => booking.status !== 'confirmed')}
                      onClick={() => handleClearHistory(customerDetails.customer.id)}
                      className="rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50"
                    >
                      {isClearingHistory ? 'Clearing…' : 'Clear History'}
                    </button>
                  </div>

                  {customerDetails.bookings.length === 0 ? (
                    <p className="text-gray-500 py-2">No past records found.</p>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {customerDetails.bookings.map((b) => (
                        <div
                          key={b.id}
                          className="bg-white border border-brand-100 rounded-xl p-3 shadow-sm flex items-center justify-between"
                        >
                          <div>
                            <span className="font-bold text-xs text-brand-900 block">
                              {b.service?.name}
                            </span>
                            <span className="text-[10px] text-gray-500">
                              {b.appointment_date} at {formatTime12h(b.start_time)}
                            </span>
                          </div>
                          <span
                            className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded-full ${
                              b.status === 'completed'
                                ? 'bg-blue-50 text-blue-700'
                                : b.status === 'confirmed'
                                ? 'bg-green-50 text-green-700'
                                : 'bg-red-50 text-red-600'
                            }`}
                          >
                            {b.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
