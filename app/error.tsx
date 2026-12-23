'use client';
import Link from 'next/link';
export default function Error({ reset }: { reset: () => void }) {
  return <main className="auth error-page"><h1>Something Went Wrong</h1>
    <p className="sub">The page could not be loaded. Please try again, or return to your dashboard.</p>
    <div className="row"><button onClick={reset}>Try again</button><Link href="/">Go to dashboard</Link></div></main>;
}
