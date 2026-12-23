import Link from "next/link";
import Image from "next/image";

export function Header() {
  return (
    <header className="sticky top-0 z-50 w-full bg-black border-b border-gray-800">
      <div className="container mx-auto flex h-20 items-center justify-between px-4 md:px-6">
        <div className="flex items-center space-x-3">
          <Image 
            src="/logo.png" 
            alt="Legal Connect Logo" 
            width={45} 
            height={45}
            className="object-contain bg-white rounded-md p-1"
          />
          <Link href="/" className="text-2xl font-bold text-white">
            Legal Connect
          </Link>
        </div>
        
        <nav className="hidden md:flex items-center space-x-8">
          <Link href="/#home" className="text-sm font-medium text-gray-300 hover:text-white transition-colors">
            Home
          </Link>
          <Link href="/#features" className="text-sm font-medium text-gray-300 hover:text-white transition-colors">
            Features
          </Link>
          <Link href="/#how-it-works" className="text-sm font-medium text-gray-300 hover:text-white transition-colors">
            How It Works
          </Link>
        </nav>

        <div className="flex items-center space-x-4">
          <Link href="/login" className="text-sm font-medium text-gray-300 hover:text-white transition-colors">
            Login
          </Link>
          <Link href="/signup" className="px-6 py-2.5 text-sm font-semibold text-black bg-white hover:bg-gray-100 transition-colors rounded-lg">
            Sign Up
          </Link>
        </div>
      </div>
    </header>
  );
}
