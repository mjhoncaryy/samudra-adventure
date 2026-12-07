import { RENTAL_CONFIG } from './config.ts';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface DeliveryQuote {
  straightLineKm: number;
  distanceKm: number;
  fee: number;
  withinRadius: boolean;
  maxKm: number;
}

const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineKm(from: LatLng, to: LatLng): number {
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function calculateDeliveryFeeFromDistance(distanceKm: number): number {
  if (distanceKm <= RENTAL_CONFIG.baseKm) {
    return RENTAL_CONFIG.baseFee;
  }
  return (
    RENTAL_CONFIG.baseFee +
    Math.ceil(distanceKm - RENTAL_CONFIG.baseKm) * RENTAL_CONFIG.perKmFee
  );
}

/**
 * PRD Section 8.3:
 * distance_km = haversine(pasir_koja, pin) * ROAD_FACTOR
 * fee = BASE_FEE if distance_km <= BASE_KM else BASE_FEE + ceil(distance_km - BASE_KM) * PER_KM_FEE
 * rejected when distance_km > MAX_KM
 */
export function getDeliveryQuote(origin: LatLng, destination: LatLng): DeliveryQuote {
  const straightLineKm = haversineKm(origin, destination);
  const rawDistanceKm = straightLineKm * RENTAL_CONFIG.roadFactor;
  const distanceKm = Math.round(rawDistanceKm * 100) / 100;
  const withinRadius = distanceKm <= RENTAL_CONFIG.maxKm;
  const fee = withinRadius ? calculateDeliveryFeeFromDistance(distanceKm) : 0;

  return {
    straightLineKm: Math.round(straightLineKm * 100) / 100,
    distanceKm,
    fee,
    withinRadius,
    maxKm: RENTAL_CONFIG.maxKm,
  };
}
