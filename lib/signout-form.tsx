'use client';

import { useFormStatus } from 'react-dom';
import { signOut } from '@/app/login/actions';

function SignOutButton() {
  const { pending } = useFormStatus();
  return <button type="submit" aria-label={pending ? 'Signing out' : 'Sign out'}
    title={pending ? 'Signing out…' : 'Sign out'} aria-busy={pending} disabled={pending}>
    {pending ? <span className="signout-spinner" aria-hidden="true" /> :
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 5H5v14h5M14 8l4 4-4 4M8 12h10" /></svg>}
  </button>;
}

export default function SignOutForm() {
  return <form action={signOut} className="me-signout"><SignOutButton /></form>;
}
