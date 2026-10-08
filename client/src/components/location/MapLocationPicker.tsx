/**
 * Interactive Leaflet / OpenStreetMap Location Picker for Mohali.
 *
 * Allows user to:
 * 1. Click on the map or drag the marker to pick coordinates.
 * 2. Select from curated Mohali sector presets (Phase 7, Sector 62, Phase 3B2, Airport Road, etc.).
 * 3. Fall back gracefully in non-DOM / test environments.
 */

import { useEffect, useRef, useState } from 'react';
import { isWithinMohaliServiceArea } from '@roadsense/shared';

// Import leaflet CSS and JS dynamically or safely
import 'leaflet/dist/leaflet.css';

interface MapLocationPickerProps {
  initialLat?: number;
  initialLng?: number;
  onLocationSelect: (lat: number, lng: number) => void;
}

const MOHALI_PRESETS = [
  { name: 'Sector 62 (Phase 8 / City Centre)', lat: 30.7046, lng: 76.7179 },
  { name: 'Phase 7 (Commercial Belt / Sector 61)', lat: 30.7182, lng: 76.7118 },
  { name: 'Phase 3B2 (Main Market)', lat: 30.7208, lng: 76.7214 },
  { name: 'Airport Road (PR-7 Mohali)', lat: 30.6653, lng: 76.7329 },
  { name: 'Industrial Area Phase 8', lat: 30.7114, lng: 76.7025 },
  { name: 'Sector 70 (Residential)', lat: 30.7011, lng: 76.7088 },
];

export function MapLocationPicker({
  initialLat = 30.7046,
  initialLng = 76.7179,
  onLocationSelect,
}: MapLocationPickerProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markerInstanceRef = useRef<any>(null);

  const [selectedLat, setSelectedLat] = useState(initialLat);
  const [selectedLng, setSelectedLng] = useState(initialLng);
  const [isLeafletReady, setIsLeafletReady] = useState(false);

  // Initialize Leaflet map
  useEffect(() => {
    let isMounted = true;

    async function initMap() {
      if (!mapContainerRef.current) return;

      try {
        const L = await import('leaflet');

        // Fix leaflet marker icon path issue in Vite
        delete (L.Icon.Default.prototype as any)._getIconUrl;
        L.Icon.Default.mergeOptions({
          iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
          iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
          shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
        });

        if (!isMounted || !mapContainerRef.current) return;

        // Clean up previous instance if any
        if (mapInstanceRef.current) {
          mapInstanceRef.current.remove();
        }

        const map = L.map(mapContainerRef.current).setView([selectedLat, selectedLng], 14);
        mapInstanceRef.current = map;

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 19,
        }).addTo(map);

        const marker = L.marker([selectedLat, selectedLng], { draggable: true }).addTo(map);
        markerInstanceRef.current = marker;

        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          const lat = parseFloat(pos.lat.toFixed(6));
          const lng = parseFloat(pos.lng.toFixed(6));
          setSelectedLat(lat);
          setSelectedLng(lng);
          onLocationSelect(lat, lng);
        });

        map.on('click', (e: any) => {
          const lat = parseFloat(e.latlng.lat.toFixed(6));
          const lng = parseFloat(e.latlng.lng.toFixed(6));
          marker.setLatLng([lat, lng]);
          setSelectedLat(lat);
          setSelectedLng(lng);
          onLocationSelect(lat, lng);
        });

        setIsLeafletReady(true);
      } catch (err) {
        console.warn('[MapLocationPicker] Leaflet initialization skipped or unavailable:', err);
      }
    }

    void initMap();

    return () => {
      isMounted = false;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePresetSelect = (presetLat: number, presetLng: number) => {
    setSelectedLat(presetLat);
    setSelectedLng(presetLng);
    onLocationSelect(presetLat, presetLng);

    if (mapInstanceRef.current && markerInstanceRef.current) {
      mapInstanceRef.current.setView([presetLat, presetLng], 15);
      markerInstanceRef.current.setLatLng([presetLat, presetLng]);
    }
  };

  const isInsideMohali = isWithinMohaliServiceArea(selectedLat, selectedLng);

  return (
    <div className="space-y-4">
      {/* Mohali Sector Quick Presets */}
      <div>
        <label className="text-xs font-semibold text-gray-700 block mb-1.5 uppercase tracking-wide">
          Quick Mohali Locations (Tap to Select)
        </label>
        <div className="flex flex-wrap gap-1.5">
          {MOHALI_PRESETS.map((p) => (
            <button
              key={p.name}
              type="button"
              onClick={() => handlePresetSelect(p.lat, p.lng)}
              className="text-xs bg-gray-100 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300 border border-gray-200 text-gray-700 px-2.5 py-1.5 rounded-md transition-colors"
            >
              📍 {p.name}
            </button>
          ))}
        </div>
      </div>

      {/* Map Canvas */}
      <div className="border border-gray-300 rounded-lg overflow-hidden shadow-inner relative">
        <div
          ref={mapContainerRef}
          style={{ height: '260px', width: '100%', minHeight: '260px' }}
          className="bg-gray-100 z-0"
          data-testid="interactive-map-container"
        />
        {!isLeafletReady && (
          <div className="absolute inset-0 bg-gray-50 flex items-center justify-center text-xs text-gray-500">
            <span>Loading interactive Mohali map…</span>
          </div>
        )}
      </div>
      <p className="text-xs text-gray-500 italic">
        💡 Tip: Tap anywhere on the map or drag the red marker to pinpoint the exact location.
      </p>

      {/* Coordinates readout and service envelope badge */}
      <div className="bg-gray-50 p-3 rounded-lg border border-gray-200 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div>
          <span className="text-gray-500 block uppercase font-medium">Selected Pin Coordinates</span>
          <span className="font-mono text-gray-900 font-semibold text-sm">
            {selectedLat.toFixed(6)}° N, {selectedLng.toFixed(6)}° E
          </span>
        </div>
        <div>
          {isInsideMohali ? (
            <span className="bg-emerald-100 text-emerald-800 font-semibold px-2.5 py-1 rounded-full flex items-center gap-1">
              ✓ Inside Mohali Service Area
            </span>
          ) : (
            <span className="bg-amber-100 text-amber-800 font-semibold px-2.5 py-1 rounded-full flex items-center gap-1">
              ⚠ Outside Mohali (Will be unrouted)
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
