import { Link } from 'react-router-dom';

/**
 * 404 Not Found page.
 */
export function NotFoundPage() {
  return (
    <div className="text-center space-y-4 py-16">
      <p className="text-5xl">🛑</p>
      <h1 className="text-2xl font-bold text-gray-900">Page not found</h1>
      <p className="text-gray-500">
        The page you are looking for does not exist.
      </p>
      <Link
        to="/"
        className="inline-block text-blue-600 hover:underline font-medium"
      >
        ← Back to home
      </Link>
    </div>
  );
}
