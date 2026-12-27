export type Person = {
  heightCm?: number | null;
  heightUnit?: "cm" | "ft";
  weightKg?: number | null;
  gender?: string;
  phone?: string;
  audit?: Audit[];
  _id: string;
  name: string;
  email: string;
  city: string;
  zone: string;
  userId: string;
  memberId: string;
  admin?: boolean;
  demo?: boolean;
};
export type Staff = {
  user: string;
  role: string;
  name?: string;
  email?: string;
};
export type Audit = { actor: string; at: string; action: string };
export type Offer = {
  description?: string;
  id: string;
  name: string;
  duration: number;
  unit: string;
  price: number;
  currency: string;
  archived: boolean;
};
export type Gym = {
  bio?: string;
  offers?: Offer[];
  pin?: { latitude: number; longitude: number };
  _id: string;
  name: string;
  city: string;
  locality: string;
  address: string;
  hours: string;
  contact: string;
  amenities: string[];
  photos: string[];
  logoUrl?: string;
  bannerUrl?: string;
  ambiencePhotos?: string[];
  plans: string[];
  zone: string;
  status: string;
  demo: boolean;
  staff: Staff[];
  audit: Audit[];
};
export type Period = {
  phone?: string;
  duration?: number;
  unit?: string;
  fullName?: string;
  id: string;
  plan: string;
  start: string;
  end: string;
  state: string;
  status: string;
  daysRemaining: number;
  details: string;
};
export type Link = {
  city?: string;
  gymMemberId?: string;
  _id: string;
  gym: string;
  user: string;
  trainer?: string;
  gymName: string;
  memberId: string;
  name: string;
  periods: Period[];
  audit: Audit[];
};
export type Visit = {
  _id: string;
  at: string;
  date: string;
  kind: string;
  audit?: Audit[];
  actor: string;
  name: string;
  zone: string;
  reason: string;
  member?: string;
};
export type Item = {
  origin?: string;
  entryKey?: string;
  id?: string;
  name: string;
  sets?: number;
  reps?: number;
  minutes?: number;
  done?: boolean;
};
export type Diet = {
  gym?: string;
  _id: string;
  user: string;
  effective: string;
  published: boolean;
  meals: { name: string; portion: string }[];
  notes: string;
};
export type Session = {
  sourceLabel?: string;
  source?: string;
  date: string;
  items: Item[];
};
export type Me = {
  invites: { id: string; name: string; role: string }[];
  user: Person;
  gyms: { id: string; name: string; role: string }[];
  links: Link[];
  visits: Visit[];
  notes: { date: string; state: string }[];
  workouts: { day: number; items: Item[] }[];
  session: Session;
  day: string;
  history: Session[];
  diets: Diet[];
  locations: { _id: string; name: string; zone: string; token: string }[];
  streak: { current: number; best: number };
};
export type Action = (
  work: () => Promise<unknown>,
  message?: string,
) => Promise<boolean>;
