/**
 * Streetlight Care — Geographic Registry & Municipal Boundaries
 * Covering full Belagavi (Belgaum) City, Karnataka, India
 * Official Urban Local Body: City Corporation Belagavi (CCB) / Belagavi Mahanagara Palike
 * 
 * Sourced from official Karnataka Municipal Reforms Cell / OpenStreetMap Administrative Boundary.
 */

import { calculateDistanceKm } from './index.js';

export interface LocalityInfo {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  isStudyArea?: boolean;
  wardNumber?: number;
}

export interface CityGeographicConfig {
  id: string;
  name: string;
  fullName: string;
  district: string;
  state: string;
  centerLatitude: number;
  centerLongitude: number;
  defaultZoom: number;
  boundingRadiusKm: number;
  boundingBox: {
    minLat: number;
    maxLat: number;
    minLng: number;
    maxLng: number;
  };
  localities: LocalityInfo[];
}

/**
 * Belagavi City Corporation (Belgaum) Geographic Configuration
 * Center point: Rani Chennamma Circle / City Corporation HQ (15.8569° N, 74.5114° E)
 */
export const BELAGAVI_CITY_CONFIG: CityGeographicConfig = {
  id: 'belagavi',
  name: 'Belagavi',
  fullName: 'Belagavi City Corporation (Belgaum)',
  district: 'Belagavi',
  state: 'Karnataka',
  centerLatitude: 15.8569,
  centerLongitude: 74.5114,
  defaultZoom: 12.5,
  boundingRadiusKm: 18.0, // 18 km covers all 58 wards, cantonment, Macche, Kakati & Sambra
  boundingBox: {
    minLat: 15.7800, // South: Peeranwadi / Macche / Udyambag
    maxLat: 15.9350, // North: Kakati / Kangrali / NH48
    minLng: 74.4350, // West: Mandoli / Macche Industrial / Cantonment border
    maxLng: 74.5850, // East: Kanabargi / Sambra / Airport road / Auto Nagar
  },
  localities: [
    {
      id: 'macche',
      name: 'Macche',
      latitude: 15.8617,
      longitude: 74.4578,
      isStudyArea: true,
      wardNumber: 52,
    },
    {
      id: 'tilakwadi',
      name: 'Tilakwadi',
      latitude: 15.8425,
      longitude: 74.5085,
      wardNumber: 38,
    },
    {
      id: 'shahapur',
      name: 'Shahapur',
      latitude: 15.8360,
      longitude: 74.5160,
      wardNumber: 44,
    },
    {
      id: 'vadgaon',
      name: 'Vadgaon',
      latitude: 15.8310,
      longitude: 74.5020,
      wardNumber: 47,
    },
    {
      id: 'camp',
      name: 'Belagavi Camp / Fort',
      latitude: 15.8590,
      longitude: 74.5200,
      wardNumber: 15,
    },
    {
      id: 'nehrunagar',
      name: 'Nehru Nagar / KLE',
      latitude: 15.8850,
      longitude: 74.5150,
      wardNumber: 8,
    },
    {
      id: 'autonagar',
      name: 'Auto Nagar / Kanabargi',
      latitude: 15.8750,
      longitude: 74.5550,
      wardNumber: 4,
    },
    {
      id: 'udyambag',
      name: 'Udyambag / Angol',
      latitude: 15.8250,
      longitude: 74.4850,
      wardNumber: 50,
    },
    {
      id: 'peeranwadi',
      name: 'Peeranwadi',
      latitude: 15.8450,
      longitude: 74.4650,
      wardNumber: 51,
    },
    {
      id: 'kakati',
      name: 'Kakati',
      latitude: 15.9250,
      longitude: 74.5250,
      wardNumber: 1,
    },
    {
      id: 'hindwadi',
      name: 'Hindwadi',
      latitude: 15.8490,
      longitude: 74.4980,
      wardNumber: 36,
    },
    {
      id: 'khasbag',
      name: 'Khasbag',
      latitude: 15.8290,
      longitude: 74.5120,
      wardNumber: 48,
    },
  ],
};

/**
 * City Registry enabling seamless multi-city support in future phases.
 */
export const CITY_REGISTRY: Record<string, CityGeographicConfig> = {
  belagavi: BELAGAVI_CITY_CONFIG,
};

/**
 * Evaluates whether coordinates fall within the city's municipal boundary perimeter.
 */
export function isWithinCityBoundary(
  latitude: number,
  longitude: number,
  cityId = 'belagavi'
): { isInside: boolean; distanceKm: number; city: CityGeographicConfig; closestLocality: LocalityInfo | null } {
  const city = CITY_REGISTRY[cityId] || BELAGAVI_CITY_CONFIG;
  const distanceKm = calculateDistanceKm(
    city.centerLatitude,
    city.centerLongitude,
    latitude,
    longitude
  );

  // Check bounding box and bounding radius
  const inBBox =
    latitude >= city.boundingBox.minLat &&
    latitude <= city.boundingBox.maxLat &&
    longitude >= city.boundingBox.minLng &&
    longitude <= city.boundingBox.maxLng;

  const isInside = distanceKm <= city.boundingRadiusKm || inBBox;

  // Identify closest known locality
  let closestLocality: LocalityInfo | null = null;
  let minLocalityDist = Infinity;
  for (const loc of city.localities) {
    const d = calculateDistanceKm(loc.latitude, loc.longitude, latitude, longitude);
    if (d < minLocalityDist) {
      minLocalityDist = d;
      closestLocality = loc;
    }
  }

  // Only assign locality if within reasonable radius (3.5 km), otherwise generic city
  if (minLocalityDist > 3.5) {
    closestLocality = null;
  }

  return {
    isInside,
    distanceKm,
    city,
    closestLocality,
  };
}

/**
 * Detects the specific locality name for a given GPS fix within Belagavi.
 */
export function detectBelagaviLocality(latitude: number, longitude: number): string {
  const check = isWithinCityBoundary(latitude, longitude, 'belagavi');
  if (check.closestLocality) {
    return `${check.closestLocality.name}, Belagavi`;
  }
  return 'Belagavi City';
}
