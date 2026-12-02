import type { CityConfig, IndicativeRentMap, LocalityTier, NagpurLocality, NagpurMeta } from './types.js';

export const NAGPUR_META: NagpurMeta = {
  city: 'Nagpur',
  state: 'Maharashtra',
  country: 'India',
  currency: 'INR',
  rent_period: 'month',
  generated: '2026-12-02',
  locality_count: 64,
  disclaimer:
    'Locality rent ranges are indicative estimates, not live quotes. Property listings are a partial third-party Square Yards dataset and have not been independently verified; confirm availability, pricing, and details with the original listing source.',
  tiers: {
    premium: 'Central/West prime',
    upper_mid: 'Established, well-connected',
    mid: 'Affordable residential',
    budget: 'Dense/older/industrial-adjacent',
    outskirts: 'Nearby towns & outer belt',
  },
};

const TIER_RENTS: Record<LocalityTier, IndicativeRentMap> = {
  premium: {
    pg_room_bed: { min: 5000, max: 9000 },
    '1rk_studio': { min: 6000, max: 10000 },
    '1bhk': { min: 10000, max: 16000 },
    '2bhk': { min: 18000, max: 30000 },
    '3bhk': { min: 28000, max: 50000 },
  },
  upper_mid: {
    pg_room_bed: { min: 4500, max: 8000 },
    '1rk_studio': { min: 5000, max: 8000 },
    '1bhk': { min: 8000, max: 13000 },
    '2bhk': { min: 14000, max: 22000 },
    '3bhk': { min: 22000, max: 35000 },
  },
  mid: {
    pg_room_bed: { min: 3500, max: 6500 },
    '1rk_studio': { min: 4000, max: 7000 },
    '1bhk': { min: 6000, max: 10000 },
    '2bhk': { min: 10000, max: 16000 },
    '3bhk': { min: 16000, max: 26000 },
  },
  budget: {
    pg_room_bed: { min: 3000, max: 5000 },
    '1rk_studio': { min: 3000, max: 5000 },
    '1bhk': { min: 5000, max: 8000 },
    '2bhk': { min: 8000, max: 12000 },
    '3bhk': { min: 12000, max: 18000 },
  },
  outskirts: {
    pg_room_bed: { min: 2500, max: 4500 },
    '1rk_studio': { min: 2500, max: 4500 },
    '1bhk': { min: 4000, max: 7000 },
    '2bhk': { min: 6000, max: 10000 },
    '3bhk': { min: 9000, max: 14000 },
  },
};

type RawLocality = [
  id: string,
  name: string,
  zone: string,
  tier: LocalityTier,
  good_for: string[],
  note: string,
  lat: number,
  lng: number,
];

