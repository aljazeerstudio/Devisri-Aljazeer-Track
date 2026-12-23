'use client';

import { useRef, useState } from 'react';

type Props = {
  action: (formData: FormData) => Promise<void>;
  preflight?: () => Promise<string | null>;
  label: string;
  disabled?: boolean;
  disabledLabel?: string;
};

export default function LocationCheckin({ action, preflight, label, disabled = false, disabledLabel }: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    const form = formRef.current;
    if (!form || busy || disabled) return;
    setBusy(true);
    if (preflight) {
      try {
        const preflightMessage = await preflight();
        if (preflightMessage) {
          setStatus(preflightMessage);
          setBusy(false);
          return;
        }
      } catch {
        setStatus('Could not check today’s attendance. Please try again.');
        setBusy(false);
        return;
      }
    }
    if (!window.isSecureContext) {
      setStatus('Location requires HTTPS or localhost. Open this site on a secure address.');
      setBusy(false);
      return;
    }
    setStatus('Getting your location…');
    if (!('geolocation' in navigator)) {
      setStatus('This browser does not support location access.');
      setBusy(false);
      return;
    }
    const submitPosition = async (position: GeolocationPosition) => {
        const formData = new FormData(form);
        formData.set('latitude', String(position.coords.latitude));
        formData.set('longitude', String(position.coords.longitude));
        formData.set('accuracy', String(position.coords.accuracy));
        setStatus('Checking your location…');
        try {
          await action(formData);
        } catch {
          setStatus('Could not record attendance. Please try again.');
        } finally {
          setBusy(false);
        }
    };
    navigator.geolocation.getCurrentPosition(
      submitPosition,
      error => {
        if (error.code !== error.PERMISSION_DENIED) {
          setStatus('High-accuracy location timed out. Retrying with approximate location…');
          navigator.geolocation.getCurrentPosition(
            submitPosition,
            retryError => {
              setStatus(retryError.code === retryError.PERMISSION_DENIED
                ? 'Location permission was denied. Enable location and try again.'
                : 'Could not get your location. Check GPS/location services and try again.');
              setBusy(false);
            },
            { enableHighAccuracy: false, timeout: 30000, maximumAge: 0 },
          );
          return;
        }
        setStatus(error.code === error.PERMISSION_DENIED
          ? 'Location permission was denied. Enable location and try again.'
          : 'Could not get your location. Try again.');
        setBusy(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }

  return (
    <form ref={formRef} className="row">
      <input type="hidden" name="latitude" />
      <input type="hidden" name="longitude" />
      <input type="hidden" name="accuracy" />
      <button type="button" onClick={submit} disabled={busy || disabled}>{busy ? 'Working…' : disabledLabel ?? label}</button>
      <span role="status" className="sub">{status}</span>
    </form>
  );
}