import { Link } from 'react-router-dom';

/**
 * HomePage – Redesigned for production civic-tech clarity.
 *
 * Implements:
 * - Hero: "Report road damage in seconds."
 * - Tagline: "Spot it. Report it. Track it."
 * - Primary CTA: "Report a Road Problem"
 * - Secondary CTA: "My Reports"
 * - Compact 3-step visual: Capture -> Analyze -> Report
 * - Trust section: "How RoadSense works" (AI detection, Location check, Citizen submission)
 * - Verified limitations: Mohali only, no automatic government submission.
 */
export function HomePage() {
  return (
    <div className="space-y-12 max-w-3xl mx-auto">
      {/* Hero Section */}
      <section className="text-center space-y-5 pt-2 sm:pt-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-700">
          <span>🏛️</span>
          <span>Report road damage in Mohali · SAS Nagar</span>
        </div>

        <h1 className="text-3xl sm:text-5xl font-black text-slate-900 tracking-tight leading-tight">
          Report road damage in seconds.
        </h1>

        <p className="text-base sm:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed">
          Capture the road. Let AI identify the damage. Add the location. Review your complaint and submit it through the official channel.
        </p>

        <p className="text-xs uppercase tracking-widest font-bold text-slate-400">
          Spot it. Report it. Track it.
        </p>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
          <Link
            to="/capture"
            className="inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold px-8 py-3.5 rounded-xl text-base shadow-sm hover:shadow transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            aria-label="Start reporting road damage"
          >
            <span>Report a Road Problem</span>
            <span>→</span>
          </Link>
          <Link
            to="/history"
            className="inline-flex items-center justify-center gap-2 bg-white hover:bg-slate-50 text-slate-700 font-semibold px-6 py-3.5 rounded-xl text-base border border-slate-300 shadow-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <span>📋</span>
            <span>My Reports</span>
          </Link>
        </div>
      </section>

      {/* 3-Step Visual Process */}
      <section aria-labelledby="process-heading" className="space-y-4">
        <div className="text-center">
          <h2 id="process-heading" className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Simple 3-Step Process
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-2">
            <div className="w-9 h-9 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-sm">
              1
            </div>
            <h3 className="text-base font-bold text-slate-900">Capture</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Take or upload an uncropped road photo. RoadSense preserves the full frame as objective evidence.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-2">
            <div className="w-9 h-9 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-sm">
              2
            </div>
            <h3 className="text-base font-bold text-slate-900">Analyze</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Local YOLOv8 AI identifies potholes and damage bounding boxes with model detection confidence.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-2">
            <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-sm">
              3
            </div>
            <h3 className="text-base font-bold text-slate-900">Report</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Verify the Mohali location, review your complaint draft, and submit directly through the verified official channel.
            </p>
          </div>
        </div>
      </section>

      {/* Trust & Civic Responsibility: How RoadSense Works */}
      <section aria-labelledby="how-it-works-heading" className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
        <div>
          <h2 id="how-it-works-heading" className="text-xl font-bold text-slate-900">
            How RoadSense works
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Built on civic transparency, location accuracy, and citizen control
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          <div className="space-y-2">
            <span className="text-2xl block" aria-hidden="true">🎯</span>
            <h3 className="text-sm font-bold text-slate-900">AI-Assisted Detection</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              On-device vision model recognizes pavement cavities without fabricating measurements or legal claims.
            </p>
          </div>

          <div className="space-y-2">
            <span className="text-2xl block" aria-hidden="true">📍</span>
            <h3 className="text-sm font-bold text-slate-900">Location Verification</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Checks coordinates against the verified Mohali municipal service envelope, routing to MC SAS Nagar.
            </p>
          </div>

          <div className="space-y-2">
            <span className="text-2xl block" aria-hidden="true">🏛️</span>
            <h3 className="text-sm font-bold text-slate-900">Citizen-Controlled</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              RoadSense prepares structured evidence, but citizens submit directly through official government channels.
            </p>
          </div>
        </div>
      </section>

      {/* Transparent Civic Limitations */}
      <section
        aria-labelledby="limitations-heading"
        className="bg-amber-50/70 border border-amber-200 rounded-xl p-5 space-y-2.5 text-xs text-amber-950"
      >
        <div className="flex items-center gap-2 font-bold text-amber-900">
          <span aria-hidden="true">⚠</span>
          <h2 id="limitations-heading">Important civic limitations</h2>
        </div>
        <ul className="space-y-1.5 list-disc list-inside text-amber-900/90 leading-relaxed pl-1">
          <li>
            RoadSense covers <strong>SAS Nagar / Mohali only</strong> (30.65°–30.78° N, 76.68°–76.82° E).
          </li>
          <li>
            Routing suggests official complaint channels; it does not determine legal road ownership or contractor responsibility.
          </li>
          <li>
            The final submission is always made by you through official government portals, WhatsApp, or helplines.
          </li>
          <li>
            This is an academic civic-tech prototype. Do not use for emergencies. Contact police or ambulance services directly.
          </li>
        </ul>
      </section>

      {/* Verified Registry Link */}
      <div className="text-center pt-1">
        <Link
          to="/sources"
          className="text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline inline-flex items-center gap-1"
        >
          <span>View official sources and authority registry</span>
          <span>↗</span>
        </Link>
      </div>
    </div>
  );
}
