import { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';

interface LayoutProps {
  children: ReactNode;
}

/**
 * Application shell layout.
 * Provides a top navigation bar and main content area.
 * Mobile-first — collapses nav on small screens.
 */
export function Layout({ children }: LayoutProps) {
  const location = useLocation();

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Skip-to-content for accessibility */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 bg-brand-600 text-white px-4 py-2 rounded z-50"
      >
        Skip to main content
      </a>

      {/* Top navigation */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
          <Link
            to="/"
            className="text-xl font-bold text-blue-700 hover:text-blue-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
            aria-label="RoadSense home"
          >
            🛣️ RoadSense
          </Link>
          <nav aria-label="Primary navigation">
            <ul className="flex gap-4 text-sm text-gray-600">
              <li>
                <Link
                  to="/history"
                  className={`hover:text-blue-700 ${location.pathname === '/history' ? 'text-blue-700 font-semibold' : ''}`}
                >
                  History
                </Link>
              </li>
              <li>
                <Link
                  to="/sources"
                  className={`hover:text-blue-700 ${location.pathname === '/sources' ? 'text-blue-700 font-semibold' : ''}`}
                >
                  Sources
                </Link>
              </li>
            </ul>
          </nav>
        </div>
      </header>

      {/* Main content */}
      <main id="main-content" className="flex-1 max-w-4xl mx-auto w-full px-4 py-6">
        {children}
      </main>

      {/* Footer */}
      <footer className="border-t border-gray-200 bg-white text-center text-xs text-gray-400 py-3">
        RoadSense – Mohali · MVP · Geographic scope: SAS Nagar / Mohali only
      </footer>
    </div>
  );
}
