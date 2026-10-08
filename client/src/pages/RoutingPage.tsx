/**
 * RoutingPage – Redesigned for authoritative civic-tech routing.
 *
 * Implements Mohali Service-Area Validation & Source-Backed Complaint Routing display.
 *
 * CRITICAL TERMINOLOGY & LEGAL SAFETY INVARIANTS:
 * - This is "Service-Area Validation & Source-Backed Complaint Routing", NOT "Road Ownership Resolution".
 * - RoadSense MUST NOT claim to determine exact road ownership.
 * - Displays source provenance (Source URL, verification date, registry version).
 * - Displays explicit legal limitations.
 * - Duplicate check UI is non-accusatory and understandable.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useReport } from '../context/ReportContext';
import { apiClient, ApiClientError } from '../services/apiClient';
import { StatusBadge } from '../components/common/StatusBadge';
import { WorkflowStepper } from '../components/common/WorkflowStepper';
import type { RouteResponse } from '@roadsense/shared';

export function RoutingPage() {
  const navigate = useNavigate();
  const { draft, startRouting, setRouting, setPersistedReportId, setDuplicate, setComplaint } = useReport();

  const [isLoading, setIsLoading] = useState(false);
  const [routeResponse, setRouteResponse] = useState<RouteResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const requestInFlightRef = useRef(false);
  const hasAutoTriggeredRef = useRef(false);

  const handleContinue = () => {
    if (draft.image && draft.analysis && draft.analysisMeta && !draft.reportId) {
      void apiClient
        .saveReport({
          image: draft.image,
          location: draft.location,
          ai: {
            analysis: draft.analysis,
            meta: draft.analysisMeta,
          },
          routing:
            draft.routing ||
            (routeResponse as any) || { status: 'unrouted', reason: 'Unrouted' },
        })
        .then((res) => {
          setPersistedReportId(res.reportId);
          setDuplicate(res.duplicate);
          if (res.complaint) {
            setComplaint(res.complaint);
          }
        })
        .catch((err: unknown) => {
          console.warn('[RoadSense] Persistence bypassed or failed:', (err as Error)?.message);
        });
    }
  };

  // If accessed without an image, redirect back to capture
  useEffect(() => {
    if (!draft.image) {
      navigate('/capture', { replace: true });
    }
  }, [draft.image, navigate]);

  const executeRouting = useCallback(async () => {
    if (!draft.location || requestInFlightRef.current) return;

    requestInFlightRef.current = true;
    setIsLoading(true);
    setErrorMessage(null);

    startRouting();

    try {
      const response = await apiClient.route({
        latitude: draft.location.latitude,
        longitude: draft.location.longitude,
        accuracyMeters: draft.location.accuracyMeters,
      });

      setRouteResponse(response);
      setRouting(response);
      setIsLoading(false);
      requestInFlightRef.current = false;
    } catch (err: unknown) {
      setIsLoading(false);
      requestInFlightRef.current = false;

      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage((err as Error)?.message || 'Routing evaluation failed.');
      }
    }
  }, [draft.location, startRouting, setRouting]);

  // Auto-trigger routing check once on initial arrival if location is available and not yet routed
  useEffect(() => {
    if (draft.location && !hasAutoTriggeredRef.current && !draft.routing) {
      hasAutoTriggeredRef.current = true;
      void executeRouting();
    }
  }, [draft.location, draft.routing, executeRouting]);

  const handleRetry = () => {
    void executeRouting();
  };

  const isWithoutLocation = !draft.location;

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      {/* Workflow Stepper */}
      <WorkflowStepper currentStep="location" />

      {/* Screen Heading */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Suggested official route
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Service-area validation &amp; source-backed official channel suggestion
          </p>
        </div>
        <StatusBadge status={draft.status} />
      </div>

      {/* Duplicate detection callout (Phase 10) */}
      {draft.duplicate?.isPossibleDuplicate && (
        <div className="bg-amber-50/90 border border-amber-300 rounded-2xl p-5 text-xs text-amber-950 space-y-2 shadow-xs">
          <div className="flex items-center gap-2 font-bold text-amber-900 text-sm">
            <span aria-hidden="true">📍</span>
            <h3>We found a nearby report that may describe the same road problem.</h3>
          </div>
          <div className="flex flex-wrap gap-3 font-semibold text-amber-900 bg-white/70 p-2.5 rounded-xl border border-amber-200">
            {draft.duplicate.distanceMeters != null && (
              <span>Approx. {Math.round(draft.duplicate.distanceMeters)} m away</span>
            )}
            <span>·</span>
            <span>Reported recently</span>
            <span>·</span>
            <span className="capitalize">{draft.analysis?.damage_type || 'Pothole'}</span>
          </div>
          <p className="text-amber-800/90 leading-relaxed">
            {draft.duplicate.reason}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Link
              to="/complaint"
              onClick={handleContinue}
              className="bg-amber-700 hover:bg-amber-800 text-white font-semibold px-4 py-2 rounded-lg text-xs"
            >
              Continue with my report
            </Link>
            <Link
              to="/history"
              className="bg-white hover:bg-amber-50 text-amber-900 font-semibold px-4 py-2 rounded-lg text-xs border border-amber-300"
            >
              View existing reports
            </Link>
          </div>
        </div>
      )}

      {/* GPS Location Evidence Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            GPS Location Evidence
          </h2>
          {draft.location?.source && (
            <span
              className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${
                draft.location.source === 'exif'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-blue-50 text-blue-800 border border-blue-200'
              }`}
            >
              {draft.location.source === 'exif' ? '📍 Photo EXIF GPS' : '📱 Current Device GPS'}
            </span>
          )}
        </div>
        {draft.location ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-[11px] text-slate-500 block uppercase font-bold">Latitude</span>
              <span className="font-mono text-slate-900 font-bold text-sm block mt-0.5">
                {draft.location.latitude.toFixed(6)}°
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block uppercase font-bold">Longitude</span>
              <span className="font-mono text-slate-900 font-bold text-sm block mt-0.5">
                {draft.location.longitude.toFixed(6)}°
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block uppercase font-bold">Accuracy</span>
              <span className="text-slate-800 font-medium block mt-0.5">
                {draft.location.source === 'manual'
                  ? 'User-selected map pin'
                  : draft.location.accuracyMeters > 0
                    ? `± ${Math.round(draft.location.accuracyMeters)}m`
                    : 'Exact / Direct'}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block uppercase font-bold">Altitude</span>
              <span className="text-slate-800 font-medium block mt-0.5">
                {draft.location.altitudeMeters !== undefined
                  ? `${draft.location.altitudeMeters}m`
                  : '—'}
              </span>
            </div>
          </div>
        ) : (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
            ⚠ No GPS coordinates were attached to this report (unrouted report).
          </div>
        )}
      </div>

      {/* Loading state */}
      {isLoading && (
        <div
          role="status"
          aria-live="polite"
          className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-4 shadow-xs"
        >
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-800">
              Validating supported service area…
            </h2>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Checking coordinates against official Mohali boundary and resolving source-backed complaint channels.
            </p>
          </div>
        </div>
      )}

      {/* Error banner */}
      {!isLoading && errorMessage && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-5 space-y-3 text-xs text-red-900">
          <div className="flex items-start gap-2">
            <span className="text-red-600 font-bold text-base" aria-hidden="true">
              ⚠
            </span>
            <div>
              <p className="font-bold text-sm">Unable to evaluate route</p>
              <p className="mt-0.5">{errorMessage}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRetry}
            className="bg-red-600 hover:bg-red-700 text-white font-semibold px-4 py-2 rounded-xl text-xs shadow-xs"
          >
            Retry routing evaluation
          </button>
        </div>
      )}

      {/* Case 1: Without Location (Explicit Unrouted state) */}
      {!isLoading && isWithoutLocation && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-xs">
          <div className="border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="text-xl" aria-hidden="true">
                ℹ️
              </span>
              <h2 className="text-lg font-bold text-slate-900">Unrouted: No GPS attached</h2>
            </div>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Because no coordinates were provided, RoadSense cannot verify the municipal service area. You may use official state-wide grievance channels.
            </p>
          </div>

          {/* Important limitation alert */}
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-950 space-y-1">
            <p className="font-bold text-amber-900">Important Limitation</p>
            <p className="text-amber-800/90 leading-relaxed">
              RoadSense suggests official complaint channels only. This suggestion does not prove exact road ownership or legal responsibility.
            </p>
          </div>

          {/* Verified Fallback Channels */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Verified Statewide Fallback Channels
            </h3>
            <div className="space-y-2">
              <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50 flex items-center justify-between">
                <div>
                  <p className="font-bold text-sm text-slate-900">mSewa Grievance Portal</p>
                  <p className="text-xs text-slate-500">Punjab Local Government online portal</p>
                </div>
                <a
                  href="https://e-nigam.punjab.gov.in/LGContact/ContactUs"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-xl text-xs shadow-xs"
                >
                  Open Portal ↗
                </a>
              </div>
              <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50 flex items-center justify-between">
                <div>
                  <p className="font-bold text-sm text-slate-900">Punjab LG Helpline</p>
                  <p className="text-xs text-slate-500">Toll-free telephone assistance</p>
                </div>
                <span className="font-mono text-sm font-bold text-slate-900">1800-1800-0172</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/complaint"
              onClick={handleContinue}
              className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-xl text-sm shadow-xs"
            >
              Continue to complaint draft →
            </Link>
          </div>
        </div>
      )}

      {/* Case 2: Successfully Routed */}
      {!isLoading && routeResponse?.status === 'routed' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-xs">
          {/* Main Route Card */}
          <div className="border-b border-slate-100 pb-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase px-3 py-1 bg-emerald-50 text-emerald-800 rounded-full border border-emerald-200">
                Supported Area Verified
              </span>
              <span className="text-xs text-slate-400 font-mono">Registry v{routeResponse.source.registryVersion}</span>
            </div>

            <div>
              <span className="text-[11px] text-slate-500 block uppercase font-bold tracking-wider">
                Suggested Complaint Channel
              </span>
              <h2 className="text-xl font-bold text-slate-900 mt-0.5">{routeResponse.route.authorityName}</h2>
            </div>

            {/* Official channel action */}
            <div className="bg-blue-50/80 border border-blue-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-bold text-sm text-blue-950">
                  {routeResponse.route.channel.label}
                </p>
                <p className="text-xs text-blue-800/90 mt-0.5">
                  Channel type:{' '}
                  <span className="capitalize font-semibold">{routeResponse.route.channel.type}</span>
                </p>
              </div>

              {routeResponse.route.channel.url && (
                <a
                  href={routeResponse.route.channel.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-xl text-xs shadow-xs inline-flex items-center gap-1.5 self-start sm:self-auto transition-colors"
                >
                  <span>Open official portal</span>
                  <span>↗</span>
                </a>
              )}

              {routeResponse.route.channel.value && !routeResponse.route.channel.url && (
                <span className="font-mono text-sm font-bold text-slate-900 bg-white px-3 py-1.5 rounded-lg border border-blue-200">
                  {routeResponse.route.channel.value}
                </span>
              )}
            </div>
          </div>

          {/* Why this route? */}
          <div className="space-y-1.5">
            <h3 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Why this route?
            </h3>
            <p className="text-slate-800 bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs sm:text-sm leading-relaxed">
              {routeResponse.reason}
            </p>
          </div>

          {/* Verified Source & Provenance */}
          <div className="space-y-1.5">
            <h3 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Official Source &amp; Provenance
            </h3>
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs text-slate-700 space-y-1">
              <p>
                <span className="font-semibold text-slate-900">Source ID:</span>{' '}
                {routeResponse.source.sourceId}
              </p>
              <p className="truncate">
                <span className="font-semibold text-slate-900">Verified URL:</span>{' '}
                <a
                  href={routeResponse.source.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 hover:underline font-mono"
                >
                  {routeResponse.source.sourceUrl}
                </a>
              </p>
              <p>
                <span className="font-semibold text-slate-900">Last Verified:</span>{' '}
                {routeResponse.source.verifiedAt}
              </p>
            </div>
          </div>

          {/* Legal Limitations Notice */}
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-950 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-amber-900">
              <span aria-hidden="true">⚠</span>
              <h4>Important Limitations</h4>
            </div>
            <ul className="list-disc list-inside space-y-1 text-amber-900/90 pl-1 leading-relaxed">
              {routeResponse.limitations.map((limit, idx) => (
                <li key={idx}>{limit}</li>
              ))}
            </ul>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/complaint"
              onClick={handleContinue}
              className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-xl text-sm shadow-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              aria-label="Continue to complaint draft"
            >
              Continue to complaint draft →
            </Link>

            <button
              type="button"
              disabled={isLoading}
              onClick={handleRetry}
              className="bg-white hover:bg-slate-50 text-slate-700 font-semibold px-4 py-2.5 rounded-xl text-xs border border-slate-300 shadow-xs"
              aria-label="Re-evaluate route"
            >
              Re-check route
            </button>
          </div>
        </div>
      )}

      {/* Case 3: Unrouted (outside boundary) */}
      {!isLoading && routeResponse?.status === 'unrouted' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-xs">
          <div className="border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="text-xl" aria-hidden="true">
                ℹ️
              </span>
              <h2 className="text-lg font-bold text-slate-900">
                Location outside supported municipal area
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-amber-900 bg-amber-50 p-3.5 rounded-xl border border-amber-200 mt-2.5 leading-relaxed">
              {routeResponse.reason}
            </p>
          </div>

          <div className="text-xs text-slate-600 space-y-1 leading-relaxed">
            <p className="font-bold text-slate-800">What does this mean?</p>
            <p>
              RoadSense will not fabricate or guess a municipal road owner. When coordinates fall outside the supported area or accuracy uncertainty crosses the service envelope, the system fails closed.
            </p>
          </div>

          {/* Verified Fallback Channels */}
          {routeResponse.fallbackChannels && routeResponse.fallbackChannels.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Verified Fallback Complaint Channels
              </h3>
              <div className="space-y-2">
                {routeResponse.fallbackChannels.map((fb, idx) => (
                  <div
                    key={idx}
                    className="border border-slate-200 rounded-xl p-3.5 bg-slate-50 flex items-center justify-between"
                  >
                    <div>
                      <p className="font-bold text-sm text-slate-900">{fb.channel.label}</p>
                      <p className="text-xs text-slate-500">
                        {fb.authorityName} · Verified {fb.verifiedAt}
                      </p>
                    </div>
                    {fb.channel.url ? (
                      <a
                        href={fb.channel.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-xl text-xs shadow-xs"
                      >
                        Open Portal ↗
                      </a>
                    ) : (
                      <span className="font-mono text-xs font-bold text-slate-900">
                        {fb.channel.value}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/complaint"
              onClick={handleContinue}
              className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-xl text-sm shadow-xs"
            >
              Continue to complaint draft →
            </Link>

            <button
              type="button"
              onClick={handleRetry}
              className="bg-white hover:bg-slate-50 text-slate-700 font-semibold px-4 py-2.5 rounded-xl text-xs border border-slate-300 shadow-xs"
            >
              Re-check route
            </button>
          </div>
        </div>
      )}

      {/* Navigation Links */}
      <div className="flex items-center justify-between pt-2">
        <Link
          to="/location"
          className="text-slate-600 hover:text-slate-900 text-xs font-semibold py-2 px-3 rounded-lg hover:bg-slate-100"
        >
          ← Back to location
        </Link>
        <Link
          to="/analysis"
          className="text-slate-400 hover:text-slate-700 text-xs font-semibold py-2 px-3 rounded-lg hover:bg-slate-100"
        >
          ← Back to analysis
        </Link>
      </div>
    </div>
  );
}
