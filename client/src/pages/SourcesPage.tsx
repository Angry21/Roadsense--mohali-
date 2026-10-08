/**
 * SourcesPage – Shows the verified official authority sources and provenance.
 *
 * INVARIANT: Only sources from mohali-authorities.json baseline.
 * No invented or hallucinated authorities.
 */

import { Link } from 'react-router-dom';

export function SourcesPage() {
  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Official sources &amp; registry</h1>
        <p className="text-sm text-slate-600 mt-1 leading-relaxed">
          RoadSense routes complaints only to verified official Mohali / Punjab grievance channels. The sources below form the official baseline.
        </p>
      </div>

      {/* MC SAS Nagar */}
      <section
        aria-labelledby="mc-heading"
        className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-xs"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 id="mc-heading" className="text-lg font-bold text-slate-900">
            Municipal Corporation SAS Nagar (Mohali)
          </h2>
          <span className="text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-0.5 rounded-full">
            Verified Municipal Channel
          </span>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <dt className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Official Grievance Portal</dt>
            <dd className="mt-1">
              <a
                href="https://e-nigam.punjab.gov.in/Home/ContactUs?mcid=1001"
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:underline font-mono break-all font-semibold"
              >
                https://e-nigam.punjab.gov.in/Home/ContactUs?mcid=1001 ↗
              </a>
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Toll-free Complaint Centre</dt>
            <dd className="mt-1 font-mono font-bold text-slate-900 text-sm">1800-137-0007</dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Source Document</dt>
            <dd className="mt-1">
              <a
                href="https://www.mcmohali.punjab.gov.in/SecureFileStructure/Mohali/CITIZENCHARTER.pdf"
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:underline font-medium"
              >
                MC Mohali Citizen Charter (PDF) ↗
              </a>
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Last Verified</dt>
            <dd className="mt-1 font-medium text-slate-700">2026-10-07 · Registry v1.0.0</dd>
          </div>
        </dl>
        <p className="text-[11px] text-slate-400 italic pt-1 border-t border-slate-100">
          Note: This registry does not determine exact legal road ownership. It provides the official municipal complaint channel.
        </p>
      </section>

      {/* Punjab Local Government */}
      <section
        aria-labelledby="lg-heading"
        className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-xs"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 id="lg-heading" className="text-lg font-bold text-slate-900">
            Punjab Local Government (mSewa / PGRS)
          </h2>
          <span className="text-[11px] font-bold bg-blue-50 text-blue-800 border border-blue-200 px-2.5 py-0.5 rounded-full">
            Statewide Fallback Channel
          </span>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <dt className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">mSewa Grievance Portal</dt>
            <dd className="mt-1">
              <a
                href="https://e-nigam.punjab.gov.in/LGContact/ContactUs"
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:underline font-mono break-all font-semibold"
              >
                https://e-nigam.punjab.gov.in/LGContact/ContactUs ↗
              </a>
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">WhatsApp Grievance</dt>
            <dd className="mt-1 font-mono font-bold text-emerald-700 text-sm">87509-75975</dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Punjab LG Helpline</dt>
            <dd className="mt-1 font-mono font-bold text-slate-900 text-sm">1800-1800-0172</dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Email Grievance</dt>
            <dd className="mt-1">
              <a href="mailto:pgrs.lg@punjab.gov.in" className="text-blue-600 hover:underline font-mono">
                pgrs.lg@punjab.gov.in
              </a>
            </dd>
          </div>
        </dl>
        <p className="text-[11px] text-slate-400 italic pt-1 border-t border-slate-100">
          Statewide Punjab Local Government fallback channel for unrouted or border coordinates.
        </p>
      </section>

      {/* Transparency Disclaimer */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-950 space-y-1">
        <p className="font-bold text-amber-900">Disclaimer</p>
        <p className="text-amber-800/90 leading-relaxed">
          Contact information for government authorities can change. Always verify through official government portals before relying on these details for formal submissions.
        </p>
      </div>

      <div className="pt-2">
        <Link
          to="/"
          className="text-slate-600 hover:text-slate-900 text-xs font-semibold py-2 px-3 rounded-lg hover:bg-slate-100"
        >
          ← Back to home
        </Link>
      </div>
    </div>
  );
}