const RAW_LOCALITIES: RawLocality[] = [
  ['chhatrapati-square', 'Chhatrapati Square', 'South-West', 'mid', ['families', 'working_professionals'], 'Wardha Road residential area', 21.110759, 79.070023],
  ['chinchbhavan', 'Chinchbhavan', 'South-West', 'mid', ['families', 'working_professionals'], 'Residential area near the airport', 21.0742, 79.0648],
  ['clark-town', 'Clark Town', 'North', 'upper_mid', ['families', 'working_professionals'], 'North Nagpur residential area', 21.16818, 79.089397],
  ['dhantoli', 'Dhantoli', 'South-Central', 'upper_mid', ['families', 'working_professionals'], 'Central residential and medical district', 21.129134, 79.079787],
  ['ganeshpeth-colony', 'Ganeshpeth Colony', 'Old City', 'mid', ['families', 'working_professionals'], 'Residential area near the bus stand', 21.140284, 79.095943],
  ['gorewada', 'Gorewada', 'North-West', 'mid', ['families', 'working_professionals'], 'Residential area near Gorewada Lake', 21.192872, 79.05924],
  ['jaiprakash-nagar', 'Jaiprakash Nagar', 'South-West', 'mid', ['families', 'working_professionals'], 'Wardha Road residential area', 21.101638, 79.065212],
  ['manewada', 'Manewada', 'South', 'mid', ['families', 'working_professionals'], 'Residential locality in south Nagpur', 21.094368, 79.10846],
  ['nagpur-station', 'Nagpur Station', 'Central', 'upper_mid', ['families', 'working_professionals'], 'Railway station area', 21.15127, 79.09044],
  ['new-manish-nagar', 'New Manish Nagar', 'South-West', 'mid', ['families', 'working_professionals'], 'Residential area near Manish Nagar', 21.085387, 79.067553],
  ['shilpa-society', 'Shilpa Society', 'South-West', 'mid', ['families', 'working_professionals'], 'Residential society in south Nagpur', 21.095939, 79.077663],
  ['shree-nagar', 'Shree Nagar', 'South-Central', 'mid', ['families', 'working_professionals'], 'Residential locality in Nagpur', 21.107975, 79.079542],
  ['sonegaon', 'Sonegaon', 'South-West', 'mid', ['families', 'working_professionals'], 'Residential area near Sonegaon Lake', 21.098, 79.049],
  ['uday-nagar', 'Uday Nagar', 'South-East', 'mid', ['families', 'working_professionals'], 'Residential locality in Nagpur', 21.10678, 79.11615],
  ['ujwal-nagar', 'Ujwal Nagar', 'South-West', 'mid', ['families', 'working_professionals'], 'Residential locality near Wardha Road', 21.095888, 79.067839],
  ['vyankatesh-nagar', 'Vyankatesh Nagar', 'South-West', 'mid', ['families', 'working_professionals'], 'Residential locality in Nagpur', 21.112238, 79.062667],
  ['civil-lines', 'Civil Lines', 'Central', 'premium', ['families', 'working_professionals'], 'Govt offices, high-end bungalows', 21.1536, 79.0686],
  ['sadar', 'Sadar', 'Central', 'premium', ['families', 'working_professionals', 'students'], 'Central market, hospitals', 21.1614, 79.0757],
  ['sitabuldi', 'Sitabuldi', 'Central', 'upper_mid', ['working_professionals', 'students'], 'Railway station, main market', 21.1436, 79.0805],
  ['ramdaspeth', 'Ramdaspeth', 'Central', 'premium', ['families', 'working_professionals', 'students'], 'Hospitals, coaching, offices', 21.1355, 79.0736],
  ['dharampeth', 'Dharampeth', 'West-Central', 'premium', ['families', 'working_professionals', 'students'], 'Cafes, coaching, Ambazari Rd', 21.1397, 79.0619],
  ['shankar-nagar', 'Shankar Nagar', 'West-Central', 'premium', ['families', 'working_professionals'], 'Residential, near Dharampeth', 21.1322, 79.0559],
  ['bajaj-nagar', 'Bajaj Nagar', 'West-Central', 'premium', ['families', 'working_professionals', 'students'], 'Near VNIT, Dharampeth', 21.1268, 79.0548],
  ['laxmi-nagar', 'Laxmi Nagar', 'West-Central', 'premium', ['families', 'working_professionals'], 'Upscale residential', 21.1228, 79.0612],
  ['shivaji-nagar', 'Shivaji Nagar', 'West-Central', 'premium', ['families', 'working_professionals', 'students'], 'Central, schools, coaching', 21.1361, 79.0558],
  ['ambazari', 'Ambazari', 'West', 'upper_mid', ['families', 'working_professionals'], 'Near Ambazari Lake', 21.1288, 79.0445],
  ['seminary-hills', 'Seminary Hills', 'West', 'premium', ['families'], 'Quiet, hilltop residential', 21.1642, 79.0528],
  ['gokulpeth', 'Gokulpeth', 'West-Central', 'upper_mid', ['students', 'working_professionals'], 'Student hub, market', 21.1422, 79.0558],
  ['ravi-nagar', 'Ravi Nagar', 'West-Central', 'upper_mid', ['students', 'families'], 'Near Telephone Exchange', 21.1486, 79.0518],
  ['telephone-exchange-square', 'Telephone Exchange Square', 'West-Central', 'upper_mid', ['students', 'working_professionals'], 'Central connectivity', 21.1455, 79.1066],
  ['congress-nagar', 'Congress Nagar', 'South-Central', 'upper_mid', ['families', 'working_professionals'], 'Residential, Wardha Rd access', 21.1303, 79.0772],
  ['medical-square', 'Medical Square', 'South-Central', 'mid', ['students', 'working_professionals'], 'GMC/Mayo hospital area', 21.1261, 79.0942],
  ['mahal', 'Mahal', 'Old City', 'budget', ['families', 'workers'], 'Old city, dense market', 21.1458, 79.1023],
  ['itwari', 'Itwari', 'Old City', 'budget', ['families', 'workers'], 'Old city market', 21.1528, 79.1069],
  ['gandhibagh', 'Gandhibagh', 'Old City', 'budget', ['families', 'workers'], 'Old city', 21.1497, 79.0994],
  ['ganeshpeth', 'Ganeshpeth', 'Old City', 'mid', ['workers', 'students'], 'Near bus stand', 21.1432, 79.0942],
  ['lakadganj', 'Lakadganj', 'Old City', 'budget', ['families', 'workers'], 'Old city, east', 21.1539, 79.1157],
  ['jaripatka', 'Jaripatka', 'North-East', 'budget', ['families', 'workers'], 'Near Kamptee Rd', 21.1829, 79.0999],
  ['sakkardara', 'Sakkardara', 'South', 'mid', ['families', 'working_professionals'], 'Near Umred Rd', 21.1235, 79.1128],
  ['ayodhya-nagar', 'Ayodhya Nagar', 'South-East', 'mid', ['families', 'working_professionals'], 'Near Sakkardara', 21.1142, 79.1072],
  ['nandanvan', 'Nandanvan', 'South-East', 'mid', ['families', 'students'], 'Residential', 21.1322, 79.1185],
  ['dighori', 'Dighori', 'South-East', 'budget', ['families', 'workers'], 'Near Umred Rd', 21.1068, 79.1378],
  ['narendra-nagar', 'Narendra Nagar', 'South-West', 'mid', ['families', 'working_professionals'], 'Near Manish Nagar', 21.1029, 79.0697],
  ['manish-nagar', 'Manish Nagar', 'South-West', 'upper_mid', ['families', 'working_professionals', 'students'], 'Wardha Rd, near airport', 21.0897, 79.0766],
  ['besa', 'Besa', 'South-West', 'mid', ['families', 'working_professionals'], 'Near Manish Nagar', 21.0772, 79.0938],
  ['beltarodi', 'Beltarodi', 'South', 'mid', ['families', 'working_professionals'], 'Beltarodi Rd', 21.0655, 79.0833],
  ['somalwada', 'Somalwada', 'South-West', 'mid', ['families', 'working_professionals'], 'Wardha Rd, near Manish Nagar', 21.0928, 79.0631],
  ['khamla', 'Khamla', 'South-West', 'upper_mid', ['families', 'working_professionals'], 'Near airport, cafes', 21.1097, 79.0568],
  ['pratap-nagar', 'Pratap Nagar', 'South-West', 'upper_mid', ['families', 'working_professionals', 'students'], 'Wardha Rd, schools', 21.1145, 79.0528],
  ['trimurti-nagar', 'Trimurti Nagar', 'South-West', 'upper_mid', ['families', 'working_professionals', 'students'], 'Wardha Rd, shops', 21.1128, 79.0389],
  ['jaitala', 'Jaitala', 'South-West', 'mid', ['families', 'working_professionals'], 'Near Wardha Rd', 21.1056, 79.0242],
  ['ajni', 'Ajni', 'South-West', 'mid', ['families', 'working_professionals'], 'Ajni railway station', 21.1216, 79.0825],
  ['chhatrapati-nagar', 'Chhatrapati Nagar', 'South-West', 'mid', ['families', 'working_professionals'], 'Wardha Rd', 21.1095, 79.0681],
  ['hudkeshwar', 'Hudkeshwar', 'South', 'mid', ['families', 'working_professionals'], 'Hudkeshwar Rd', 21.0919, 79.1257],
  ['wardha-road', 'Wardha Road', 'South-West', 'mid', ['working_professionals', 'students', 'families'], 'IT/aviation corridor', 21.0955, 79.0652],
  ['wathoda', 'Wathoda', 'South-East', 'budget', ['families', 'workers'], 'Near Itwari', 21.1368, 79.1462],
  ['pandrabodi', 'Pandrabodi', 'South', 'mid', ['families'], 'Near Dhantoli', 21.1381, 79.0488],
  ['godhani', 'Godhani', 'South-West', 'budget', ['families'], 'Godhani Rd', 21.2135, 79.0702],
  ['hanuman-nagar', 'Hanuman Nagar', 'South', 'mid', ['families'], 'Hanuman Nagar area', 21.1234, 79.0985],
  ['wardhaman-nagar', 'Wardhaman Nagar', 'East', 'mid', ['families', 'workers'], 'East Nagpur', 21.1489, 79.1243],
  ['dattatray-nagar', 'Dattatray Nagar', 'South', 'mid', ['families'], 'Residential', 21.1225, 79.1165],
  ['sneh-nagar', 'Sneh Nagar', 'South-West', 'mid', ['families', 'working_professionals'], 'Near Wardha Rd', 21.1135, 79.0685],
  ['mhalgi-nagar', 'Mhalgi Nagar', 'South', 'mid', ['families', 'working_professionals'], 'Residential', 21.1045, 79.1202],
  ['vayusena-nagar', 'Vayusena Nagar', 'South-West', 'mid', ['families', 'working_professionals'], 'Near Wardha Rd', 21.1585, 79.0382],
  ['narsala', 'Narsala', 'South', 'budget', ['families', 'workers'], 'Residential', 21.0865, 79.1465],
  ['bhamti', 'Bhamti', 'West', 'mid', ['students', 'families'], 'Near Amravati Rd', 21.1182, 79.0428],
  ['rameshwari', 'Rameshwari', 'South', 'mid', ['families'], 'Residential', 21.1112, 79.0908],
  ['hingna-road', 'Hingna Road', 'West', 'mid', ['students', 'workers'], 'Engineering colleges, MIDC', 21.1125, 79.0055],
  ['hingna', 'Hingna', 'West', 'mid', ['students', 'workers'], 'MIDC, colleges', 21.1066, 78.9838],
  ['wadi', 'Wadi', 'West', 'budget', ['workers', 'students'], 'Industrial, Amravati Rd', 21.1525, 78.9965],
  ['digdoh', 'Digdoh', 'West', 'mid', ['students', 'families'], 'Hingna belt', 21.1042, 78.9958],
  ['wanadongri', 'Wanadongri', 'West', 'budget', ['students', 'workers'], 'Near colleges', 21.0985, 78.9722],
  ['nara', 'Nara', 'North', 'budget', ['families', 'workers'], 'Residential', 21.1965, 79.0942],
  ['katol-road', 'Katol Road', 'North-West', 'mid', ['families', 'working_professionals'], 'Schools, residential', 21.1685, 79.0485],
  ['mankapur', 'Mankapur', 'North', 'mid', ['families', 'working_professionals'], 'Koradi Rd', 21.1843, 79.0754],
  ['gittikhadan', 'Gittikhadan', 'North', 'mid', ['families', 'workers'], 'Residential', 21.1745, 79.0585],
  ['kalamna', 'Kalamna', 'North-East', 'budget', ['workers', 'families'], 'Market, Bhandara Rd', 21.1655, 79.1485],
  ['kapil-nagar', 'Kapil Nagar', 'North-East', 'budget', ['families', 'workers'], 'Bhandara Rd', 21.1865, 79.1165],
  ['pardi', 'Pardi', 'East', 'budget', ['workers', 'families'], 'Pardi, Bhandara Rd', 21.1495, 79.1585],
  ['zingabai-takli', 'Zingabai Takli', 'North', 'mid', ['families', 'working_professionals'], 'Near Mankapur', 21.1912, 79.0695],
  ['byramji-town', 'Byramji Town', 'North', 'mid', ['families'], 'Near Mankapur', 21.1672, 79.0762],
  ['rajnagar', 'Rajnagar', 'North', 'mid', ['families'], 'Near Mankapur', 21.1635, 79.0725],
  ['shambhu-nagar', 'Shambhu Nagar', 'North', 'mid', ['families'], 'Near Mankapur', 21.1825, 79.0845],
  ['kamptee-road', 'Kamptee Road', 'North-East', 'mid', ['families', 'workers'], 'Kamptee Rd', 21.1885, 79.1125],
  ['mihan', 'MIHAN', 'South-West (outer)', 'upper_mid', ['working_professionals'], 'IT-ITES, aviation cluster', 21.0453, 79.0372],
  ['khapri', 'Khapri', 'South-West (outer)', 'outskirts', ['working_professionals', 'workers'], 'Near MIHAN', 21.0315, 79.0518],
  ['butibori', 'Butibori', 'South-West (outer)', 'outskirts', ['workers', 'working_professionals'], 'MIDC industrial', 20.9285, 78.9985],
  ['kamptee', 'Kamptee', 'North-East (outer)', 'outskirts', ['families', 'workers'], 'Cantonment town', 21.2225, 79.1965],
  ['koradi', 'Koradi', 'North (outer)', 'outskirts', ['workers', 'families'], 'Power plant, Koradi', 21.2485, 79.0925],
  ['khaparkheda', 'Khaparkheda', 'North (outer)', 'outskirts', ['workers'], 'Power plant town', 21.2715, 79.1185],
  ['kalmeshwar', 'Kalmeshwar', 'West (outer)', 'outskirts', ['workers', 'families'], 'Industrial belt', 21.2325, 78.9185],
  ['saoner', 'Saoner', 'North-West (outer)', 'outskirts', ['families', 'workers'], 'Nearby town', 21.3845, 78.9215],
  ['mouda', 'Mouda', 'North-East (outer)', 'outskirts', ['workers', 'families'], 'NTPC Mouda', 21.1685, 79.3925],
  ['umred', 'Umred', 'South-East (outer)', 'outskirts', ['families', 'workers'], 'Nearby town', 20.8545, 79.3255],
  ['parseoni', 'Parseoni', 'North (outer)', 'outskirts', ['families'], 'Nearby town', 21.3755, 79.1525],
  ['hingna-midc', 'Hingna MIDC', 'West', 'budget', ['workers'], 'Industrial workers', 21.1145, 78.9765],
];

