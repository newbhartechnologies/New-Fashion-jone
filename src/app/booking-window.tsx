'use client';

import { useEffect, useState } from 'react';

interface BookingDay {
  dateISO: string;
  shortFormatted: string;
}

async function readAvailability(params: string, signal: AbortSignal) {
  const response = await fetch(`/api/slots${params}`, { cache: 'no-store', signal });
  if (!response.ok) throw new Error('Availability unavailable');

  return response.json() as Promise<{
    summary: { available: number };
    allowedDays: { today: BookingDay; tomorrow: BookingDay };
  }>;
}

export default function BookingWindow({ today, tomorrow }: { today: string; tomorrow: string }) {
  const [availability, setAvailability] = useState<{ dates: string; count: number | null } | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const first = await readAvailability('', controller.signal);
        const { today, tomorrow } = first.allowedDays;
        const second = await readAvailability(`?date=${encodeURIComponent(tomorrow.dateISO)}`, controller.signal);
        setAvailability({
          dates: `${today.shortFormatted} & ${tomorrow.shortFormatted}`,
          count: first.summary.available + second.summary.available,
        });
      } catch {
        if (!controller.signal.aborted) setAvailability({ dates: `${today} & ${tomorrow}`, count: null });
      }
    }

    void load();
    return () => controller.abort();
  }, [today, tomorrow]);

  const count = availability?.count;

  return (
    <>
      <div className="studio-window-copy">
        <h2>Book for Today &amp; Tomorrow Only</h2>
        <p>{availability?.dates ?? `${today} & ${tomorrow}`}</p>
      </div>
      <p className="studio-availability" data-available={count != null && count > 0} role="status">
        {count == null
          ? availability ? 'Live availability unavailable' : 'Checking availability…'
          : `${count} ${count === 1 ? 'slot' : 'slots'} available`}
      </p>
    </>
  );
}
