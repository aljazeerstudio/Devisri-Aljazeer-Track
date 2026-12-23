export type LocationSettings = { lat: number; lng: number; radiusM: number; name: string };

export function getLocationSettings(): LocationSettings | null {
  const lat = Number(process.env.ATTENDANCE_CENTER_LAT || '13.6438333');
  const lng = Number(process.env.ATTENDANCE_CENTER_LNG || '79.5300278');
  const radiusM = Number(process.env.ATTENDANCE_RADIUS_M ?? 600);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const radius = Number.isFinite(radiusM) && radiusM > 0 ? radiusM : 600;
  return { lat, lng, radiusM: radius, name: 'RTIH Tirupati near Tirupati Airport' };
}

export function distanceMeters(aLat: number, aLng: number, bLat: number, bLng: number) {
  const earthRadius = 6371000;
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRadians(bLat - aLat);
  const dLng = toRadians(bLng - aLng);
  const lat1 = toRadians(aLat);
  const lat2 = toRadians(bLat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * earthRadius * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function withinRadius(lat: number, lng: number, settings: LocationSettings) {
  return distanceMeters(lat, lng, settings.lat, settings.lng) <= settings.radiusM;
}