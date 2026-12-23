import Link from "next/link";
import Image from "next/image";

const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

export function Footer() {
  return (
    <footer className="bg-black text-gray-300">
      <div className="container mx-auto px-4 md:px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Logo and Description */}
          <div className="col-span-1 md:col-span-2">
            <div className="flex items-center space-x-3 mb-4">
              <Image 
                src="/logo.png" 
                alt="Legal Connect Logo" 
                width={40} 
                height={40}
                className="object-contain bg-white rounded-md p-1"
              />
              <span className="text-xl font-bold text-white">Legal Connect</span>
            </div>
            <p className="text-sm text-gray-400 max-w-md">
              Simplifying legal research and connecting lawyers, clients, and researchers with AI-powered tools.
            </p>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Quick Links</h3>
            <ul className="space-y-2">
              <li><Link href="/#home" className="text-sm hover:text-white transition-colors">Home</Link></li>
              <li><Link href="/#features" className="text-sm hover:text-white transition-colors">Features</Link></li>
              <li><Link href="/privacy" className="text-sm hover:text-white transition-colors">Privacy Policy</Link></li>
              <li><Link href="/terms" className="text-sm hover:text-white transition-colors">Terms</Link></li>
            </ul>
          </div>

          {/* Contact Info */}
          {CONTACT_EMAIL && (
            <div>
              <h3 className="text-sm font-semibold text-white mb-4">Contact Us</h3>
              <a href={`mailto:${CONTACT_EMAIL}`} className="text-sm hover:text-white">{CONTACT_EMAIL}</a>
            </div>
          )}
        </div>

        <div className="border-t border-gray-800 mt-8 pt-8 text-center">
          <p className="text-sm text-gray-400">
            © {new Date().getFullYear()} Legal Connect. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
