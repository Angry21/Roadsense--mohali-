import { Link } from 'react-router-dom';

/**
 * 404 Not Found page – Civic tech empty route.
 */
export function NotFoundPage() {
  return (
    <div className="text-center space-y-4 py-16 max-w-md mx-auto bg-white border border-slate-200 rounded-2xl p-8 shadow-xs">
      <div className="w-16 h-16 bg-slate-50 text-slate-400 rounded-2xl flex items-center justify-center text-3xl mx-auto border border-slate-100">
        🧭
      </div>
      <h1 className="text-2xl font-bold text-slate-900">Page not found</h1>
      <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
        The road or page you are looking for does not exist in the RoadSense application.
      </p>
      <div className="pt-2">
        <Link
          to="/"
          className="inline-block bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-xl text-sm shadow-xs transition-colors"
        >
          ← Return to Home
        </Link>
      </div>
    </div>
  );
}
