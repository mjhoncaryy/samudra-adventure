'use client';

import 'leaflet/dist/leaflet.css';
import { useEffect } from 'react';
import { Circle, CircleMarker, MapContainer, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { BASECAMP_PASIR_KOJA } from '@/lib/config/store';
import { RENTAL_CONFIG } from '@/lib/rental/config';

interface DeliveryMapProps {
  lat: number | null;
  lng: number | null;
  onSelect: (lat: number, lng: number) => void;
}

function ClickHandler({ onSelect }: { onSelect: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      const nextLat = Math.round(e.latlng.lat * 100000) / 100000;
      const nextLng = Math.round(e.latlng.lng * 100000) / 100000;
      onSelect(nextLat, nextLng);
    },
  });
  return null;
}

function RecenterOnPin({ lat, lng }: { lat: number | null; lng: number | null }) {
  const map = useMap();
  useEffect(() => {
    if (lat !== null && lng !== null) {
      map.panTo([lat, lng], { animate: false });
    }
  }, [lat, lng, map]);
  return null;
}

// Straight-line radius corresponding to MAX_KM road distance (MAX_KM / ROAD_FACTOR).
const STRAIGHT_LINE_MAX_METERS = (RENTAL_CONFIG.maxKm / RENTAL_CONFIG.roadFactor) * 1000;

export function DeliveryMap({ lat, lng, onSelect }: DeliveryMapProps) {
  const center: [number, number] =
    lat !== null && lng !== null
      ? [lat, lng]
      : [BASECAMP_PASIR_KOJA.lat, BASECAMP_PASIR_KOJA.lng];

  return (
    <div className="overflow-hidden rounded-xl border-[1.5px] border-line-strong bg-surface-2">
      <MapContainer
        center={center}
        zoom={12}
        scrollWheelZoom={false}
        className="h-[260px] sm:h-[320px] w-full"
        aria-label="Peta pilih titik pengantaran Bandung"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <ClickHandler onSelect={onSelect} />
        <RecenterOnPin lat={lat} lng={lng} />

        <Circle
          center={[BASECAMP_PASIR_KOJA.lat, BASECAMP_PASIR_KOJA.lng]}
          radius={STRAIGHT_LINE_MAX_METERS}
          pathOptions={{
            color: '#1f5fa6',
            weight: 1.5,
            dashArray: '6 6',
            fillColor: '#1f5fa6',
            fillOpacity: 0.05,
          }}
        />

        <CircleMarker
          center={[BASECAMP_PASIR_KOJA.lat, BASECAMP_PASIR_KOJA.lng]}
          radius={8}
          pathOptions={{
            color: '#172033',
            weight: 2,
            fillColor: '#256132',
            fillOpacity: 0.95,
          }}
        >
          <Popup>
            <strong>{BASECAMP_PASIR_KOJA.name}</strong>
            <br />
            Titik berangkat pengantaran
          </Popup>
        </CircleMarker>

        {lat !== null && lng !== null && (
          <CircleMarker
            center={[lat, lng]}
            radius={9}
            pathOptions={{
              color: '#ffffff',
              weight: 2.5,
              fillColor: '#1f5fa6',
              fillOpacity: 1,
            }}
          >
            <Popup>
              <strong>Titik antar dipilih</strong>
              <br />
              {lat.toFixed(5)}, {lng.toFixed(5)}
            </Popup>
          </CircleMarker>
        )}
      </MapContainer>
      <p className="m-0 border-t border-line bg-surface-2 px-3 py-2 text-xs text-muted">
        Klik pada peta untuk menandai titik pengantaran. Titik hijau adalah {BASECAMP_PASIR_KOJA.name}; garis putus-putus menandai batas perkiraan {RENTAL_CONFIG.maxKm} km.
      </p>
    </div>
  );
}
