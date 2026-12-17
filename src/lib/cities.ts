import { haversineKm } from "./geo";
import type { Continent, Place } from "./types";

export interface City {
  name: string;
  region: string;
  country: string;
  countryCode: string;
  lat: number;
  lon: number;
  continent: Continent;
}

export const CITIES: City[] = [
  // North America
  { name: "New York", region: "New York", country: "United States", countryCode: "US", lat: 40.7128, lon: -74.006, continent: "NA" },
  { name: "Los Angeles", region: "California", country: "United States", countryCode: "US", lat: 34.0522, lon: -118.2437, continent: "NA" },
  { name: "San Francisco", region: "California", country: "United States", countryCode: "US", lat: 37.7749, lon: -122.4194, continent: "NA" },
  { name: "Seattle", region: "Washington", country: "United States", countryCode: "US", lat: 47.6062, lon: -122.3321, continent: "NA" },
  { name: "Portland", region: "Oregon", country: "United States", countryCode: "US", lat: 45.5152, lon: -122.6784, continent: "NA" },
  { name: "Quincy", region: "Washington", country: "United States", countryCode: "US", lat: 47.2343, lon: -119.8526, continent: "NA" },
  { name: "Chicago", region: "Illinois", country: "United States", countryCode: "US", lat: 41.8781, lon: -87.6298, continent: "NA" },
  { name: "Austin", region: "Texas", country: "United States", countryCode: "US", lat: 30.2672, lon: -97.7431, continent: "NA" },
  { name: "Miami", region: "Florida", country: "United States", countryCode: "US", lat: 25.7617, lon: -80.1918, continent: "NA" },
  { name: "Denver", region: "Colorado", country: "United States", countryCode: "US", lat: 39.7392, lon: -104.9903, continent: "NA" },
  { name: "Boston", region: "Massachusetts", country: "United States", countryCode: "US", lat: 42.3601, lon: -71.0589, continent: "NA" },
  { name: "Washington", region: "District of Columbia", country: "United States", countryCode: "US", lat: 38.9072, lon: -77.0369, continent: "NA" },
  { name: "Dallas", region: "Texas", country: "United States", countryCode: "US", lat: 32.7767, lon: -96.797, continent: "NA" },
  { name: "Atlanta", region: "Georgia", country: "United States", countryCode: "US", lat: 33.749, lon: -84.388, continent: "NA" },
  { name: "Houston", region: "Texas", country: "United States", countryCode: "US", lat: 29.7604, lon: -95.3698, continent: "NA" },
  { name: "Phoenix", region: "Arizona", country: "United States", countryCode: "US", lat: 33.4484, lon: -112.074, continent: "NA" },
  { name: "Philadelphia", region: "Pennsylvania", country: "United States", countryCode: "US", lat: 39.9526, lon: -75.1652, continent: "NA" },
  { name: "San Diego", region: "California", country: "United States", countryCode: "US", lat: 32.7157, lon: -117.1611, continent: "NA" },
  { name: "Toronto", region: "Ontario", country: "Canada", countryCode: "CA", lat: 43.6532, lon: -79.3832, continent: "NA" },
  { name: "Vancouver", region: "British Columbia", country: "Canada", countryCode: "CA", lat: 49.2827, lon: -123.1207, continent: "NA" },
  { name: "Montreal", region: "Quebec", country: "Canada", countryCode: "CA", lat: 45.5017, lon: -73.5673, continent: "NA" },
  { name: "Mexico City", region: "Mexico City", country: "Mexico", countryCode: "MX", lat: 19.4326, lon: -99.1332, continent: "NA" },

  // South America
  { name: "São Paulo", region: "São Paulo", country: "Brazil", countryCode: "BR", lat: -23.5505, lon: -46.6333, continent: "SA" },
  { name: "Rio de Janeiro", region: "Rio de Janeiro", country: "Brazil", countryCode: "BR", lat: -22.9068, lon: -43.1729, continent: "SA" },
  { name: "Buenos Aires", region: "Buenos Aires", country: "Argentina", countryCode: "AR", lat: -34.6037, lon: -58.3816, continent: "SA" },
  { name: "Santiago", region: "Santiago Metropolitan", country: "Chile", countryCode: "CL", lat: -33.4489, lon: -70.6693, continent: "SA" },
  { name: "Bogotá", region: "Bogotá", country: "Colombia", countryCode: "CO", lat: 4.711, lon: -74.0721, continent: "SA" },
  { name: "Lima", region: "Lima", country: "Peru", countryCode: "PE", lat: -12.0464, lon: -77.0428, continent: "SA" },
  { name: "Montevideo", region: "Montevideo", country: "Uruguay", countryCode: "UY", lat: -34.9011, lon: -56.1645, continent: "SA" },

  // Europe
  { name: "London", region: "England", country: "United Kingdom", countryCode: "GB", lat: 51.5074, lon: -0.1278, continent: "EU" },
  { name: "Bristol", region: "England", country: "United Kingdom", countryCode: "GB", lat: 51.4545, lon: -2.5879, continent: "EU" },
  { name: "Manchester", region: "England", country: "United Kingdom", countryCode: "GB", lat: 53.4808, lon: -2.2426, continent: "EU" },
  { name: "Edinburgh", region: "Scotland", country: "United Kingdom", countryCode: "GB", lat: 55.9533, lon: -3.1883, continent: "EU" },
  { name: "Dublin", region: "Leinster", country: "Ireland", countryCode: "IE", lat: 53.3498, lon: -6.2603, continent: "EU" },
  { name: "Paris", region: "Île-de-France", country: "France", countryCode: "FR", lat: 48.8566, lon: 2.3522, continent: "EU" },
  { name: "Berlin", region: "Berlin", country: "Germany", countryCode: "DE", lat: 52.52, lon: 13.405, continent: "EU" },
  { name: "Madrid", region: "Community of Madrid", country: "Spain", countryCode: "ES", lat: 40.4168, lon: -3.7038, continent: "EU" },
  { name: "Barcelona", region: "Catalonia", country: "Spain", countryCode: "ES", lat: 41.3874, lon: 2.1686, continent: "EU" },
  { name: "Lisbon", region: "Lisbon", country: "Portugal", countryCode: "PT", lat: 38.7223, lon: -9.1393, continent: "EU" },
  { name: "Rome", region: "Lazio", country: "Italy", countryCode: "IT", lat: 41.9028, lon: 12.4964, continent: "EU" },
  { name: "Milan", region: "Lombardy", country: "Italy", countryCode: "IT", lat: 45.4642, lon: 9.19, continent: "EU" },
  { name: "Amsterdam", region: "North Holland", country: "Netherlands", countryCode: "NL", lat: 52.3676, lon: 4.9041, continent: "EU" },
  { name: "Brussels", region: "Brussels", country: "Belgium", countryCode: "BE", lat: 50.8503, lon: 4.3517, continent: "EU" },
  { name: "Zurich", region: "Zurich", country: "Switzerland", countryCode: "CH", lat: 47.3769, lon: 8.5417, continent: "EU" },
  { name: "Vienna", region: "Vienna", country: "Austria", countryCode: "AT", lat: 48.2082, lon: 16.3738, continent: "EU" },
  { name: "Stockholm", region: "Stockholm", country: "Sweden", countryCode: "SE", lat: 59.3293, lon: 18.0686, continent: "EU" },
  { name: "Oslo", region: "Oslo", country: "Norway", countryCode: "NO", lat: 59.9139, lon: 10.7522, continent: "EU" },
  { name: "Copenhagen", region: "Capital Region", country: "Denmark", countryCode: "DK", lat: 55.6761, lon: 12.5683, continent: "EU" },
  { name: "Helsinki", region: "Uusimaa", country: "Finland", countryCode: "FI", lat: 60.1699, lon: 24.9384, continent: "EU" },
  { name: "Warsaw", region: "Masovia", country: "Poland", countryCode: "PL", lat: 52.2297, lon: 21.0122, continent: "EU" },
  { name: "Prague", region: "Prague", country: "Czechia", countryCode: "CZ", lat: 50.0755, lon: 14.4378, continent: "EU" },
  { name: "Athens", region: "Attica", country: "Greece", countryCode: "GR", lat: 37.9838, lon: 23.7275, continent: "EU" },
  { name: "Istanbul", region: "Istanbul", country: "Türkiye", countryCode: "TR", lat: 41.0082, lon: 28.9784, continent: "EU" },
  { name: "Kyiv", region: "Kyiv", country: "Ukraine", countryCode: "UA", lat: 50.4501, lon: 30.5234, continent: "EU" },
  { name: "Bucharest", region: "Bucharest", country: "Romania", countryCode: "RO", lat: 44.4268, lon: 26.1025, continent: "EU" },
  { name: "Budapest", region: "Budapest", country: "Hungary", countryCode: "HU", lat: 47.4979, lon: 19.0402, continent: "EU" },
  { name: "Moscow", region: "Moscow", country: "Russia", countryCode: "RU", lat: 55.7558, lon: 37.6173, continent: "EU" },

  // Africa
  { name: "Cairo", region: "Cairo", country: "Egypt", countryCode: "EG", lat: 30.0444, lon: 31.2357, continent: "AF" },
  { name: "Lagos", region: "Lagos", country: "Nigeria", countryCode: "NG", lat: 6.5244, lon: 3.3792, continent: "AF" },
  { name: "Nairobi", region: "Nairobi", country: "Kenya", countryCode: "KE", lat: -1.2921, lon: 36.8219, continent: "AF" },
  { name: "Cape Town", region: "Western Cape", country: "South Africa", countryCode: "ZA", lat: -33.9249, lon: 18.4241, continent: "AF" },
  { name: "Johannesburg", region: "Gauteng", country: "South Africa", countryCode: "ZA", lat: -26.2041, lon: 28.0473, continent: "AF" },
  { name: "Casablanca", region: "Casablanca-Settat", country: "Morocco", countryCode: "MA", lat: 33.5731, lon: -7.5898, continent: "AF" },
  { name: "Accra", region: "Greater Accra", country: "Ghana", countryCode: "GH", lat: 5.6037, lon: -0.187, continent: "AF" },
  { name: "Addis Ababa", region: "Addis Ababa", country: "Ethiopia", countryCode: "ET", lat: 9.03, lon: 38.74, continent: "AF" },

  // Asia
  { name: "Tokyo", region: "Tokyo", country: "Japan", countryCode: "JP", lat: 35.6762, lon: 139.6503, continent: "AS" },
  { name: "Kyoto", region: "Kyoto", country: "Japan", countryCode: "JP", lat: 35.0116, lon: 135.7681, continent: "AS" },
  { name: "Osaka", region: "Osaka", country: "Japan", countryCode: "JP", lat: 34.6937, lon: 135.5023, continent: "AS" },
  { name: "Seoul", region: "Seoul", country: "South Korea", countryCode: "KR", lat: 37.5665, lon: 126.978, continent: "AS" },
  { name: "Beijing", region: "Beijing", country: "China", countryCode: "CN", lat: 39.9042, lon: 116.4074, continent: "AS" },
  { name: "Shanghai", region: "Shanghai", country: "China", countryCode: "CN", lat: 31.2304, lon: 121.4737, continent: "AS" },
  { name: "Hong Kong", region: "Hong Kong", country: "Hong Kong", countryCode: "HK", lat: 22.3193, lon: 114.1694, continent: "AS" },
  { name: "Taipei", region: "Taipei", country: "Taiwan", countryCode: "TW", lat: 25.033, lon: 121.5654, continent: "AS" },
  { name: "Singapore", region: "Singapore", country: "Singapore", countryCode: "SG", lat: 1.3521, lon: 103.8198, continent: "AS" },
  { name: "Kuala Lumpur", region: "Kuala Lumpur", country: "Malaysia", countryCode: "MY", lat: 3.139, lon: 101.6869, continent: "AS" },
  { name: "Jakarta", region: "Jakarta", country: "Indonesia", countryCode: "ID", lat: -6.2088, lon: 106.8456, continent: "AS" },
  { name: "Bangkok", region: "Bangkok", country: "Thailand", countryCode: "TH", lat: 13.7563, lon: 100.5018, continent: "AS" },
  { name: "Ho Chi Minh City", region: "Ho Chi Minh City", country: "Vietnam", countryCode: "VN", lat: 10.8231, lon: 106.6297, continent: "AS" },
  { name: "Manila", region: "Metro Manila", country: "Philippines", countryCode: "PH", lat: 14.5995, lon: 120.9842, continent: "AS" },
  { name: "Mumbai", region: "Maharashtra", country: "India", countryCode: "IN", lat: 19.076, lon: 72.8777, continent: "AS" },
  { name: "New Delhi", region: "Delhi", country: "India", countryCode: "IN", lat: 28.6139, lon: 77.209, continent: "AS" },
  { name: "Bengaluru", region: "Karnataka", country: "India", countryCode: "IN", lat: 12.9716, lon: 77.5946, continent: "AS" },
  { name: "Hyderabad", region: "Telangana", country: "India", countryCode: "IN", lat: 17.385, lon: 78.4867, continent: "AS" },
  { name: "Karachi", region: "Sindh", country: "Pakistan", countryCode: "PK", lat: 24.8607, lon: 67.0011, continent: "AS" },
  { name: "Lahore", region: "Punjab", country: "Pakistan", countryCode: "PK", lat: 31.5204, lon: 74.3587, continent: "AS" },
  { name: "Dhaka", region: "Dhaka", country: "Bangladesh", countryCode: "BD", lat: 23.8103, lon: 90.4125, continent: "AS" },
  { name: "Colombo", region: "Western Province", country: "Sri Lanka", countryCode: "LK", lat: 6.9271, lon: 79.8612, continent: "AS" },
  { name: "Dubai", region: "Dubai", country: "United Arab Emirates", countryCode: "AE", lat: 25.2048, lon: 55.2708, continent: "AS" },
  { name: "Abu Dhabi", region: "Abu Dhabi", country: "United Arab Emirates", countryCode: "AE", lat: 24.4539, lon: 54.3773, continent: "AS" },
  { name: "Riyadh", region: "Riyadh", country: "Saudi Arabia", countryCode: "SA", lat: 24.7136, lon: 46.6753, continent: "AS" },
  { name: "Doha", region: "Doha", country: "Qatar", countryCode: "QA", lat: 25.2854, lon: 51.531, continent: "AS" },
  { name: "Tel Aviv", region: "Tel Aviv", country: "Israel", countryCode: "IL", lat: 32.0853, lon: 34.7818, continent: "AS" },

  // Oceania
  { name: "Sydney", region: "New South Wales", country: "Australia", countryCode: "AU", lat: -33.8688, lon: 151.2093, continent: "OC" },
  { name: "Melbourne", region: "Victoria", country: "Australia", countryCode: "AU", lat: -37.8136, lon: 144.9631, continent: "OC" },
  { name: "Brisbane", region: "Queensland", country: "Australia", countryCode: "AU", lat: -27.4698, lon: 153.0251, continent: "OC" },
  { name: "Perth", region: "Western Australia", country: "Australia", countryCode: "AU", lat: -31.9505, lon: 115.8605, continent: "OC" },
  { name: "Auckland", region: "Auckland", country: "New Zealand", countryCode: "NZ", lat: -36.8485, lon: 174.7633, continent: "OC" },
  { name: "Wellington", region: "Wellington", country: "New Zealand", countryCode: "NZ", lat: -41.2866, lon: 174.7756, continent: "OC" },
];

