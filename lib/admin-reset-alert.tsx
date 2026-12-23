'use client';

import Link from 'next/link';
import { createPortal } from 'react-dom';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

export type PendingResetRequest = {
  id: number;
  user_id: number;
  full_name: string;
  employee_id: string;
  requested_at: string;
};

export default function AdminResetAlert({ requests }: { requests: PendingResetRequest[] }) {
  const router = useRouter();
  const [toast, setToast] = useState<PendingResetRequest | null>(requests[0] ?? null);
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setPortalRoot(document.body);
    const timer = window.setInterval(() => router.refresh(), 20000);
    return () => window.clearInterval(timer);
  }, [router]);

  useEffect(() => {
    if (toast && requests.some(request => request.id === toast.id)) return;
    setToast(requests[0] ?? null);
  }, [requests, toast]);

  if (!toast) return null;
  return portalRoot && createPortal(<div className="toastify-toast toastify-danger" role="status">
    <span className="toastify-mark" aria-hidden="true">!</span>
    <span className="toastify-copy"><strong>Password reset request</strong><small>{toast.full_name} · {requests.length} waiting for review</small></span>
    <Link href="/employees#password-reset-requests">Review</Link>
  </div>, portalRoot);
}