export const NAGPUR_LOCALITIES: NagpurLocality[] = RAW_LOCALITIES.map(
  ([id, name, zone, tier, good_for, note, lat, lng]) => ({
    id,
    name,
    zone,
    city: 'Nagpur',
    state: 'Maharashtra',
    tier,
    good_for,
    note,
    indicative_rent_inr_per_month: TIER_RENTS[tier],
    lat,
    lng,
  }),
);

NAGPUR_META.locality_count = NAGPUR_LOCALITIES.length;

export const NAGPUR_CITY: CityConfig = {
  id: 'nagpur',
  name: 'Nagpur',
  state: 'Maharashtra',
  country: 'India',
  center: [79.0755, 21.1255],
  zoom: 12.1,
  bbox: [20.8, 78.85, 21.45, 79.45],
  meta: NAGPUR_META,
  localities: NAGPUR_LOCALITIES,
};

export function findLocality(idOrName: string): NagpurLocality | undefined {
  const target = idOrName.trim().toLowerCase();
  if (!target) return undefined;
  return (
    NAGPUR_LOCALITIES.find((l) => l.id === target || l.name.toLowerCase() === target) ||
    NAGPUR_LOCALITIES.find((l) => target.includes(l.name.toLowerCase()) || l.name.toLowerCase().includes(target))
  );
}

export function isWithinNagpurBounds(lat: number, lng: number): boolean {
  const [south, west, north, east] = NAGPUR_CITY.bbox;
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= south && lat <= north && lng >= west && lng <= east;
}
