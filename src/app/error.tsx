'use client';

import { useEffect } from 'react';

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-white px-4 text-center">
      <h1 className="text-3xl font-bold text-black mb-3">Something went wrong</h1>
      <p className="text-gray-600 mb-6">Your saved data is safe. Please try again.</p>
      <button onClick={reset} className="bg-black text-white px-6 py-3 rounded-lg hover:bg-gray-800">Try again</button>
    </main>
  );
}
