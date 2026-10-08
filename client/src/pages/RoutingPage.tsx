/**
 * RoutingPage – Milestone 4.
 *
 * Implements Mohali Service-Area Validation & Source-Backed Complaint Routing display.
 *
 * CRITICAL TERMINOLOGY & LEGAL SAFETY INVARIANTS:
 * - This is "Service-Area Validation & Source-Backed Complaint Routing", NOT "Road Ownership Resolution".
 * - RoadSense MUST NOT claim to determine exact road ownership.
 * - A GPS point inside Mohali does NOT prove Municipal Corporation, PWD, NHAI, or contractor responsibility.
 * - The UI labels this as "Suggested complaint channel" or "Suggested official route", NEVER "Road owner" or "Responsible authority".
 * - Displays source provenance (Source URL, verification date, registry version).
 * - Displays explicit legal limitations.
 * - Fails closed: unrouted locations provide verified fallback channels without pretending routing succeeded.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useReport } from '../context/ReportContext';
import { apiClient, ApiClientError } from '../services/apiClient';
import { StatusBadge } from '../components/common/StatusBadge';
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

  // State: No location was attached (user clicked Continue without location in Location step)
  const isWithoutLocation = !draft.location;

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      {/* Header and status */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Suggested official route</h1>
          <p className="text-sm text-gray-600 mt-0.5">
            Service-area validation &amp; source-backed official channel suggestion
          </p>
        </div>
        <StatusBadge status={draft.status} />
      </div>

      {/* GPS Location Evidence Card */}
      <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
            GPS Location Evidence
          </h2>
          {draft.location?.source && (
            <span
              className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                draft.location.source === 'exif'
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                  : 'bg-blue-100 text-blue-800 border border-blue-200'
              }`}
            >
              {draft.location.source === 'exif' ? '📍 Photo EXIF GPS' : '📱 Current Device GPS'}
            </span>
          )}
        </div>
        {draft.location ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <div>
              <span className="text-xs text-gray-500 block">Latitude</span>
              <span className="font-mono text-gray-900 font-medium">
                {draft.location.latitude.toFixed(6)}°
              </span>
            </div>
            <div>
              <span className="text-xs text-gray-500 block">Longitude</span>
              <span className="font-mono text-gray-900 font-medium">
                {draft.location.longitude.toFixed(6)}°
              </span>
            </div>
            <div>
              <span className="text-xs text-gray-500 block">Accuracy</span>
              <span className="text-gray-900 font-medium">
                ± {Math.round(draft.location.accuracyMeters)}m
              </span>
            </div>
            <div>
              <span className="text-xs text-gray-500 block">Altitude</span>
              <span className="text-gray-900 font-medium">
                {draft.location.altitudeMeters !== undefined
                  ? `${draft.location.altitudeMeters}m`
                  : '—'}
              </span>
            </div>
          </div>
        ) : (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800">
            ⚠ No GPS coordinates were attached to this report (unrouted report).
          </div>
        )}
      </div>

      {/* Loading state */}
      {isLoading && (
        <div
          role="status"
          aria-live="polite"
          className="bg-white border border-gray-200 rounded-xl p-8 text-center space-y-4 shadow-sm"
        >
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-gray-800">
              Validating supported service area…
            </h2>
            <p className="text-sm text-gray-500 max-w-sm mx-auto">
              Checking coordinates against official Mohali boundary and resolving source-backed
              complaint channels.
            </p>
          </div>
        </div>
      )}

      {/* Unexpected network/system error banner */}
      {!isLoading && errorMessage && (
        <div className="bg-red-50 border border-red-300 rounded-xl p-5 space-y-3 text-sm text-red-900">
          <div className="flex items-start gap-2">
            <span className="text-red-600 font-bold" aria-hidden="true">
              ⚠
            </span>
            <div>
              <p className="font-semibold">Unable to evaluate route</p>
              <p className="mt-0.5">{errorMessage}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRetry}
            className="bg-red-600 hover:bg-red-700 text-white font-medium px-4 py-2 rounded-lg text-sm shadow-sm"
          >
            Retry routing evaluation
          </button>
        </div>
      )}

      {/* Case 1: Without Location (Explicit Unrouted state) */}
      {!isLoading && isWithoutLocation && (
        <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-5 shadow-sm">
          <div className="border-b border-gray-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="text-xl" aria-hidden="true">
                ℹ️
              </span>
              <h2 className="text-lg font-bold text-gray-900">Unrouted: No GPS attached</h2>
            </div>
            <p className="text-sm text-gray-600 mt-1">
              Because no coordinates were provided, RoadSense cannot verify the municipal service
              area. You may use official state-wide grievance channels.
            </p>
          </div>

          {/* Important limitation alert */}
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-xs text-amber-900 space-y-1">
            <p className="font-semibold">Important Limitation</p>
            <p>
              RoadSense suggests official complaint channels only. This suggestion does not prove
              exact road ownership or legal responsibility.
            </p>
          </div>

          {/* Verified Fallback Channels */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-gray-800">
              Verified Statewide Fallback Channels
            </h3>
            <div className="space-y-2">
              <div className="border border-gray-200 rounded-lg p-3 bg-gray-50 flex items-center justify-between">
                <div>
                  <p className="font-medium text-sm text-gray-900">mSewa Grievance Portal</p>
                  <p className="text-xs text-gray-500">Punjab Local Government online portal</p>
                </div>
                <a
                  href="https://e-nigam.punjab.gov.in/LGContact/ContactUs"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-blue-600 hover:bg-blue-700 text-white font-medium px-3.5 py-1.5 rounded-lg text-xs"
                >
                  Open Portal ↗
                </a>
              </div>
              <div className="border border-gray-200 rounded-lg p-3 bg-gray-50 flex items-center justify-between">
                <div>
                  <p className="font-medium text-sm text-gray-900">Punjab LG Helpline</p>
                  <p className="text-xs text-gray-500">Toll-free telephone assistance</p>
                </div>
                <span className="font-mono text-sm font-bold text-gray-800">1800-1800-0172</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/complaint"
              onClick={handleContinue}
              className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-lg text-sm shadow-sm"
            >
              Continue to complaint draft →
            </Link>
          </div>
        </div>
      )}

      {/* Case 2: Successfully Routed */}
      {!isLoading && routeResponse?.status === 'routed' && (
        <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-5 shadow-sm">
          {/* Main Route Card */}
          <div className="border-b border-gray-100 pb-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase px-2.5 py-1 bg-green-100 text-green-800 rounded-full">
                Supported Area Verified
              </span>
              <span className="text-xs text-gray-400">Registry v{routeResponse.source.registryVersion}</span>
            </div>

            <div>
              <span className="text-xs text-gray-500 block uppercase font-medium">
                Suggested Complaint Channel
              </span>
              <h2 className="text-xl font-bold text-gray-900">{routeResponse.route.authorityName}</h2>
            </div>

            {/* Official channel action */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-sm text-blue-950">
                  {routeResponse.route.channel.label}
                </p>
                <p className="text-xs text-blue-800">
                  Channel type:{' '}
                  <span className="capitalize font-medium">{routeResponse.route.channel.type}</span>
                </p>
              </div>

              {routeResponse.route.channel.url && (
                <a
                  href={routeResponse.route.channel.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-lg text-xs shadow-sm inline-flex items-center gap-1.5 self-start sm:self-auto"
                >
                  <span>Open official portal</span>
                  <span>↗</span>
                </a>
              )}

              {routeResponse.route.channel.value && !routeResponse.route.channel.url && (
                <span className="font-mono text-sm font-bold text-gray-900 bg-white px-3 py-1.5 rounded border border-blue-200">
                  {routeResponse.route.channel.value}
                </span>
              )}
            </div>
          </div>

          {/* Why this route? */}
          <div className="space-y-1 text-sm">
            <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Why this route?
            </h3>
            <p className="text-gray-800 bg-gray-50 p-3 rounded-lg border border-gray-100 text-sm">
              {routeResponse.reason}
            </p>
          </div>

          {/* Verified Source & Provenance */}
          <div className="space-y-1 text-sm">
            <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Official Source &amp; Provenance
            </h3>
            <div className="bg-gray-50 p-3 rounded-lg border border-gray-100 text-xs text-gray-700 space-y-1">
              <p>
                <span className="font-semibold text-gray-900">Source ID:</span>{' '}
                {routeResponse.source.sourceId}
              </p>
              <p className="truncate">
                <span className="font-semibold text-gray-900">Verified URL:</span>{' '}
                <a
                  href={routeResponse.source.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 hover:underline"
                >
                  {routeResponse.source.sourceUrl}
                </a>
              </p>
              <p>
                <span className="font-semibold text-gray-900">Last Verified:</span>{' '}
                {routeResponse.source.verifiedAt}
              </p>
            </div>
          </div>

          {/* Legal Limitations Notice */}
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-xs text-amber-950 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-amber-900">
              <span aria-hidden="true">⚠</span>
              <h4>Important Limitations</h4>
            </div>
            <ul className="list-disc list-inside space-y-0.5 text-amber-900 pl-1">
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
              className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-lg text-sm shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
              aria-label="Continue to complaint draft"
            >
              Continue to complaint draft →
            </Link>

            <button
              type="button"
              disabled={isLoading}
              onClick={handleRetry}
              className="bg-gray-100 hover:bg-gray-200 text-gray-800 font-medium px-4 py-2.5 rounded-lg text-sm border border-gray-300"
              aria-label="Re-evaluate route"
            >
              Re-check route
            </button>
          </div>
        </div>
      )}

      {/* Case 3: Unrouted (outside boundary, ambiguous circle, or uncertain) */}
      {!isLoading && routeResponse?.status === 'unrouted' && (
        <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-5 shadow-sm">
          <div className="border-b border-gray-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="text-xl" aria-hidden="true">
                ℹ️
              </span>
              <h2 className="text-lg font-bold text-gray-900">
                Location outside supported municipal area
              </h2>
            </div>
            <p className="text-sm text-amber-800 bg-amber-50 p-3 rounded-lg border border-amber-200 mt-2">
              {routeResponse.reason}
            </p>
          </div>

          {/* Explanation */}
          <div className="text-xs text-gray-600 space-y-1">
            <p className="font-semibold text-gray-700">What does this mean?</p>
            <p>
              RoadSense will not fabricate or guess a municipal road owner. When coordinates fall
              outside the supported area or accuracy uncertainty crosses the service envelope, the
              system fails closed.
            </p>
          </div>

          {/* Verified Fallback Channels */}
          {routeResponse.fallbackChannels && routeResponse.fallbackChannels.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-gray-800">
                Verified Fallback Complaint Channels
              </h3>
              <div className="space-y-2">
                {routeResponse.fallbackChannels.map((fb, idx) => (
                  <div
                    key={idx}
                    className="border border-gray-200 rounded-lg p-3 bg-gray-50 flex items-center justify-between"
                  >
                    <div>
                      <p className="font-medium text-sm text-gray-900">{fb.channel.label}</p>
                      <p className="text-xs text-gray-500">
                        {fb.authorityName} · Verified {fb.verifiedAt}
                      </p>
                    </div>
                    {fb.channel.url ? (
                      <a
                        href={fb.channel.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="bg-blue-600 hover:bg-blue-700 text-white font-medium px-3.5 py-1.5 rounded-lg text-xs"
                      >
                        Open Portal ↗
                      </a>
                    ) : (
                      <span className="font-mono text-xs font-bold text-gray-800">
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
              className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-lg text-sm shadow-sm"
            >
              Continue to complaint draft →
            </Link>

            <button
              type="button"
              onClick={handleRetry}
              className="bg-gray-100 hover:bg-gray-200 text-gray-800 font-medium px-4 py-2.5 rounded-lg text-sm border border-gray-300"
            >
              Re-check route
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between pt-2">
        <Link
          to="/location"
          className="text-gray-600 hover:text-gray-900 text-sm font-medium py-2 px-3 rounded hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          ← Back to location
        </Link>
        <Link
          to="/analysis"
          className="text-gray-400 hover:text-gray-700 text-xs py-2 px-3 rounded hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          ← Back to analysis
        </Link>
      </div>
    </div>
  );
}
