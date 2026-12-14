// Rules shared by the server and the browser.
export const BLOOD_TYPES = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'] as const;
export type BloodType = (typeof BLOOD_TYPES)[number];
export type Role = 'donor' | 'staff' | 'admin';

// donor type -> recipient types that donor can give red cells to
export const CAN_GIVE_TO: Record<BloodType, readonly BloodType[]> = {
  'O-': BLOOD_TYPES,
  'O+': ['O+', 'A+', 'B+', 'AB+'],
  'A-': ['A-', 'A+', 'AB-', 'AB+'],
  'A+': ['A+', 'AB+'],
  'B-': ['B-', 'B+', 'AB-', 'AB+'],
  'B+': ['B+', 'AB+'],
  'AB-': ['AB-', 'AB+'],
  'AB+': ['AB+'],
};

export const donorTypesFor = (needed: BloodType) => BLOOD_TYPES.filter((t) => CAN_GIVE_TO[t].includes(needed));

// Approximate centres of Chennai localities.
export const LOCALITIES: Record<string, [number, number]> = {
  Adyar: [13.005, 80.255],
  'Anna Nagar': [13.0878, 80.2103],
  Chromepet: [12.9527, 80.1417],
  Egmore: [13.0721, 80.2592],
  Guindy: [13.0108, 80.212],
  Mylapore: [13.0339, 80.2697],
  Nungambakkam: [13.0613, 80.2436],
  Saidapet: [13.0213, 80.2209],
  'T Nagar': [13.0418, 80.2337],
  Tambaram: [12.9249, 80.1],
  Velachery: [12.9756, 80.2207],
};
export const LOCALITY_NAMES = Object.keys(LOCALITIES);

export function distanceKm(a: [number, number], b: [number, number]) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b[0] - a[0]) / 2) ** 2 +
    Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.sqrt(h)) * 10) / 10;
}

// Alerts start close to the pickup point and widen while nobody has accepted.
export const ALERT_RADII_KM = [1, 3, 5, 10];
export const ALERT_RADIUS_M = ALERT_RADII_KM[0] * 1000;
export const WIDEN_AFTER_MINUTES = { Critical: 5, Urgent: 15, Normal: 30 };

export function distanceMeters(a: [number, number], b: [number, number]) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b[0] - a[0]) / 2) ** 2 +
    Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}

export const nearestArea = (point: [number, number]) =>
  LOCALITY_NAMES.reduce((best, name) => (distanceMeters(point, LOCALITIES[name]) < distanceMeters(point, LOCALITIES[best]) ? name : best));

export const DONATION_GAP_DAYS = 90;
export const POINTS_PER_DONATION = 500;

export function nextEligibleDate(lastDonationAt: string | null) {
  if (!lastDonationAt) return null;
  const next = new Date(new Date(lastDonationAt).getTime() + DONATION_GAP_DAYS * 86400000);
  return next > new Date() ? next.toISOString() : null;
}

export const REWARDS = [
  { id: 'pharmacy', label: 'Pharmacy bill credit', cost: 500, prefix: 'PHARM', partners: ['MedPlus', 'Apollo Pharmacy Online'] },
  { id: 'checkup', label: 'Monthly health checkup', cost: 1500, prefix: 'CHKUP', partners: ['Partnered hospital or clinic'] },
];

export const URGENCIES = ['Critical', 'Urgent', 'Normal'] as const;

// ---- API response shapes ----
export type User = {
  id: number; role: Role; name: string; username: string | null; email: string | null; phone: string | null;
  bankId: number | null; bankName: string | null; bankStatus: string | null;
  bloodType: BloodType | null; age: number | null; address: string | null; locality: string | null;
  available: boolean; active: boolean; hasLocation: boolean; locationAt: string | null; points: number; lastDonationAt: string | null;
  nextEligibleAt: string | null; createdAt: string;
};
export type Bank = {
  id: number; name: string; license: string; phone: string; email: string; address: string; locality: string;
  status: 'pending' | 'approved' | 'suspended'; stock: Record<BloodType, number>;
};
export type Alert = {
  id: number; message: string; response: 'accepted' | 'declined' | null; createdAt: string;
  requestStatus: string | null; bloodType: BloodType | null; urgency: string | null; hospital: string | null;
};
export type BloodRequest = {
  id: number; bloodType: BloodType; urgency: string; hospital: string; locality: string; radiusKm: number; nextWidenAt: string | null;
  note: string | null; status: 'open' | 'fulfilled' | 'cancelled'; createdAt: string; requester: string;
  requesterPhone: string | null; notified: number; accepted: number;
  responders: { name: string; phone: string; bloodType: BloodType }[];
};
export type Donation = { id: number; bloodType: BloodType; bankName: string; donorName: string; createdAt: string };
export type Redemption = { id: number; reward: string; partner: string; code: string; cost: number; createdAt: string };