/** Representative city for country-level approximate location. */
export const COUNTRY_FALLBACK: Record<string, string> = {
  GB: "Bristol",
  IE: "Dublin",
  US: "Chicago",
  CA: "Toronto",
  MX: "Mexico City",
  BR: "São Paulo",
  AR: "Buenos Aires",
  CL: "Santiago",
  CO: "Bogotá",
  PE: "Lima",
  UY: "Montevideo",
  DE: "Berlin",
  FR: "Paris",
  ES: "Madrid",
  PT: "Lisbon",
  IT: "Rome",
  NL: "Amsterdam",
  BE: "Brussels",
  CH: "Zurich",
  AT: "Vienna",
  SE: "Stockholm",
  NO: "Oslo",
  DK: "Copenhagen",
  FI: "Helsinki",
  PL: "Warsaw",
  CZ: "Prague",
  GR: "Athens",
  TR: "Istanbul",
  UA: "Kyiv",
  RO: "Bucharest",
  HU: "Budapest",
  RU: "Moscow",
  EG: "Cairo",
  NG: "Lagos",
  KE: "Nairobi",
  ZA: "Johannesburg",
  MA: "Casablanca",
  GH: "Accra",
  ET: "Addis Ababa",
  JP: "Tokyo",
  KR: "Seoul",
  CN: "Shanghai",
  HK: "Hong Kong",
  TW: "Taipei",
  SG: "Singapore",
  MY: "Kuala Lumpur",
  ID: "Jakarta",
  TH: "Bangkok",
  VN: "Ho Chi Minh City",
  PH: "Manila",
  IN: "Bengaluru",
  PK: "Karachi",
  BD: "Dhaka",
  LK: "Colombo",
  AE: "Dubai",
  SA: "Riyadh",
  QA: "Doha",
  IL: "Tel Aviv",
  AU: "Sydney",
  NZ: "Auckland",
};

