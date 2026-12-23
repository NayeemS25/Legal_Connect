import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-white px-4 text-center">
      <h1 className="text-3xl font-bold text-black mb-3">Page not found</h1>
      <p className="text-gray-600 mb-6">This page may have moved or no longer exists.</p>
      <Link href="/" className="bg-black text-white px-6 py-3 rounded-lg hover:bg-gray-800">Go to home page</Link>
    </main>
  );
}
