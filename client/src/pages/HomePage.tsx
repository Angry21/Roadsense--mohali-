import { Link } from 'react-router-dom';

/**
 * Home page – Milestone 1.
 *
 * Presents the core product sentence, one primary action, and
 * transparent limitation statements (Mohali only, user submits).
 */
export function HomePage() {
  return (
    <div className="space-y-8">
      {/* Hero */}
      <section className="text-center space-y-4">
        <h1 className="text-3xl font-bold text-gray-900">
          Report road damage in Mohali
        </h1>
        <p className="text-lg text-gray-600 max-w-xl mx-auto">
          Take a photo of road damage, share your location, and RoadSense will
          prepare a structured complaint for the right Mohali authority — ready
          for you to submit.
        </p>
        <Link
          to="/capture"
          className="inline-block bg-blue-600 hover:bg-blue-700 text-white font-semibold px-8 py-3 rounded-lg text-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
          aria-label="Start reporting road damage"
        >
          Start reporting →
        </Link>
      </section>

      {/* How it works */}
      <section aria-labelledby="how-it-works-heading">
        <h2
          id="how-it-works-heading"
          className="text-xl font-semibold text-gray-800 mb-4"
        >
          How it works
        </h2>
        <ol className="space-y-3">
          {[
            { step: '1', text: 'Capture or upload a photo of the road damage.' },
            { step: '2', text: 'Share your GPS location so the report is actionable.' },
            {
              step: '3',
              text: 'AI analyses the image and classifies the damage type and severity.',
            },
            {
              step: '4',
              text: 'RoadSense selects the correct Mohali complaint authority based on verified sources.',
            },
            { step: '5', text: 'Review the generated complaint and edit as needed.' },
            {
              step: '6',
              text: 'Submit the complaint yourself through the official channel. RoadSense never submits on your behalf.',
            },
            { step: '7', text: 'Save the official reference ID for tracking.' },
          ].map(({ step, text }) => (
            <li key={step} className="flex gap-3 items-start">
              <span className="flex-shrink-0 w-7 h-7 bg-blue-100 text-blue-700 rounded-full flex items-center justify-center text-sm font-bold">
                {step}
              </span>
              <p className="text-gray-700 pt-0.5">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Transparency / limitations */}
      <section
        aria-labelledby="limitations-heading"
        className="bg-amber-50 border border-amber-200 rounded-lg p-4 space-y-2"
      >
        <h2
          id="limitations-heading"
          className="text-sm font-semibold text-amber-800"
        >
          ⚠ Important limitations
        </h2>
        <ul className="text-sm text-amber-700 space-y-1 list-disc list-inside">
          <li>
            RoadSense covers <strong>SAS Nagar / Mohali only</strong>. Other
            cities are not supported.
          </li>
          <li>
            Routing is based on verified official sources. Exact road ownership
            is not guaranteed.
          </li>
          <li>
            AI analysis assists you — the final submission is always made by
            you, through the official channel.
          </li>
          <li>
            This is a college MVP. Do not rely on it for emergencies. Call
            appropriate emergency services directly.
          </li>
        </ul>
      </section>

      {/* Sources link */}
      <p className="text-center text-sm text-gray-500">
        <Link to="/sources" className="text-blue-600 hover:underline">
          View official sources and authority registry →
        </Link>
      </p>
    </div>
  );
}
