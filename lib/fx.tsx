'use client';
import { useEffect, useId, useState } from 'react';
import type { InputHTMLAttributes } from 'react';

// Shows a short spinner on whichever button submitted a form.
export function FormFx() {
  useEffect(() => {
    const onSubmit = (e: Event) => {
      const form = e.target as HTMLFormElement;
      if (form.matches('.me-signout')) return;
      const b = (e as SubmitEvent).submitter ?? form.querySelector('button:not([type=button])');
      if (b instanceof HTMLButtonElement) {
        b.setAttribute('data-busy', '1');
        setTimeout(() => b.removeAttribute('data-busy'), 1500);
      }
    };
    document.addEventListener('submit', onSubmit);
    return () => document.removeEventListener('submit', onSubmit);
  }, []);
  return null;
}

export function PasswordInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  const generatedId = useId();
  const inputId = props.id ?? generatedId;
  return (
    <span className="pw">
      <input {...props} id={inputId} type={show ? 'text' : 'password'} />
      <button type="button" className="ghost" onClick={() => setShow(current => !current)}
        aria-controls={inputId} aria-pressed={show} aria-label={show ? 'Hide password' : 'Show password'}>
        <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
          {show ? <><path d="M3 3l14 14" /><path d="M8.6 8.6a2 2 0 0 0 2.8 2.8" /><path d="M7 5.4A9.7 9.7 0 0 1 10 5c4.4 0 7.5 5 7.5 5a13 13 0 0 1-2.1 2.8M5.1 6.1A14.5 14.5 0 0 0 2.5 10s3.1 5 7.5 5a9 9 0 0 0 2.8-.5" /></>
            : <><path d="M2.5 10s3.1-5 7.5-5 7.5 5 7.5 5-3.1 5-7.5 5-7.5-5-7.5-5Z" /><circle cx="10" cy="10" r="2" /></>}
        </svg>
      </button>
    </span>
  );
}
