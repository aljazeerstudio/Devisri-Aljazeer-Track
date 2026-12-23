'use client';
import { useEffect, useState } from 'react';

export default function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const [theme, setTheme] = useState('classic');
  useEffect(() => setTheme(document.documentElement.dataset.theme ?? 'classic'), []);
  function toggle() {
    const value = theme === 'dark' ? 'classic' : 'dark';
    setTheme(value);
    document.documentElement.dataset.theme = value;
    document.cookie = `theme=${value}; path=/; max-age=31536000; samesite=lax`;
  }
  return (
    <div className={`theme-control${compact ? ' theme-control-compact' : ''}`}>
      {!compact && <span>Appearance <small>{theme === 'dark' ? 'Dark mode' : 'Light mode'}</small></span>}
      <button type="button" className="theme-toggle" onClick={toggle}
        aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`} aria-pressed={theme === 'dark'}>
        {compact && <svg className="theme-toggle-art" viewBox="0 0 56 28" aria-hidden="true">
          <rect x="2" y="4" width="34" height="20" rx="10" />
          <rect x="20" y="4" width="34" height="20" rx="10" />
        </svg>}
        <span aria-hidden="true" />
      </button>
    </div>
  );
}
