/**
 * Sources page – shows the verified official authority sources.
 * This is a real, non-placeholder page for Milestone 1.
 *
 * INVARIANT: Only sources from mohali-authorities.json baseline.
 * No invented or hallucinated authorities.
 */
export function SourcesPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Official sources</h1>

      <p className="text-gray-600">
        RoadSense routes complaints only to verified official Mohali / Punjab
        authorities. The sources below are the current baseline.{' '}
        <strong>These values must be re-verified before every public release.</strong>
      </p>

      {/* MC SAS Nagar */}
      <section
        aria-labelledby="mc-heading"
        className="border border-gray-200 rounded-lg p-5 space-y-3"
      >
        <h2 id="mc-heading" className="text-lg font-semibold text-gray-800">
          Municipal Corporation SAS Nagar (Mohali)
        </h2>
        <dl className="space-y-2 text-sm text-gray-700">
          <div>
            <dt className="font-medium">Official grievance portal</dt>
            <dd>
              <a
                href="https://e-nigam.punjab.gov.in/Home/ContactUs?mcid=1001"
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:underline break-all"
              >
                https://e-nigam.punjab.gov.in/Home/ContactUs?mcid=1001
              </a>
            </dd>
          </div>
          <div>
            <dt className="font-medium">Toll-free complaint centre</dt>
            <dd>1800-137-0007</dd>
          </div>
          <div>
            <dt className="font-medium">Source document</dt>
            <dd>
              <a
                href="https://www.mcmohali.punjab.gov.in/SecureFileStructure/Mohali/CITIZENCHARTER.pdf"
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:underline break-all"
              >
                MC Mohali Citizen Charter (PDF)
              </a>
            </dd>
          </div>
          <div>
            <dt className="font-medium">Verified at</dt>
            <dd>2026-10-07</dd>
          </div>
        </dl>
        <p className="text-xs text-gray-400">
          Note: This registry does not prove exact road ownership. It provides a
          general municipal grievance channel.
        </p>
      </section>

      {/* Punjab Local Government */}
      <section
        aria-labelledby="lg-heading"
        className="border border-gray-200 rounded-lg p-5 space-y-3"
      >
        <h2 id="lg-heading" className="text-lg font-semibold text-gray-800">
          Punjab Local Government (mSewa / PGRS)
        </h2>
        <dl className="space-y-2 text-sm text-gray-700">
          <div>
            <dt className="font-medium">mSewa grievance portal</dt>
            <dd>
              <a
                href="https://e-nigam.punjab.gov.in/LGContact/ContactUs"
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:underline break-all"
              >
                https://e-nigam.punjab.gov.in/LGContact/ContactUs
              </a>
            </dd>
          </div>
          <div>
            <dt className="font-medium">WhatsApp grievance</dt>
            <dd>87509-75975</dd>
          </div>
          <div>
            <dt className="font-medium">Punjab LG helpline</dt>
            <dd>1800-1800-0172</dd>
          </div>
          <div>
            <dt className="font-medium">Email</dt>
            <dd>
              <a
                href="mailto:pgrs.lg@punjab.gov.in"
                className="text-blue-600 hover:underline"
              >
                pgrs.lg@punjab.gov.in
              </a>
            </dd>
          </div>
          <div>
            <dt className="font-medium">Verified at</dt>
            <dd>2026-10-07</dd>
          </div>
        </dl>
        <p className="text-xs text-gray-400">
          Statewide Punjab Local Government fallback channel.
        </p>
      </section>

      {/* Disclaimer */}
      <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-sm text-amber-800">
        <strong>Disclaimer:</strong> Contact information for government
        authorities can change. Always verify through official government
        websites before relying on these details for formal submissions.
        RoadSense does not maintain real-time synchronisation with government
        portals.
      </div>
    </div>
  );
}
