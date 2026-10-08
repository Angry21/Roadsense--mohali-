/**
 * LocationPage – Milestone 2 & Demonstration Hardening.
 *
 * Implements flexible location resolution:
 * 1. If photo contains EXIF GPS: prioritizes photo location without friction.
 * 2. If photo lacks EXIF GPS: offers 3 clear, unblocked options:
 *    - Option 1 (📍 Pin location on map): User pins coordinates on interactive Mohali map ('manual').
 *    - Option 2 (📱 Use current device location): Explicit user click triggers browser GPS ('browser').
 *    - Option 3 (Continue without location): Explicitly marks report UNROUTED ('none').
 *
 * CRITICAL INVARIANTS:
 * - NEVER silently assume current device location is where an existing photo was taken.
 * - Never fabricate default Mohali coordinates on location failure.
 * - Never use IP geolocation as a silent fallback.
 * - Going back returns to /analysis or /capture with draft preserved.
 */

import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { isWithinMohaliServiceArea, type LocationEvidence } from '@roadsense/shared';
import { useReport } from '../context/ReportContext';
import { useGeolocation } from '../hooks/useGeolocation';
import { StatusBadge } from '../components/common/StatusBadge';
import { MapLocationPicker } from '../components/location/MapLocationPicker';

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

  // Selected tab if no EXIF (or if overriding EXIF): 'map' | 'device' | 'unrouted'
  const [activeTab, setActiveTab] = useState<'map' | 'device' | 'unrouted'>('map');

  // If user accesses /location directly without an image, redirect back to /capture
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
      {/* Header and status */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Road location</h1>
          <p className="text-sm text-gray-600 mt-0.5">
            Step 2 · Coordinates pinpoint the defect for municipal routing
          </p>
        </div>
        <StatusBadge status={draft.status} />
      </div>

      {/* Purpose explanation */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm text-blue-900 space-y-1">
        <p className="font-semibold">Why does RoadSense need your location?</p>
        <p className="text-blue-800">
          RoadSense uses GPS coordinates to determine the appropriate Mohali
          complaint authority and provide verifiable location evidence to municipal
          engineers.
        </p>
      </div>

      {/* Main Location Card */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-5 shadow-sm">
        {/* CASE 1: Photo EXIF GPS Detected and not overriding */}
        {hasExifLocation && draft.location && !overrideExif && (
          <div className="space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 text-emerald-700 font-semibold">
                <span className="text-lg" aria-hidden="true">✓</span>
                <h2>Photo GPS coordinates detected</h2>
              </div>
              <span className="bg-emerald-100 text-emerald-800 text-xs font-semibold px-2.5 py-1 rounded-full flex items-center gap-1">
                <span>📍</span> Image EXIF GPS
              </span>
            </div>

            <p className="text-xs text-gray-500">
              Coordinates were extracted directly from the photo’s embedded EXIF metadata.
              This represents where the photo was taken.
            </p>

            <div className="bg-gray-50 rounded-lg p-4 border border-gray-200 space-y-2 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="text-xs text-gray-500 block uppercase font-medium">Latitude</span>
                  <span className="font-mono text-gray-900 font-medium">
                    {draft.location.latitude.toFixed(6)}°
                  </span>
                </div>
                <div>
                  <span className="text-xs text-gray-500 block uppercase font-medium">Longitude</span>
                  <span className="font-mono text-gray-900 font-medium">
                    {draft.location.longitude.toFixed(6)}°
                  </span>
                </div>
                <div>
                  <span className="text-xs text-gray-500 block uppercase font-medium">Altitude</span>
                  <span className="text-gray-900">
                    {draft.location.altitudeMeters !== undefined
                      ? `${draft.location.altitudeMeters} metres`
                      : 'Not recorded in EXIF'}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-gray-500 block uppercase font-medium">Photo Timestamp</span>
                  <span className="text-gray-900 text-xs">
                    {new Date(draft.location.capturedAt).toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Mohali Service Area Check */}
              <div className="pt-2">
                {isWithinMohaliServiceArea(draft.location.latitude, draft.location.longitude) ? (
                  <div className="bg-emerald-50 border border-emerald-300 rounded p-2.5 text-xs text-emerald-900 flex items-center gap-2">
                    <span className="font-bold text-emerald-700">✓</span>
                    <span>
                      <strong>Supported Mohali service area</strong> — coordinates fall inside
                      SAS Nagar / Mohali service envelope and will route to Municipal Corporation SAS Nagar.
                    </span>
                  </div>
                ) : (
                  <div className="bg-amber-50 border border-amber-300 rounded p-2.5 text-xs text-amber-900 flex items-center gap-2">
                    <span className="font-bold text-amber-700">⚠</span>
                    <span>
                      <strong>Outside Mohali service area</strong> — coordinates fall outside
                      SAS Nagar envelope. This report will be treated as unrouted with Punjab statewide fallback.
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-2 items-center justify-between">
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => handleUseLocation(draft.location!)}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-lg text-sm shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                  aria-label="Use this location and continue to analysis"
                >
                  Use photo location & continue →
                </button>

                <button
                  type="button"
                  onClick={() => setOverrideExif(true)}
                  className="bg-gray-100 hover:bg-gray-200 text-gray-800 font-medium px-4 py-2.5 rounded-lg text-sm border border-gray-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  📍 Change location / Pin on map
                </button>
              </div>

              <button
                type="button"
                onClick={handleContinueWithoutLocation}
                className="text-gray-500 hover:text-gray-800 text-xs underline"
                aria-label="Continue without location as unrouted report"
              >
                Continue without location
              </button>
            </div>
          </div>
        )}

        {/* CASE 2: No EXIF GPS (or user chose to override EXIF) */}
        {(!hasExifLocation || overrideExif) && (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-gray-900">No GPS location found in this image</h2>
              <p className="text-sm text-gray-600">
                Where was this photo taken? Because this photo does not have embedded GPS metadata, choose how you would like to provide the road location:
              </p>
            </div>

            {/* Quick action bar */}
            <div className="flex flex-wrap gap-2 pb-1 border-b border-gray-100">
              <button
                type="button"
                onClick={handleAcquireDeviceLocation}
                className="bg-gray-100 hover:bg-gray-200 text-gray-800 font-medium px-3.5 py-1.5 rounded-lg text-xs border border-gray-300 flex items-center gap-1.5"
                aria-label="Acquire GPS location"
              >
                <span>📱</span>
                <span>Acquire GPS location</span>
              </button>
              <button
                type="button"
                onClick={handleContinueWithoutLocation}
                className="text-gray-600 hover:text-gray-800 font-medium px-3.5 py-1.5 rounded-lg text-xs border border-gray-200 hover:bg-gray-50"
                aria-label="Continue without location as unrouted report"
              >
                <span>🚫</span>
                <span>Continue without location as unrouted report</span>
              </button>
            </div>

            {/* 3 Choices Tabs */}
            <div className="grid grid-cols-3 gap-2 bg-gray-100 p-1.5 rounded-lg text-xs font-semibold">
              <button
                type="button"
                onClick={() => setActiveTab('map')}
                className={`py-2 px-3 rounded-md transition-colors flex items-center justify-center gap-1.5 ${
                  activeTab === 'map'
                    ? 'bg-white text-blue-700 shadow-sm font-bold'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <span>📍</span>
                <span>Pin on Map</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('device')}
                className={`py-2 px-3 rounded-md transition-colors flex items-center justify-center gap-1.5 ${
                  activeTab === 'device'
                    ? 'bg-white text-blue-700 shadow-sm font-bold'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <span>📱</span>
                <span>Current Device</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('unrouted')}
                className={`py-2 px-3 rounded-md transition-colors flex items-center justify-center gap-1.5 ${
                  activeTab === 'unrouted'
                    ? 'bg-white text-blue-700 shadow-sm font-bold'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <span>🚫</span>
                <span>No Location</span>
              </button>
            </div>

            {/* TAB CONTENT 1: Pin Location on Map */}
            {activeTab === 'map' && (
              <div className="space-y-4 pt-1">
                <div className="bg-blue-50 border border-blue-200 rounded p-3 text-xs text-blue-800">
                  📍 <strong>Option 1: Pin on Mohali Map</strong> · Move the marker or pick a landmark sector below to specify where the defect is located.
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
                    className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-lg text-sm shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                  >
                    Confirm this location & continue →
                  </button>

                  {overrideExif && (
                    <button
                      type="button"
                      onClick={() => setOverrideExif(false)}
                      className="bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-medium px-4 py-2.5 rounded-lg border border-gray-300"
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
                <div className="bg-amber-50 border border-amber-200 rounded p-3 text-xs text-amber-900 space-y-1">
                  <p className="font-semibold">📱 Option 2: Use Current Device Location</p>
                  <p>
                    This option uses your phone or computer’s live GPS coordinates. Only use this if you are currently standing next to the road defect.
                  </p>
                </div>

                {browserStatus === 'permission-not-requested' && !browserLoc && (
                  <div className="text-center py-4 space-y-3">
                    <button
                      type="button"
                      onClick={handleAcquireDeviceLocation}
                      className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-lg text-sm shadow-sm"
                      aria-label="Acquire GPS location"
                    >
                      📱 Acquire GPS location
                    </button>
                    <p className="text-xs text-gray-500">
                      Your browser will request location permission when you click.
                    </p>
                  </div>
                )}

                {browserStatus === 'requesting' && (
                  <div className="text-center py-6 space-y-2">
                    <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
                    <p className="text-sm font-medium text-gray-700">Acquiring GPS location from device…</p>
                  </div>
                )}

                {(browserStatus === 'acquired' || browserLoc) && (
                  <div className="space-y-4">
                    {(() => {
                      const loc = browserLoc || draft.location!;
                      return (
                        <div className="bg-gray-50 rounded-lg p-4 border border-gray-200 space-y-3 text-sm">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-emerald-700 flex items-center gap-1 text-xs">
                              ✓ Location acquired successfully
                            </span>
                            <span className="bg-blue-100 text-blue-800 text-xs font-semibold px-2 py-0.5 rounded-full">
                              Current Device GPS
                            </span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                            <div>
                              <span className="text-xs text-gray-500 block uppercase font-medium">Latitude</span>
                              <span className="font-mono text-gray-900 font-semibold">{loc.latitude.toFixed(6)}°</span>
                            </div>
                            <div>
                              <span className="text-xs text-gray-500 block uppercase font-medium">Longitude</span>
                              <span className="font-mono text-gray-900 font-semibold">{loc.longitude.toFixed(6)}°</span>
                            </div>
                            <div>
                              <span className="text-xs text-gray-500 block uppercase font-medium">Accuracy</span>
                              <span className="text-gray-900">± {Math.round(loc.accuracyMeters)} metres</span>
                            </div>
                          </div>
                          <div>
                            {isWithinMohaliServiceArea(loc.latitude, loc.longitude) ? (
                              <div className="text-emerald-700 text-xs font-medium">
                                ✓ Within Mohali service area
                              </div>
                            ) : (
                              <div className="text-amber-700 text-xs font-medium">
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
                        className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-lg text-sm shadow-sm"
                        aria-label="Use this location and continue to analysis"
                      >
                        Use this location and continue →
                      </button>
                      <button
                        type="button"
                        onClick={handleAcquireDeviceLocation}
                        className="bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-medium px-4 py-2.5 rounded-lg border border-gray-300"
                        aria-label="Acquire GPS location"
                      >
                        🔄 Re-acquire GPS
                      </button>
                    </div>
                  </div>
                )}

                {(browserStatus === 'denied' || browserStatus === 'unavailable' || browserStatus === 'timeout') && (
                  <div className="bg-red-50 border border-red-200 rounded p-4 text-xs text-red-900 space-y-3">
                    <p className="font-bold">Location access was not granted.</p>
                    <p>{browserError || 'Could not acquire device GPS coordinates.'}</p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleAcquireDeviceLocation}
                        className="bg-blue-600 text-white font-semibold px-4 py-2 rounded text-xs"
                        aria-label="Try acquiring location again"
                      >
                        Try acquiring location again
                      </button>
                      <button
                        type="button"
                        onClick={handleContinueWithoutLocation}
                        className="bg-gray-100 hover:bg-gray-200 text-gray-800 font-medium px-4 py-2 rounded text-xs border border-gray-300"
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
                <div className="bg-gray-50 border border-gray-200 rounded p-4 text-sm text-gray-700 space-y-2">
                  <h3 className="font-semibold text-gray-900">Continue as Unrouted Report</h3>
                  <p className="text-xs text-gray-600">
                    RoadSense never invents fake coordinates. Without verified location data, the report will be classified as <strong>UNROUTED</strong>.
                  </p>
                  <p className="text-xs text-gray-600">
                    You will still be able to generate a verified complaint draft and hand off to official Punjab grievance portals (PGRMS / 1800-1800-0172).
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleContinueWithoutLocation}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-lg text-sm shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                  aria-label="Confirm unrouted report"
                >
                  Confirm unrouted report →
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Back button navigation */}
      <div className="flex items-center justify-between pt-2">
        <Link
          to="/capture"
          className="text-gray-600 hover:text-gray-900 text-sm font-medium py-2 px-3 rounded hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          aria-label="Back to image capture step"
        >
          ← Back to photo capture
        </Link>
        <Link
          to="/analysis"
          className="text-gray-400 hover:text-gray-700 text-xs py-2 px-3 rounded hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          aria-label="Back to AI damage assessment step"
        >
          ← Back to AI damage assessment
        </Link>
      </div>
    </div>
  );
}