export function cityByName(name: string): City | undefined {
  return CITIES.find((city) => city.name === name);
}

/** Closest known city, used for a friendly fallback label and continent. */
export function nearestCity(lat: number, lon: number): { city: City; km: number } {
  let nearest = CITIES[0];
  let nearestKm = Number.POSITIVE_INFINITY;
  for (const city of CITIES) {
    const km = haversineKm(lat, lon, city.lat, city.lon);
    if (km < nearestKm) {
      nearestKm = km;
      nearest = city;
    }
  }
  return { city: nearest, km: nearestKm };
}

/** Turn coordinates into a friendly, private origin label. */
export function placeFromCoords(
  lat: number,
  lon: number,
  source: "precise" | "approximate" = "precise",
): Place {
  const { city: nearest, km: nearestKm } = nearestCity(lat, lon);
  const close = nearestKm <= 28;
  return {
    id: `geo-${lat.toFixed(3)}-${lon.toFixed(3)}`,
    label: close ? nearest.name : `Near ${nearest.name}`,
    region: `${nearest.country}${close ? "" : ` · about ${Math.round(nearestKm)} km away`}`,
    countryCode: nearest.countryCode,
    lat,
    lon,
    continent: nearest.continent,
    source,
  };
}

export function placeFromCountry(countryCode: string | null | undefined): Place | null {
  if (!countryCode) return null;
  const code = countryCode.trim().toUpperCase();
  const cityName = COUNTRY_FALLBACK[code];
  if (!cityName) return null;
  const city = cityByName(cityName);
  if (!city) return null;
  return {
    id: `approx-${code}`,
    label: city.name,
    region: `${city.country} · approximate`,
    countryCode: code,
    lat: city.lat,
    lon: city.lon,
    continent: city.continent,
    source: "approximate",
  };
}
