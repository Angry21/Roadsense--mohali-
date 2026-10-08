/**
 * LocationPage – Redesigned for clear civic mapping & resolution.
 *
 * Implements multi-modal location resolution:
 * 1. If photo contains EXIF GPS: prioritizes photo location without friction.
 * 2. If photo lacks EXIF GPS: offers 3 clear, unblocked options:
 *    - 📍 Pin on Map: Interactive Leaflet map with Mohali sector presets ('manual').
 *    - 📱 Use Current Location: Explicit user button triggers browser GPS ('browser').
 *    - 🚫 Continue Without Location: Explicitly marks report UNROUTED ('none').
 */

import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { isWithinMohaliServiceArea, type LocationEvidence } from '@roadsense/shared';
import { useReport } from '../context/ReportContext';
import { useGeolocation } from '../hooks/useGeolocation';
import { StatusBadge } from '../components/common/StatusBadge';
import { MapLocationPicker } from '../components/location/MapLocationPicker';
import { WorkflowStepper } from '../components/common/WorkflowStepper';

export function LocationPage() {
  const navigate = useNavigate();
  const { draft, setLocation, continueUnrouted } = useReport();

  // If draft location was already set from browser, pre-populate hook
  const initialBrowserLoc = draft.location?.source === 'browser' ? draft.location : null;
  const { status: browserStatus, location: browserLoc, errorMessage: browserError, requestLocation } =
    useGeolocation(initialBrowserLoc);

  const hasExifLocation = draft.location?.source === 'exif';
  const [overrideExif, setOverrideExif] = useState(false);

  // Manual map coordinates state (defaults to SAS Nagar Mohali center)
  const [manualCoords, setManualCoords] = useState<{ lat: number; lng: number }>({
    lat: 30.7046,
    lng: 76.7179,
  });

  // Selected tab: 'map' | 'device' | 'unrouted'
  const [activeTab, setActiveTab] = useState<'map' | 'device' | 'unrouted'>('map');

  // If accessed without an image, redirect back to /capture
  useEffect(() => {
    if (!draft.image) {
      navigate('/capture', { replace: true });
    }
  }, [draft.image, navigate]);

  const handleUseLocation = (locToUse: LocationEvidence) => {
    setLocation(locToUse);
    if (draft.analysis) {
      navigate('/routing');
    } else {
      navigate('/analysis');
    }
  };

  const handleConfirmManualMapLocation = () => {
    const loc: LocationEvidence = {
      latitude: manualCoords.lat,
      longitude: manualCoords.lng,
      accuracyMeters: 25,
      capturedAt: new Date().toISOString(),
      source: 'manual',
    };
    handleUseLocation(loc);
  };

  const handleAcquireDeviceLocation = async () => {
    const acquired = await requestLocation();
    if (acquired) {
      const loc: LocationEvidence = {
        ...acquired,
        source: 'browser',
      };
      setLocation(loc);
    }
  };

  const handleUseDeviceLocation = () => {
    const currentLoc = browserLoc || (draft.location?.source === 'browser' ? draft.location : null);
    if (currentLoc) {
      handleUseLocation({
        ...currentLoc,
        source: 'browser',
      });
    }
  };

  const handleContinueWithoutLocation = () => {
    continueUnrouted();
    if (draft.analysis) {
      navigate('/routing');
    } else {
      navigate('/analysis');
    }
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      {/* Workflow Stepper */}
      <WorkflowStepper currentStep="location" />

      {/* Screen Heading */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Where is the road damage? <span className="sr-only">Road location</span>
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Add the location so we can suggest the appropriate official reporting channel.
          </p>
        </div>
        <StatusBadge status={draft.status} />
      </div>

      {/* Purpose Banner */}
      <div className="bg-blue-50/80 border border-blue-200 rounded-xl p-4 text-xs sm:text-sm text-blue-950 space-y-1">
        <p className="font-bold text-blue-900">Why does RoadSense need your location?</p>
        <p className="text-blue-800/90 leading-relaxed text-xs">
          Coordinates pinpoint the defect for municipal engineers and verify whether the grievance falls within the supported SAS Nagar / Mohali service area.
        </p>
      </div>

      {/* Main Location Resolution Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6 shadow-xs">
        {/* CASE 1: Photo EXIF GPS Detected and not overriding */}
        {hasExifLocation && draft.location && !overrideExif && (
          <div className="space-y-5">
            <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-emerald-800 font-bold text-base">
                <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-xs" aria-hidden="true">✓</span>
                <h2>Location found in photo <span className="sr-only">Photo GPS coordinates detected</span></h2>
              </div>
              <span className="bg-emerald-50 text-emerald-800 text-xs font-bold px-3 py-1 rounded-full border border-emerald-200 flex items-center gap-1.5">
                <span>📍</span> Image EXIF GPS
              </span>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              Coordinates were extracted directly from the photo’s embedded metadata. This reflects where the photo was taken rather than your current location.
            </p>

            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-3 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <span className="text-[11px] text-slate-500 block uppercase font-bold tracking-wider">Latitude</span>
                  <span className="font-mono text-slate-900 font-bold text-sm block mt-0.5">
                    {draft.location.latitude.toFixed(6)}°
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block uppercase font-bold tracking-wider">Longitude</span>
                  <span className="font-mono text-slate-900 font-bold text-sm block mt-0.5">
                    {draft.location.longitude.toFixed(6)}°
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block uppercase font-bold tracking-wider">Altitude</span>
                  <span className="text-slate-800 font-medium block mt-0.5">
                    {draft.location.altitudeMeters !== undefined
                      ? `${draft.location.altitudeMeters} metres`
                      : 'Not in EXIF'}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block uppercase font-bold tracking-wider">Timestamp</span>
                  <span className="text-slate-800 block mt-0.5">
                    {new Date(draft.location.capturedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              </div>

              {/* Mohali Service Area Check */}
              <div className="pt-2 border-t border-slate-200">
                {isWithinMohaliServiceArea(draft.location.latitude, draft.location.longitude) ? (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 text-xs text-emerald-900 flex items-center gap-2">
                    <span className="font-bold text-emerald-700">✓</span>
                    <span>
                      <strong>Supported Mohali service area:</strong> Coordinates fall inside the SAS Nagar envelope and will route to Municipal Corporation SAS Nagar.
                    </span>
                  </div>
                ) : (
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-2.5 text-xs text-amber-900 flex items-center gap-2">
                    <span className="font-bold text-amber-700">⚠</span>
                    <span>
                      <strong>Outside Mohali service area:</strong> RoadSense could not verify this location as being within the supported Mohali reporting area. This report will be unrouted with Punjab statewide fallback.
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Action Row */}
            <div className="flex flex-wrap gap-3 pt-2 items-center justify-between">
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => handleUseLocation(draft.location!)}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-xl text-sm shadow-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  aria-label="Use this location and continue to analysis"
                >
                  Use photo location & continue →
                </button>

                <button
                  type="button"
                  onClick={() => setOverrideExif(true)}
                  className="bg-white hover:bg-slate-50 text-slate-700 font-semibold px-4 py-2.5 rounded-xl text-xs border border-slate-300 shadow-xs focus:outline-none"
                >
                  📍 Change location / Pin on map
                </button>
              </div>

              <button
                type="button"
                onClick={handleContinueWithoutLocation}
                className="text-slate-500 hover:text-slate-800 text-xs font-medium underline"
                aria-label="Continue without location as unrouted report"
              >
                Continue without location
              </button>
            </div>
          </div>
        )}

        {/* CASE 2: No EXIF GPS (or user chose to override EXIF) */}
        {(!hasExifLocation || overrideExif) && (
          <div className="space-y-6">
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-slate-900">
                Photo location not available <span className="sr-only">No GPS location found in this image</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Choose how you would like to provide the road location so we can determine the official reporting channel:
              </p>
            </div>

            {/* Quick action bar */}
            <div className="flex flex-wrap gap-2 pb-1 border-b border-slate-100">
              <button
                type="button"
                onClick={handleAcquireDeviceLocation}
                className="bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold px-3 py-1.5 rounded-lg text-xs border border-slate-200 flex items-center gap-1.5 transition-colors"
                aria-label="Acquire GPS location"
              >
                <span>📱</span>
                <span>Acquire GPS location</span>
              </button>
              <button
                type="button"
                onClick={handleContinueWithoutLocation}
                className="text-slate-600 hover:text-slate-900 font-semibold px-3 py-1.5 rounded-lg text-xs border border-slate-200 hover:bg-slate-50 transition-colors"
                aria-label="Continue without location as unrouted report"
              >
                <span>🚫</span>
                <span>Continue without location as unrouted report</span>
              </button>
            </div>

            {/* 3 Clear Choice Tabs */}
            <div className="grid grid-cols-3 gap-2 bg-slate-100 p-1.5 rounded-xl text-xs font-semibold">
              <button
                type="button"
                onClick={() => setActiveTab('map')}
                className={`py-2 px-3 rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                  activeTab === 'map'
                    ? 'bg-white text-blue-700 shadow-xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>📍</span>
                <span>Pin on Map</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('device')}
                className={`py-2 px-3 rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                  activeTab === 'device'
                    ? 'bg-white text-blue-700 shadow-xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>📱</span>
                <span>Use Current Location</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('unrouted')}
                className={`py-2 px-3 rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                  activeTab === 'unrouted'
                    ? 'bg-white text-blue-700 shadow-xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>🚫</span>
                <span>Without Location</span>
              </button>
            </div>

            {/* TAB CONTENT 1: Pin Location on Map */}
            {activeTab === 'map' && (
              <div className="space-y-4 pt-1">
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-blue-900">
                  📍 <strong>Pin on Map:</strong> Choose the exact road location yourself by dragging the marker or selecting a Mohali sector below.
                </div>

                <MapLocationPicker
                  initialLat={manualCoords.lat}
                  initialLng={manualCoords.lng}
                  onLocationSelect={(lat, lng) => setManualCoords({ lat, lng })}
                />

                <div className="pt-2 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={handleConfirmManualMapLocation}
                    className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-xl text-sm shadow-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    Confirm this location & continue →
                  </button>

                  {overrideExif && (
                    <button
                      type="button"
                      onClick={() => setOverrideExif(false)}
                      className="bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold px-4 py-2.5 rounded-xl border border-slate-300"
                    >
                      Cancel (Keep photo EXIF)
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* TAB CONTENT 2: Current Device Location */}
            {(activeTab === 'device' ||
              browserStatus === 'denied' ||
              browserStatus === 'unavailable' ||
              browserStatus === 'timeout' ||
              browserStatus === 'acquired' ||
              Boolean(browserLoc)) && (
              <div className="space-y-4 pt-1">
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-950 space-y-1">
                  <p className="font-bold text-amber-900">📱 Use Current Location</p>
                  <p className="text-amber-800">
                    Use your device GPS. Only select this option if you are physically standing at the road defect right now.
                  </p>
                </div>

                {browserStatus === 'permission-not-requested' && !browserLoc && (
                  <div className="text-center py-6 space-y-3 bg-slate-50 rounded-xl border border-slate-200">
                    <button
                      type="button"
                      onClick={handleAcquireDeviceLocation}
                      className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-xl text-sm shadow-xs"
                      aria-label="Acquire GPS location"
                    >
                      📱 Acquire GPS location
                    </button>
                    <p className="text-xs text-slate-500">
                      Your browser will request permission only after you click above.
                    </p>
                  </div>
                )}

                {browserStatus === 'requesting' && (
                  <div className="text-center py-8 space-y-2">
                    <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
                    <p className="text-xs font-semibold text-slate-700">Acquiring GPS location from device…</p>
                  </div>
                )}

                {(browserStatus === 'acquired' || browserLoc) && (
                  <div className="space-y-4">
                    {(() => {
                      const loc = browserLoc || draft.location!;
                      return (
                        <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-3 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-emerald-800 flex items-center gap-1">
                              ✓ Location acquired successfully
                            </span>
                            <span className="bg-blue-50 text-blue-800 text-[11px] font-bold px-2 py-0.5 rounded-full border border-blue-200">
                              Current Device GPS
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-3">
                            <div>
                              <span className="text-[11px] text-slate-500 block uppercase font-bold">Latitude</span>
                              <span className="font-mono text-slate-900 font-bold">{loc.latitude.toFixed(6)}°</span>
                            </div>
                            <div>
                              <span className="text-[11px] text-slate-500 block uppercase font-bold">Longitude</span>
                              <span className="font-mono text-slate-900 font-bold">{loc.longitude.toFixed(6)}°</span>
                            </div>
                            <div>
                              <span className="text-[11px] text-slate-500 block uppercase font-bold">Accuracy</span>
                              <span className="text-slate-900 font-medium">± {Math.round(loc.accuracyMeters)} metres</span>
                            </div>
                          </div>
                          <div>
                            {isWithinMohaliServiceArea(loc.latitude, loc.longitude) ? (
                              <div className="text-emerald-700 font-semibold">
                                ✓ Within Mohali service area
                              </div>
                            ) : (
                              <div className="text-amber-800 font-semibold">
                                ⚠ Outside Mohali service area (will be unrouted)
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={handleUseDeviceLocation}
                        className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-xl text-sm shadow-xs"
                        aria-label="Use this location and continue to analysis"
                      >
                        Use this location and continue →
                      </button>
                      <button
                        type="button"
                        onClick={handleAcquireDeviceLocation}
                        className="bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold px-4 py-2.5 rounded-xl border border-slate-300 shadow-xs"
                        aria-label="Acquire GPS location"
                      >
                        🔄 Re-acquire GPS
                      </button>
                    </div>
                  </div>
                )}

                {(browserStatus === 'denied' || browserStatus === 'unavailable' || browserStatus === 'timeout') && (
                  <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-xs text-red-900 space-y-3">
                    <p className="font-bold">Location access was not granted.</p>
                    <p className="text-red-800">{browserError || 'Could not acquire device GPS coordinates.'}</p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleAcquireDeviceLocation}
                        className="bg-red-600 text-white font-semibold px-4 py-2 rounded-lg text-xs"
                        aria-label="Try acquiring location again"
                      >
                        Try acquiring location again
                      </button>
                      <button
                        type="button"
                        onClick={handleContinueWithoutLocation}
                        className="bg-white hover:bg-slate-50 text-slate-800 font-semibold px-4 py-2 rounded-lg text-xs border border-slate-300"
                        aria-label="Proceed unrouted without GPS"
                      >
                        Proceed unrouted without GPS
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB CONTENT 3: Continue Without Location */}
            {activeTab === 'unrouted' && (
              <div className="space-y-4 pt-1">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-700 space-y-2">
                  <h3 className="font-bold text-slate-900 text-sm">Continue Without Location (Unrouted)</h3>
                  <p>
                    RoadSense never invents fake coordinates. Without verified location data, the report will be classified as <strong>UNROUTED</strong>.
                  </p>
                  <p>
                    You will still receive a verified complaint draft and statewide helpline handoff (Punjab Local Government / 1800-1800-0172).
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleContinueWithoutLocation}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-xl text-sm shadow-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  aria-label="Confirm unrouted report"
                >
                  Confirm unrouted report →
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Back button */}
      <div className="flex items-center justify-between pt-2">
        <Link
          to="/capture"
          className="text-slate-600 hover:text-slate-900 text-xs font-semibold py-2 px-3 rounded-lg hover:bg-slate-100"
          aria-label="Back to image capture step"
        >
          ← Back to photo capture
        </Link>
        <Link
          to="/analysis"
          className="text-slate-400 hover:text-slate-700 text-xs font-semibold py-2 px-3 rounded-lg hover:bg-slate-100"
          aria-label="Back to AI damage assessment step"
        >
          ← Back to AI damage assessment
        </Link>
      </div>
    </div>
  );
}
