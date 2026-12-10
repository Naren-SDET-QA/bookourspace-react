import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ClipboardList,
  MapPin,
  Navigation,
  Search,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';

import { HelperJourney } from './HelperJourney';
import { HelperLiveTracking } from './HelperLiveTracking';
import { SampleDeskContact } from './SampleDeskContact';
import SafeImage from './SafeImage';
import {
  HUMAN_HELP_BOOKINGS_EVENT,
  loadHumanHelpBookings,
  type HumanHelpBooking,
} from '../lib/humanHelpBookings';
import { pinSectionRoute } from '../lib/marketplaceRoute';
import {
  findItemNameForSlug,
  hashForServicesRoute,
  isServicesCategoryId,
  parseServicesRoute,
  type ServicesCategoryId,
} from '../lib/servicesRoute';
import { filterCategoryGroups, findCategoryForQuery, serviceTextMatchesQuery } from '../lib/servicesTriangleSearch';
import { englishAliasForSpokenService } from '../lib/speechRecognition';
import { subcategoryTranslations } from '../utils/translations';

interface HomeTriangleExperienceProps {
  onClose: () => void;
  /** Render in the page flow under the common header instead of as a full-screen dialog. */
  inline?: boolean;
  incomingQuery?: string;
  incomingNonce?: number;
  onOpenVoiceSearch?: () => void;
}

/* ---------------------------------- Data ---------------------------------- */

const img = (id: string, w = 900): string =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=80`;

interface CategoryTile {
  id: string;
  label: string;
  emoji: string;
  image?: string;
}

const CATEGORY_TILES: CategoryTile[] = [
  { id: 'painting', label: 'Painting & Water proofing', emoji: '🎨', image: img('photo-1562259949-e8e7689d7828', 400) },
  { id: 'movers', label: 'Movers & Storage', emoji: '🚚', image: img('photo-1600585154340-be6161a56a0c', 400) },
  { id: 'renovation', label: 'Renovation', emoji: '🏠', image: img('photo-1503387762-592deb58ef4e', 400) },
  { id: 'makeup', label: 'Makeup & Styling', emoji: '💄', image: img('photo-1487412947147-5cebf100ffc2', 400) },
  { id: 'mosquito', label: 'Mosquito & Safety Net', emoji: '🦟', image: img('photo-1493809842364-78817add7ffb', 400) },
  { id: 'village', label: 'Village Services', emoji: '🌾', image: img('photo-1542838132-92c53300491e', 400) },
  { id: 'milk', label: 'Milk & Dairy', emoji: '🥛', image: img('photo-1550583724-b2692b85b150', 400) },
  { id: 'more', label: 'More Categories', emoji: '✨', image: img('photo-1581578731548-c64695cc6952', 400) },
  { id: 'need-helper', label: 'Human Help', emoji: '🤝', image: img('photo-1521791136064-7986c2920216', 400) },
];

interface Banner {
  id: string;
  title: string;
  pill: string;
  image: string;
}

const BANNERS: Banner[] = [
  { id: 'b1', title: 'Professional appliance repairs', pill: '30 Days warranty', image: img('photo-1556911220-bff31c812dba') },
  { id: 'b2', title: 'Deep cleaning for a fresh home', pill: 'Verified pros', image: img('photo-1581578731548-c64695cc6952') },
  { id: 'b3', title: 'Wall painting made easy', pill: 'Up to 30% off', image: img('photo-1562259949-e8e7689d7828') },
  { id: 'b4', title: 'Cooling & AC service', pill: 'Same-day visit', image: img('photo-1621905251189-08b45d6a269e') },
  { id: 'b5', title: 'Handyman & quick fixes', pill: 'Trusted experts', image: img('photo-1581092160562-40aa08e78837') },
];

interface ServiceItem {
  id: string;
  name: string;
  image: string;
  price?: string;
  off?: string;
}

interface ServiceSection {
  id: string;
  title: string;
  items: ServiceItem[];
}

const SERVICE_SECTIONS: ServiceSection[] = [
  {
    id: 'appliances',
    title: 'Appliances & Repair',
    items: [
      { id: 'a1', name: 'Microwave Repair', image: img('photo-1585659722983-3a675dabf23d') },
      { id: 'a2', name: 'Geyser Repair Service', image: img('photo-1581092160562-40aa08e78837') },
      { id: 'a3', name: 'Water Purifier Service', image: img('photo-1571175443880-49e1d25b2bc5') },
      { id: 'a4', name: 'Washing Machine Repair', image: img('photo-1556911220-bff31c812dba') },
    ],
  },
  {
    id: 'handyman',
    title: 'Handyman Repair & Service',
    items: [
      { id: 'h1', name: 'Furniture Assembly', image: img('photo-1555041469-a586c61ea9bc') },
      { id: 'h2', name: 'TV Installation', image: img('photo-1593359677879-a4bb92f829d1') },
      { id: 'h3', name: 'Tile Grouting', image: img('photo-1600607687939-ce8a6c25118c') },
    ],
  },
  {
    id: 'cleaning',
    title: 'Cleaning & Pest Control',
    items: [
      { id: 'c1', name: 'Full House Cleaning', image: img('photo-1581578731548-c64695cc6952') },
      { id: 'c2', name: 'Bathroom Cleaning', image: img('photo-1556911220-bff31c812dba') },
      { id: 'c3', name: 'Kitchen Cleaning', image: img('photo-1556911220-bff31c812dba') },
    ],
  },
  {
    id: 'painting',
    title: 'Painting & Water proofing',
    items: [
      { id: 'p1', name: 'Wall Painting', image: img('photo-1562259949-e8e7689d7828') },
      { id: 'p2', name: 'Waterproofing', image: img('photo-1600607687939-ce8a6c25118c') },
      { id: 'p3', name: 'Texture & Wallpaper', image: img('photo-1502005229762-cf1b2da7c5d6') },
    ],
  },
];

const MOST_BOOKED: ServiceItem[] = [
  { id: 'm1', name: 'AC Deep Cleaning', image: img('photo-1621905251189-08b45d6a269e'), price: '₹599', off: '29% Off' },
  { id: 'm2', name: 'Bathroom Cleaning', image: img('photo-1581578731548-c64695cc6952'), price: '₹399', off: '15% Off' },
  { id: 'm3', name: 'Sofa Cleaning', image: img('photo-1493663284031-b7e3aefcae8e'), price: '₹899', off: '20% Off' },
  { id: 'm4', name: 'Wall Painting', image: img('photo-1562259949-e8e7689d7828'), price: '₹1,299', off: '10% Off' },
];

/* ------------------------------ MyVilej (village) ------------------------------ */

const VILLAGE_SERVICES: CategoryTile[] = [
  { id: 'v-carpenter', label: 'Carpenter', emoji: '🪚', image: img('photo-1504148455328-c376907d081c', 400) },
  { id: 'v-tractor', label: 'Tractor on rent', emoji: '🚜', image: img('photo-1560493676-04071c5f467b', 400) },
  { id: 'v-tailor', label: 'Tailor', emoji: '🧵', image: img('photo-1558618666-fcd25c85cd64', 400) },
  { id: 'v-electrician', label: 'Electrician', emoji: '💡', image: img('photo-1621905251189-08b45d6a269e', 400) },
  { id: 'v-milk', label: 'Milk collection', emoji: '🥛', image: img('photo-1550583724-b2692b85b150', 400) },
  { id: 'v-tuition', label: 'Tuition & coaching', emoji: '📚', image: img('photo-1509062522246-3755977927d7', 400) },
  { id: 'v-grocery', label: 'Grocery & kirana', emoji: '🛒', image: img('photo-1542838132-92c53300491e', 400) },
  { id: 'v-barber', label: 'Barber', emoji: '💈', image: img('photo-1621605815971-fbc98d665033', 400) },
  { id: 'v-vet', label: 'Veterinary doctor', emoji: '🐄', image: img('photo-1548199973-03cce0bbc87b', 400) },
  { id: 'v-plumbing', label: 'Plumbing', emoji: '🚰', image: img('photo-1607472586893-edb57bdc0e39', 400) },
];

const VILLAGE_MARKETPLACE: ServiceItem[] = [
  { id: 'vm1', name: 'Fresh vegetables', image: img('photo-1542838132-92c53300491e'), price: '₹40 /kg' },
  { id: 'vm2', name: 'Organic grains', image: img('photo-1557844352-761f2565b576'), price: '₹80 /kg' },
  { id: 'vm3', name: 'Farm-fresh fruits', image: img('photo-1540420773420-3366772f4999'), price: '₹60 /kg' },
  { id: 'vm4', name: 'Honey & spices', image: img('photo-1488459716781-31db52582fe9'), price: '₹350 /jar' },
];

const VILLAGE_NEWS: Array<{ id: string; tag: string; headline: string; date: string }> = [
  { id: 'vn1', tag: 'Market', headline: 'Mandi opens new organic vegetable stall this week', date: 'Today' },
  { id: 'vn2', tag: 'Health', headline: 'Free veterinary camp at the panchayat ground on Sunday', date: '2 days ago' },
  { id: 'vn3', tag: 'Dairy', headline: 'New milk collection centre timing: 6 AM – 9 AM', date: '3 days ago' },
  { id: 'vn4', tag: 'Farming', headline: 'Monsoon crop advisory for paddy & pulses farmers', date: '5 days ago' },
];

/* ------------------------------ LocalMilk (dairy) ------------------------------ */

const MILK_PRODUCTS: ServiceItem[] = [
  { id: 'mk1', name: 'Cow Milk', image: img('photo-1550583724-b2692b85b150'), price: '₹32 / 500ml', off: 'Fresh' },
  { id: 'mk2', name: 'Buffalo Milk', image: img('photo-1563636619-e9143da7973b'), price: '₹38 / 500ml' },
  { id: 'mk3', name: 'Fresh Curd', image: img('photo-1628088062854-d1870b4553da'), price: '₹25 / 200g' },
  { id: 'mk4', name: 'Paneer', image: img('photo-1628088062854-d1870b4553da'), price: '₹95 / 200g' },
  { id: 'mk5', name: 'Desi Ghee', image: img('photo-1474979266404-7eaacbcd87c5'), price: '₹320 / 250ml' },
  { id: 'mk6', name: 'Buttermilk', image: img('photo-1563636619-e9143da7973b'), price: '₹20 / 500ml' },
];

const MILK_PLANS: Array<{ id: string; name: string; detail: string; price: string; save: string; popular?: boolean }> = [
  { id: 'pl1', name: 'Daily Delivery', detail: '1 litre cow milk every morning', price: '₹64', save: 'Pay as you go' },
  { id: 'pl2', name: 'Weekly Pack', detail: '7 days · 1 litre/day', price: '₹420', save: 'Save ₹28', popular: true },
  { id: 'pl3', name: 'Monthly Family Pack', detail: '30 days · 2 litres/day', price: '₹3,480', save: 'Save ₹360' },
];

/* ------------------------------ Demo providers ------------------------------ */

interface ProviderDetailRow {
  label: string;
  value: string;
}

interface Provider {
  id: string;
  name: string;
  category: string;
  service: string;
  categoryLabel: string;
  title: string;
  locality: string;
  price: string;
  priceUnit: string;
  scope: string;
  details: ProviderDetailRow[];
  rating: number;
  reviews: number;
  jobs: number;
  years: number;
  verified: boolean;
  image: string;
}

const PROVIDERS: Provider[] = [
  {
    id: 'p-ap1', name: 'CoolTech Appliance Care', category: 'appliances', service: 'Microwave Repair',
    categoryLabel: 'Appliance Repair',
    title: 'CoolTech Pro: AC Gas Refill, Deep Jet Service & Fridge Repair',
    locality: 'Madhapur / Hitech City, Hyderabad',
    price: '₹499', priceUnit: '/service',
    scope: 'Authorized multi-brand technicians for Daikin, LG, Voltas, Samsung & BlueStar. Foam jet AC cleaning, PCB repair, refrigerator compressor & washing machine drum service at your doorstep in 45 mins.',
    details: [
      { label: 'Brand Expertise', value: 'Daikin, LG, Samsung, Voltas, Bosch' },
      { label: 'Service Warranty', value: '60 Days' },
      { label: 'Provider', value: 'CoolTech Appliance Care' },
    ],
    rating: 4.9, reviews: 312, jobs: 312, years: 8, verified: true, image: img('photo-1472099645785-5658abf4ff4e'),
  },
  {
    id: 'p-c1', name: 'Suresh Reddy Home Care', category: 'cleaning', service: 'Full house cleaning',
    categoryLabel: 'Full House Cleaning',
    title: 'Deep Clean Pro: Full House, Kitchen & Bathroom Deep Cleaning',
    locality: 'Madhapur / Hitech City, Hyderabad',
    price: '₹1,499', priceUnit: '/service',
    scope: 'Trained housekeeping team for a complete home deep clean. Includes kitchen degreasing, bathroom sanitisation, floor scrubbing and dusting of every room using eco-friendly chemicals.',
    details: [
      { label: 'Team Size', value: '2 – 3 professionals' },
      { label: 'Duration', value: '3 – 4 hours' },
      { label: 'Provider', value: 'Suresh Reddy Home Care' },
    ],
    rating: 4.8, reviews: 320, jobs: 320, years: 6, verified: true, image: img('photo-1507003211169-0a1dd7228f2d'),
  },
  {
    id: 'p-c2', name: 'Lakshmi Devi Cleaning', category: 'cleaning', service: 'Bathroom cleaning',
    categoryLabel: 'Bathroom Cleaning',
    title: 'Sparkle Bath: Deep Bathroom & Toilet Sanitisation',
    locality: 'Gachibowli, Hyderabad',
    price: '₹399', priceUnit: '/service',
    scope: 'Hard-water stain removal, tile scrubbing, drain cleaning and complete sanitisation of bathrooms and toilets with hospital-grade disinfectants.',
    details: [
      { label: 'Duration', value: '60 – 90 mins' },
      { label: 'Chemicals', value: 'Food-safe, eco-friendly' },
      { label: 'Provider', value: 'Lakshmi Devi Cleaning' },
    ],
    rating: 4.7, reviews: 210, jobs: 210, years: 4, verified: true, image: img('photo-1573496359142-b8d87734a5a2'),
  },
  {
    id: 'p-p1', name: 'Ravi Kumar Painting', category: 'painting', service: 'Full home painting',
    categoryLabel: 'Painting & Water proofing',
    title: 'FreshCoat Pro: Full Home Interior Painting with Putty & Primer',
    locality: 'Kondapur, Hyderabad',
    price: '₹12,999', priceUnit: '/service',
    scope: 'Complete interior painting with 2 coats of premium emulsion, wall putty, primer and post-work cleanup. Furniture covered and protected throughout.',
    details: [
      { label: 'Paint Brand', value: 'Asian Paints / Berger' },
      { label: 'Warranty', value: '1 Year' },
      { label: 'Provider', value: 'Ravi Kumar Painting' },
    ],
    rating: 4.9, reviews: 180, jobs: 180, years: 9, verified: true, image: img('photo-1560250097-0b93528c311a'),
  },
  {
    id: 'p-m1', name: 'Kiran Movers', category: 'movers', service: 'Local house shifting',
    categoryLabel: 'Movers & Storage',
    title: 'SafeShift: Local House Shifting with Packing & Unpacking',
    locality: 'Kukatpally, Hyderabad',
    price: '₹2,499', priceUnit: '/service',
    scope: 'Trained packers, bubble-wrap and carton packing, loading/unloading and safe transport for local house shifting within the city.',
    details: [
      { label: 'Team Size', value: '4 professionals' },
      { label: 'Vehicle', value: '14 ft closed truck' },
      { label: 'Provider', value: 'Kiran Movers' },
    ],
    rating: 4.6, reviews: 410, jobs: 410, years: 7, verified: true, image: img('photo-1472099645785-5658abf4ff4e'),
  },
  {
    id: 'p-r1', name: 'Anil Interiors', category: 'renovation', service: 'Kitchen renovation',
    categoryLabel: 'Renovation',
    title: 'Modular Kitchen Renovation with Cabinets & Countertop',
    locality: 'Banjara Hills, Hyderabad',
    price: '₹45,000', priceUnit: '/service',
    scope: 'Design and execution of modular kitchen renovation — cabinets, countertop, chimney, sink and electrical points, with a project manager assigned.',
    details: [
      { label: 'Timeline', value: '2 – 3 weeks' },
      { label: 'Material', value: 'BWP ply + quartz top' },
      { label: 'Provider', value: 'Anil Interiors' },
    ],
    rating: 4.8, reviews: 95, jobs: 95, years: 11, verified: true, image: img('photo-1506794778202-cad84cf45f1d'),
  },
  {
    id: 'p-mk1', name: 'Priya Beauty Studio', category: 'makeup', service: 'Bridal makeup',
    categoryLabel: 'Makeup & Styling',
    title: 'Bridal Glow: HD Makeup, Hair Styling & Draping',
    locality: 'Jubilee Hills, Hyderabad',
    price: '₹4,999', priceUnit: '/service',
    scope: 'HD airbrush bridal makeup with premium products, hair styling, saree draping and touch-up kit. Studio or at-home service available.',
    details: [
      { label: 'Products', value: 'MAC, Huda, Bobbi Brown' },
      { label: 'Trial', value: 'Included' },
      { label: 'Provider', value: 'Priya Beauty Studio' },
    ],
    rating: 4.9, reviews: 260, jobs: 260, years: 5, verified: true, image: img('photo-1580489944761-15a19d654956'),
  },
  {
    id: 'p-ms1', name: 'SafeNet Services', category: 'mosquito', service: 'Window mosquito net',
    categoryLabel: 'Mosquito & Safety Net',
    title: 'MosquitoShield: Custom Window & Balcony Mosquito Nets',
    locality: 'Secunderabad, Hyderabad',
    price: '₹1,200', priceUnit: '/service',
    scope: 'Custom-measured, rust-free stainless steel mosquito nets for windows and balconies with professional fitting and a warranty.',
    details: [
      { label: 'Material', value: 'SS 304 mesh' },
      { label: 'Warranty', value: '3 Years' },
      { label: 'Provider', value: 'SafeNet Services' },
    ],
    rating: 4.5, reviews: 150, jobs: 150, years: 4, verified: true, image: img('photo-1544005313-94ddf0286df2'),
  },
  {
    id: 'p-hm1', name: 'Rahul Handyman', category: 'handyman', service: 'TV Installation',
    categoryLabel: 'Handyman Repair & Service',
    title: 'TV Wall Mount Installation & Cable Management',
    locality: 'Madhapur / Hitech City, Hyderabad',
    price: '₹599', priceUnit: '/service',
    scope: 'Wall-mount installation for LED/OLED TVs up to 65", with cable concealment, levelling and post-install testing.',
    details: [
      { label: 'TV Size', value: 'Up to 65 inches' },
      { label: 'Warranty', value: '30 Days' },
      { label: 'Provider', value: 'Rahul Handyman' },
    ],
    rating: 4.6, reviews: 140, jobs: 140, years: 5, verified: true, image: img('photo-1506794778202-cad84cf45f1d'),
  },
  {
    id: 'p-v1', name: 'Ramu Carpenter', category: 'village', service: 'Carpenter',
    categoryLabel: 'Village Services',
    title: 'Ramu Carpentry: Furniture Repair & Custom Woodwork',
    locality: 'Shamirpet, Hyderabad',
    price: '₹499', priceUnit: '/service',
    scope: 'Door, window and furniture repair, custom wooden shelves and local carpentry work with 20+ years of family experience.',
    details: [
      { label: 'Experience', value: '20+ years' },
      { label: 'Service Area', value: 'Shamirpet & nearby villages' },
      { label: 'Provider', value: 'Ramu Carpenter' },
    ],
    rating: 4.6, reviews: 88, jobs: 88, years: 8, verified: true, image: img('photo-1507003211169-0a1dd7228f2d'),
  },
  {
    id: 'p-v2', name: 'Ganesh Tractor', category: 'village', service: 'Tractor on rent',
    categoryLabel: 'Village Services',
    title: 'Ganesh Tractor: Farm Tractor & Rotavator on Rent',
    locality: 'Medchal, Hyderabad',
    price: '₹800', priceUnit: '/hour',
    scope: 'Tractor with rotavator for ploughing, levelling and field preparation. Operator included, diesel billed separately.',
    details: [
      { label: 'Equipment', value: '45 HP tractor + rotavator' },
      { label: 'Operator', value: 'Included' },
      { label: 'Provider', value: 'Ganesh Tractor' },
    ],
    rating: 4.4, reviews: 42, jobs: 42, years: 5, verified: false, image: img('photo-1472099645785-5658abf4ff4e'),
  },
  {
    id: 'p-ml1', name: 'LocalMilk Dairy', category: 'milk', service: 'Cow Milk',
    categoryLabel: 'Milk & Dairy',
    title: 'LocalMilk: Farm-Fresh Cow Milk Delivered Daily',
    locality: 'Madhapur / Hitech City, Hyderabad',
    price: '₹32', priceUnit: '/500ml',
    scope: 'A2 cow milk collected from local farms every morning, chilled and delivered to your doorstep before 7 AM. Subscription and one-time orders available.',
    details: [
      { label: 'Fat Content', value: '3.5% – 4%' },
      { label: 'Delivery', value: 'Daily before 7 AM' },
      { label: 'Provider', value: 'LocalMilk Dairy' },
    ],
    rating: 4.8, reviews: 520, jobs: 520, years: 6, verified: true, image: img('photo-1573496359142-b8d87734a5a2'),
  },
  {
    id: 'p-ml2', name: 'Sri Dairy Farm', category: 'milk', service: 'Buffalo Milk',
    categoryLabel: 'Milk & Dairy',
    title: 'Sri Dairy: Creamy Buffalo Milk & Fresh Curd',
    locality: 'Gachibowli, Hyderabad',
    price: '₹38', priceUnit: '/500ml',
    scope: 'Fresh buffalo milk and homemade curd from a local family dairy. No preservatives, delivered daily in glass bottles.',
    details: [
      { label: 'Fat Content', value: '6% – 7%' },
      { label: 'Packaging', value: 'Glass bottles' },
      { label: 'Provider', value: 'Sri Dairy Farm' },
    ],
    rating: 4.7, reviews: 310, jobs: 310, years: 9, verified: true, image: img('photo-1560250097-0b93528c311a'),
  },
];

function providersFor(category: string, item: string): Provider[] {
  const needle = item.trim().toLowerCase();
  const exact = PROVIDERS.filter((p) => p.category === category && p.service.toLowerCase() === needle);
  if (exact.length > 0) return exact;
  return PROVIDERS.filter((p) => p.category === category);
}

const CATEGORY_SIDEBAR: Array<{ id: string; label: string; image: string }> = [
  { id: 'cleaning', label: 'Cleaning & Pest Control', image: img('photo-1581578731548-c64695cc6952') },
  { id: 'painting', label: 'Painting & Water proofing', image: img('photo-1562259949-e8e7689d7828') },
  { id: 'movers', label: 'Movers & Storage', image: img('photo-1600585154340-be6161a56a0c') },
  { id: 'renovation', label: 'Renovation', image: img('photo-1600607687939-ce8a6c25118c') },
  { id: 'makeup', label: 'Makeup & Styling', image: img('photo-1487412947147-5cebf100ffc2') },
  { id: 'mosquito', label: 'Mosquito & Safety Net', image: img('photo-1493809842364-78817add7ffb') },
  { id: 'village', label: 'Village Services', image: img('photo-1542838132-92c53300491e') },
  { id: 'milk', label: 'Milk & Dairy', image: img('photo-1550583724-b2692b85b150') },
  { id: 'appliances', label: 'Appliances & Repair', image: img('photo-1585659722983-3a675dabf23d') },
  { id: 'handyman', label: 'Handyman Repair', image: img('photo-1555041469-a586c61ea9bc') },
];

const CATEGORY_ACCENT: Record<string, { bar: string; bg: string; text: string; ring: string }> = {
  cleaning: { bar: '#16a34a', bg: '#ecfdf5', text: '#14532d', ring: '#86efac' },
  painting: { bar: '#2563eb', bg: '#eff6ff', text: '#1e3a8a', ring: '#93c5fd' },
  movers: { bar: '#ea580c', bg: '#fff7ed', text: '#9a3412', ring: '#fdba74' },
  renovation: { bar: '#7c3aed', bg: '#f5f3ff', text: '#5b21b6', ring: '#c4b5fd' },
  makeup: { bar: '#db2777', bg: '#fdf2f8', text: '#9d174d', ring: '#f9a8d4' },
  mosquito: { bar: '#0f766e', bg: '#f0fdfa', text: '#115e59', ring: '#5eead4' },
  village: { bar: '#65a30d', bg: '#f7fee7', text: '#3f6212', ring: '#bef264' },
  milk: { bar: '#0284c7', bg: '#f0f9ff', text: '#075985', ring: '#7dd3fc' },
  appliances: { bar: '#dc2626', bg: '#fef2f2', text: '#991b1b', ring: '#fca5a5' },
  handyman: { bar: '#ca8a04', bg: '#fefce8', text: '#854d0e', ring: '#fde047' },
};

function accentFor(id: string) {
  return CATEGORY_ACCENT[id] ?? { bar: '#3b82f6', bg: '#eff6ff', text: '#1e3a8a', ring: '#93c5fd' };
}

const CATEGORY_GROUPS: Record<string, Array<{ heading: string; items: string[] }>> = {
  cleaning: [
    { heading: 'CLEANING', items: ['Full house cleaning', 'Bathroom cleaning', 'Kitchen Cleaning', 'Sofa, Carpet & Mattress Cleaning', 'Water Tank & Sump Cleaning', 'Marble Polishing'] },
    { heading: 'PEST CONTROL', items: ['Pest control', 'Cockroach Control', 'Bed Bug Control'] },
  ],
  painting: [
    { heading: 'PAINTING', items: ['Full home painting', 'Single wall painting', 'Texture painting', 'Waterproofing'] },
    { heading: 'WATER PROOFING', items: ['Terrace waterproofing', 'Bathroom waterproofing', 'Wall seepage treatment'] },
  ],
  movers: [
    { heading: 'MOVERS & STORAGE', items: ['Local house shifting', 'Mini truck booking', 'Packing & unpacking', 'Storage units'] },
  ],
  renovation: [
    { heading: 'RENOVATION', items: ['Kitchen renovation', 'Bathroom renovation', 'False ceiling', 'Carpentry work'] },
  ],
  makeup: [
    { heading: 'MAKEUP & STYLING', items: ['Bridal makeup', 'Party makeup', 'Hair styling', 'Manicure & pedicure'] },
  ],
  mosquito: [
    { heading: 'MOSQUITO & SAFETY NET', items: ['Window mosquito net', 'Balcony safety net', 'Children safety net'] },
  ],
  village: [
    { heading: 'LOCAL SERVICES', items: ['Carpenter', 'Tractor on rent', 'Tailor', 'Electrician', 'Milk collection', 'Tuition & coaching', 'Grocery & kirana', 'Barber', 'Veterinary doctor', 'Plumbing'] },
    { heading: 'VILLAGE MARKETPLACE', items: ['Fresh vegetables', 'Organic grains', 'Farm-fresh fruits', 'Honey & spices'] },
    { heading: 'VILLAGE UPDATES', items: ['Mandi opens new organic vegetable stall', 'Free veterinary camp on Sunday', 'New milk collection centre timing', 'Monsoon crop advisory'] },
  ],
  milk: [
    { heading: 'MILK & DAIRY', items: ['Cow Milk', 'Buffalo Milk', 'Fresh Curd', 'Paneer', 'Desi Ghee', 'Buttermilk'] },
    { heading: 'SUBSCRIPTION PLANS', items: ['Daily Delivery', 'Weekly Pack', 'Monthly Family Pack'] },
  ],
  appliances: [
    { heading: 'APPLIANCE REPAIR', items: ['Microwave Repair', 'Geyser Repair Service', 'Water Purifier Service', 'Washing Machine Repair', 'Chimney Repair & Service', 'Gas Pipeline Installation', 'Hob Services'] },
  ],
  handyman: [
    { heading: 'HANDYMAN REPAIR', items: ['Furniture Assembly', 'TV Installation', 'Tile Grouting'] },
  ],
};

function itemKey(name: string): string {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const ITEM_IMAGES: Record<string, string> = {
  'full-house-cleaning': img('photo-1581578731548-c64695cc6952', 400),
  'bathroom-cleaning': img('photo-1600566753190-17f0baa2a6c3', 400),
  'kitchen-cleaning': img('photo-1556911220-bff31c812dba', 400),
  'sofa-carpet-mattress-cleaning': img('photo-1493663284031-b7e3aefcae8e', 400),
  'water-tank-sump-cleaning': img('photo-1571175443880-49e1d25b2bc5', 400),
  'marble-polishing': img('photo-1600566752355-35792bedcfea', 400),
  'pest-control': img('photo-1584622650111-993a426fbf0a', 400),
  'cockroach-control': img('photo-1584622650111-993a426fbf0a', 400),
  'bed-bug-control': img('photo-1631049307264-da0ec9d70304', 400),
  'full-home-painting': img('photo-1562259949-e8e7689d7828', 400),
  'single-wall-painting': img('photo-1589939705384-5185137a7f0f', 400),
  'texture-painting': img('photo-1502005229762-cf1b2da7c5d6', 400),
  waterproofing: img('photo-1600607687939-ce8a6c25118c', 400),
  'terrace-waterproofing': img('photo-1503387762-592deb58ef4e', 400),
  'bathroom-waterproofing': img('photo-1600566753086-00f18fb6b3ea', 400),
  'wall-seepage-treatment': img('photo-1562259949-e8e7689d7828', 400),
  'local-house-shifting': img('photo-1600585154340-be6161a56a0c', 400),
  'mini-truck-booking': img('photo-1600585154340-be6161a56a0c', 400),
  'packing-unpacking': img('photo-1484101403633-562f891dc89a', 400),
  'storage-units': img('photo-1553413077-190dd305871c', 400),
  'kitchen-renovation': img('photo-1556912173-46c336c7fd55', 400),
  'bathroom-renovation': img('photo-1600566753086-00f18fb6b3ea', 400),
  'false-ceiling': img('photo-1600210492486-724fe5c67fb0', 400),
  'carpentry-work': img('photo-1504148455328-c376907d081c', 400),
  carpenter: img('photo-1504148455328-c376907d081c', 400),
  'bridal-makeup': img('photo-1487412947147-5cebf100ffc2', 400),
  'party-makeup': img('photo-1522337360788-8b13dee7a37e', 400),
  'hair-styling': img('photo-1560066984-138dadb4c035', 400),
  'manicure-pedicure': img('photo-1519014816548-bf5fe059798b', 400),
  'window-mosquito-net': img('photo-1493809842364-78817add7ffb', 400),
  'balcony-safety-net': img('photo-1564013799919-ab600027ffc6', 400),
  'children-safety-net': img('photo-1560185127-6ed189bf02f4', 400),
  'tractor-on-rent': img('photo-1560493676-04071c5f467b', 400),
  tailor: img('photo-1558618666-fcd25c85cd64', 400),
  electrician: img('photo-1621905251189-08b45d6a269e', 400),
  'milk-collection': img('photo-1550583724-b2692b85b150', 400),
  'tuition-coaching': img('photo-1509062522246-3755977927d7', 400),
  'grocery-kirana': img('photo-1542838132-92c53300491e', 400),
  barber: img('photo-1621605815971-fbc98d665033', 400),
  'veterinary-doctor': img('photo-1548199973-03cce0bbc87b', 400),
  plumbing: img('photo-1607472586893-edb57bdc0e39', 400),
  'fresh-vegetables': img('photo-1542838132-92c53300491e', 400),
  'organic-grains': img('photo-1557844352-761f2565b576', 400),
  'farm-fresh-fruits': img('photo-1540420773420-3366772f4999', 400),
  'honey-spices': img('photo-1488459716781-31db52582fe9', 400),
  'mandi-opens-new-organic-vegetable-stall': img('photo-1542838132-92c53300491e', 400),
  'free-veterinary-camp-on-sunday': img('photo-1548199973-03cce0bbc87b', 400),
  'new-milk-collection-centre-timing': img('photo-1550583724-b2692b85b150', 400),
  'monsoon-crop-advisory': img('photo-1560493676-04071c5f467b', 400),
  'cow-milk': img('photo-1550583724-b2692b85b150', 400),
  'buffalo-milk': img('photo-1563636619-e9143da7973b', 400),
  'fresh-curd': img('photo-1628088062854-d1870b4553da', 400),
  paneer: img('photo-1631452180519-c014fe946bc7', 400),
  'desi-ghee': img('photo-1474979266404-7eaacbcd87c5', 400),
  buttermilk: img('photo-1550583724-b2692b85b150', 400),
  'daily-delivery': img('photo-1550583724-b2692b85b150', 400),
  'weekly-pack': img('photo-1628088062854-d1870b4553da', 400),
  'monthly-family-pack': img('photo-1563636619-e9143da7973b', 400),
  'microwave-repair': img('photo-1585659722983-3a675dabf23d', 400),
  'geyser-repair-service': img('photo-1552321554-5fefe8c9ef14', 400),
  'water-purifier-service': img('photo-1571175443880-49e1d25b2bc5', 400),
  'washing-machine-repair': img('photo-1626806787461-102c1bfaaea1', 400),
  'chimney-repair-service': img('photo-1556911220-bff31c812dba', 400),
  'gas-pipeline-installation': img('photo-1556912173-46c336c7fd55', 400),
  'hob-services': img('photo-1556911220-e15b29be8c8f', 400),
  'furniture-assembly': img('photo-1555041469-a586c61ea9bc', 400),
  'tv-installation': img('photo-1593359677879-a4bb92f829d1', 400),
  'tile-grouting': img('photo-1600607687939-ce8a6c25118c', 400),
};

function itemImage(name: string, categoryId?: string): string {
  const key = itemKey(name);
  if (ITEM_IMAGES[key]) return ITEM_IMAGES[key];
  const fromCatalog = [
    ...SERVICE_SECTIONS.flatMap((section) => section.items),
    ...MOST_BOOKED,
    ...VILLAGE_MARKETPLACE,
  ].find((row) => itemKey(row.name) === key);
  if (fromCatalog?.image) return fromCatalog.image;
  const village = VILLAGE_SERVICES.find((row) => itemKey(row.label) === key);
  if (village?.image) return village.image;
  return CATEGORY_SIDEBAR.find((row) => row.id === categoryId)?.image ?? img('photo-1581578731548-c64695cc6952', 400);
}

/* ------------------------------- Sub-views ------------------------------- */

function WhatsAppServiceSearch({
  value,
  onChange,
  open,
  onOpen,
  onClose,
  className = '',
}: {
  value: string;
  onChange: (value: string) => void;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  if (!open) {
    return (
      <button
        type="button"
        data-testid="services-search-icon"
        aria-label="Search"
        onClick={onOpen}
        className={`inline-flex h-9 w-9 items-center justify-center rounded-full text-[#111827] hover:bg-[#f3f4f6] ${className}`.trim()}
      >
        <Search className="h-5 w-5" aria-hidden="true" />
      </button>
    );
  }

  return (
    <div className={`flex min-w-0 flex-1 items-center gap-1 ${className}`.trim()} data-testid="services-whatsapp-search">
      <button
        type="button"
        onClick={onClose}
        aria-label="Close search"
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-[#f3f4f6]"
      >
        <ArrowLeft className="h-5 w-5" aria-hidden="true" />
      </button>
      <div className="flex min-h-9 min-w-0 flex-1 items-center rounded-lg bg-[#f0f2f5] px-3">
        <Search className="mr-2 h-4 w-4 shrink-0 text-[#667781]" aria-hidden="true" />
        <input
          ref={inputRef}
          id="triangle-service-search"
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Search…"
          aria-label="Search services"
          autoComplete="off"
          className="h-9 min-w-0 flex-1 bg-transparent text-[16px] text-[#111827] outline-none placeholder:text-[#667781] [&::-webkit-search-cancel-button]:hidden"
        />
        {value ? (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="Clear search"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#667781] hover:bg-[#e9edef]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </div>
  );
}

function CategoryGrid({ onOpen }: { onOpen: (id: string) => void }) {
  return (
    <div className="grid grid-cols-3 gap-x-3 gap-y-5">
      {CATEGORY_TILES.map((tile) => (
        <button
          key={tile.id}
          type="button"
          onClick={() => onOpen(tile.id)}
          data-testid={tile.id === 'need-helper' ? 'human-help-tile' : `services-category-tile-${tile.id}`}
          className="flex flex-col items-center gap-2 text-center"
        >
          <span
            className={`relative block h-[74px] w-[74px] overflow-hidden rounded-2xl bg-[#f4f5f7] shadow-sm ${
              tile.id === 'need-helper' ? 'shadow-md shadow-[#7c3aed]/25' : ''
            }`}
          >
            <SafeImage
              category="services"
              src={tile.image || itemImage(tile.label, tile.id)}
              alt=""
              className="h-full w-full object-cover"
              loading="lazy"
              sizes="74px"
              referrerPolicy="no-referrer"
            />
            {tile.id === 'need-helper' ? (
              <span className="absolute -right-1 -top-1 rounded-full bg-[#22c55e] px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wide text-white">
                New
              </span>
            ) : null}
          </span>
          <span className={`text-[13px] font-medium leading-[1.25] ${tile.id === 'need-helper' ? 'font-bold text-[#7c3aed]' : 'text-[#1f2937]'}`}>{tile.label}</span>
        </button>
      ))}
    </div>
  );
}

function BannerCarousel({
  index,
  setIndex,
  onBook,
}: {
  index: number;
  setIndex: (i: number) => void;
  onBook?: (bannerId: string) => void;
}) {
  const banner = BANNERS[index];
  return (
    <div>
      <div className="relative overflow-hidden rounded-2xl">
        <SafeImage category="services" src={banner.image} alt={banner.title} className="aspect-[16/9] w-full object-cover" loading="lazy" onError={(e) => { (e.target as HTMLImageElement).style.opacity = '0'; }} />
        <div className="absolute inset-0 bg-gradient-to-r from-black/45 via-black/10 to-transparent" />
        <div className="absolute inset-0 flex flex-col items-start justify-center gap-2 p-5">
          <h3 className="max-w-[60%] text-[22px] font-extrabold leading-[1.1] text-white drop-shadow">{banner.title}</h3>
          <span className="rounded bg-white/25 px-2 py-1 text-[11px] font-semibold text-white backdrop-blur">{banner.pill}</span>
          <button type="button" onClick={() => onBook?.(banner.id)} className="mt-1 rounded-md bg-white px-4 py-2 text-[13px] font-bold text-[#111827] shadow">
            Book Now
          </button>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-center gap-2">
        {BANNERS.map((b, i) => (
          <button
            key={b.id}
            type="button"
            aria-label={`Go to banner ${i + 1}`}
            onClick={() => setIndex(i)}
            className={`h-2.5 w-2.5 rounded-full transition ${i === index ? 'bg-[#3b82f6]' : 'bg-[#cbd5e1]'}`}
          />
        ))}
      </div>
    </div>
  );
}

function ServiceCard({ item, onOpen }: { item: ServiceItem; onOpen?: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="w-[132px] shrink-0 text-left">
      <div className="relative overflow-hidden rounded-xl bg-[#f4f5f7]">
        <SafeImage category="services" src={item.image} alt={item.name} className="aspect-square w-full object-cover" loading="lazy" onError={(e) => { (e.target as HTMLImageElement).style.opacity = '0'; }} />
        {item.off && (
          <span className="absolute right-1 top-1 rounded bg-[#16a34a] px-1.5 py-0.5 text-[10px] font-bold text-white">{item.off}</span>
        )}
      </div>
      <p className="mt-2 text-[13px] font-medium leading-4 text-[#1f2937]">{item.name}</p>
      {item.price && <p className="mt-1 text-[13px] font-bold text-[#111827]">{item.price}</p>}
    </button>
  );
}

function SectionRow({
  section,
  onSeeAll,
  onOpenItem,
}: {
  section: ServiceSection;
  onSeeAll: () => void;
  onOpenItem: (item: ServiceItem) => void;
}) {
  return (
    <section>
      <div className="flex items-center justify-between">
        <h2 className="text-[18px] font-bold text-[#111827]">{section.title}</h2>
        <button type="button" onClick={onSeeAll} className="rounded-md border border-[#3b82f6] px-3 py-1.5 text-[13px] font-semibold text-[#3b82f6]">
          See All
        </button>
      </div>
      <div className="-mx-4 mt-3 flex gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {section.items.map((item) => (
          <ServiceCard key={item.id} item={item} onOpen={() => onOpenItem(item)} />
        ))}
      </div>
    </section>
  );
}

/* ------------------------------ Categories view ------------------------------ */

function CategoriesView({
  activeId,
  onActiveId,
  onBack,
  onSelectItem,
  query,
  onQueryChange,
  searchOpen,
  onOpenSearch,
  onCloseSearch,
  searching,
  selectedItem,
  onOpenBookings,
}: {
  activeId: string;
  onActiveId: (id: string) => void;
  onBack: () => void;
  onSelectItem: (item: string) => void;
  query: string;
  onQueryChange: (value: string) => void;
  searchOpen: boolean;
  onOpenSearch: () => void;
  onCloseSearch: () => void;
  searching: boolean;
  selectedItem: string | null;
  onOpenBookings?: () => void;
}) {
  const groups = CATEGORY_GROUPS[activeId] ?? [];
  const [headingFilter, setHeadingFilter] = useState('all');
  const railRef = useRef<HTMLElement | null>(null);
  const resultsRef = useRef<HTMLDivElement | null>(null);
  const accent = accentFor(activeId);

  useEffect(() => {
    setHeadingFilter('all');
  }, [activeId]);

  useEffect(() => {
    const selected = railRef.current?.querySelector<HTMLElement>(`[data-category-id="${activeId}"]`);
    selected?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    resultsRef.current?.scrollTo({ top: 0 });
  }, [activeId, query, headingFilter]);

  const filteredGroups = useMemo(() => filterCategoryGroups(groups, query, headingFilter), [groups, query, headingFilter]);
  const activeLabel = CATEGORY_SIDEBAR.find((cat) => cat.id === activeId)?.label ?? 'Services';

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden" data-testid="services-categories-split" data-services-page="category">
      <header className="flex shrink-0 items-center gap-2 border-b border-[#e5e7eb] bg-white px-4 py-3">
        {searchOpen ? (
          <WhatsAppServiceSearch
            value={query}
            onChange={onQueryChange}
            open
            onOpen={onOpenSearch}
            onClose={onCloseSearch}
          />
        ) : (
          <>
            <button type="button" onClick={onBack} aria-label="Back" className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#f3f4f6]">
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-[18px] font-bold">Categories</h1>
              <p className="truncate text-[12px] font-semibold text-[#64748b]">{activeLabel}</p>
            </div>
            <WhatsAppServiceSearch
              value={query}
              onChange={onQueryChange}
              open={false}
              onOpen={onOpenSearch}
              onClose={onCloseSearch}
            />
            {onOpenBookings && (
              <button
                type="button"
                onClick={onOpenBookings}
                data-testid="human-help-my-bookings"
                className="inline-flex h-9 shrink-0 items-center rounded-full border border-[#c7d2fe] bg-[#eef2ff] px-3 text-[11px] font-bold text-[#4338ca]"
              >
                My bookings
              </button>
            )}
          </>
        )}
      </header>

      <div className="flex min-h-0 flex-1 overflow-hidden overscroll-none">
        <aside
          ref={railRef}
          aria-label="More Categories"
          data-testid="services-category-rail"
          className="w-[88px] shrink-0 overflow-y-auto overflow-x-hidden overscroll-contain border-r border-[#e5e7eb] bg-[#fafafa] md:w-[116px]"
        >
          {CATEGORY_SIDEBAR.map((cat) => {
            const active = cat.id === activeId;
            const color = accentFor(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                data-category-id={cat.id}
                aria-current={active ? 'true' : undefined}
                onClick={() => onActiveId(cat.id)}
                className="relative flex w-full flex-col items-center gap-1 border-b border-[#ececec] px-1.5 py-3 text-center"
                style={active ? { backgroundColor: color.bg, boxShadow: `inset 4px 0 0 ${color.bar}` } : undefined}
              >
                {active && (
                  <span
                    data-testid="services-category-accent"
                    className="absolute bottom-2 left-0 top-2 w-1.5 rounded-r-full"
                    style={{ backgroundColor: color.bar }}
                  />
                )}
                <SafeImage
                  category="services"
                  src={cat.image}
                  alt=""
                  className="h-11 w-11 rounded-lg object-cover md:h-12 md:w-12"
                  loading="lazy"
                  sizes="48px"
                  referrerPolicy="no-referrer"
                  style={active ? { boxShadow: `0 0 0 2px ${color.bar}` } : undefined}
                />
                <span
                  className={`text-[10.5px] leading-4 md:text-[11.5px] ${active ? 'font-extrabold' : 'font-medium text-[#475569]'}`}
                  style={active ? { color: color.text } : undefined}
                >
                  {cat.label}
                </span>
              </button>
            );
          })}
        </aside>

        <div
          ref={resultsRef}
          data-testid="services-category-results"
          className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain bg-white px-3 py-4"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-[13px] font-extrabold" style={{ color: accent.text }} data-testid="services-active-category-label">
              {activeLabel}
            </p>
          </div>
          {groups.length > 1 && (
            <div className="mb-4 flex flex-wrap gap-1.5" role="group" aria-label="Category filters">
              <button
                type="button"
                aria-pressed={headingFilter === 'all'}
                onClick={() => setHeadingFilter('all')}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${headingFilter === 'all' ? 'border-transparent text-white' : 'border-[#e5e7eb] text-[#475569]'}`}
                style={headingFilter === 'all' ? { backgroundColor: accent.bar } : undefined}
              >
                All
              </button>
              {groups.map((group) => (
                <button
                  key={group.heading}
                  type="button"
                  aria-pressed={headingFilter === group.heading}
                  onClick={() => setHeadingFilter(group.heading)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${headingFilter === group.heading ? 'border-transparent text-white' : 'border-[#e5e7eb] text-[#475569]'}`}
                  style={headingFilter === group.heading ? { backgroundColor: accent.bar } : undefined}
                >
                  {group.heading}
                </button>
              ))}
            </div>
          )}
          {searching ? (
            <p className="py-8 text-center text-[13px] font-semibold text-[#64748b]" data-testid="services-search-loading">Searching…</p>
          ) : filteredGroups.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-[#64748b]" data-testid="services-search-empty">
              {query.trim()
                ? `No services match “${query.trim()}” in ${activeLabel}.`
                : 'No services in this category.'}
            </p>
          ) : filteredGroups.map((group) => (
            <section key={group.heading} className="mb-6">
              <h2 className="mb-3 text-[14px] font-extrabold uppercase tracking-wide text-[#111827]">{group.heading}</h2>
              <div className="grid grid-cols-3 gap-x-2 gap-y-4">
                {group.items.map((item) => {
                  const picked = selectedItem === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={picked}
                      onClick={() => onSelectItem(item)}
                      className="flex flex-col items-center gap-1.5 rounded-xl p-1 text-center"
                      style={picked ? { backgroundColor: accent.bg, boxShadow: `inset 0 0 0 2px ${accent.ring}` } : undefined}
                    >
                      <span
                        className="block h-[72px] w-full overflow-hidden rounded-2xl bg-[#f4f5f7]"
                        style={picked ? { boxShadow: `0 0 0 2px ${accent.ring}` } : undefined}
                      >
                        <SafeImage
                          category="services"
                          src={itemImage(item, activeId)}
                          alt=""
                          className="h-full w-full object-cover"
                          loading="lazy"
                          sizes="88px"
                          referrerPolicy="no-referrer"
                        />
                      </span>
                      <span className="text-[11.5px] leading-4" style={{ color: picked ? accent.text : '#1f2937', fontWeight: picked ? 800 : 500 }}>
                        {item}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ Provider list view ------------------------------ */

function ProviderListView({
  category,
  item,
  onBack,
  onSelectProvider,
}: {
  category: string;
  item: string;
  onBack: () => void;
  onSelectProvider: (p: Provider) => void;
}) {
  const list = providersFor(category, item);
  const categoryLabel = CATEGORY_SIDEBAR.find((c) => c.id === category)?.label ?? category;
  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-[#e5e7eb] bg-white px-4 py-3">
        <button type="button" onClick={onBack} aria-label="Back" className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#f3f4f6]">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-[17px] font-bold">{item}</h1>
          <p className="truncate text-[11px] text-[#64748b]">{categoryLabel}</p>
        </div>
      </header>

      <div className="px-4 py-4">
        <p className="text-[12px] text-[#64748b]">{list.length} verified provider{list.length === 1 ? '' : 's'} available</p>
        <div className="mt-3 space-y-3">
          {list.map((p) => (
            <article key={p.id} className="rounded-2xl border border-[#e5e7eb] p-3">
              <div className="flex gap-3">
                <SafeImage category="services" src={p.image} alt={p.name} className="h-16 w-16 shrink-0 rounded-xl object-cover" loading="lazy" onError={(e) => { (e.target as HTMLImageElement).style.opacity = '0'; }} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="truncate text-[14px] font-bold">{p.name}</h2>
                      <p className="truncate text-[11.5px] text-[#64748b]">{p.service}</p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[#16a34a] px-1.5 py-0.5 text-[11px] font-bold text-white">
                      <Star className="h-3 w-3 fill-white" /> {p.rating.toFixed(1)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11.5px] text-[#64748b]">{p.jobs} jobs · {p.years} yrs experience</p>
                  <div className="mt-1.5 flex items-center justify-between">
                    <span className="text-[13px] font-extrabold text-[#111827]">{p.price}</span>
                    {p.verified && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                        <ShieldCheck className="h-3 w-3" /> Verified
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="mt-2.5 flex flex-col gap-2">
                <button type="button" onClick={() => onSelectProvider(p)} className="w-full rounded-lg bg-[#3b82f6] py-2 text-[12.5px] font-semibold text-white">View details</button>
                <SampleDeskContact compact subject={`${p.service} with ${p.name}`} />
              </div>
            </article>
          ))}
        </div>
        <p className="mt-4 rounded-xl bg-amber-50 p-3 text-[11px] leading-4 text-amber-800">
          Sample preview — providers, prices and ratings are simulated for demonstration only.
        </p>
      </div>
    </div>
  );
}

/* ------------------------------ Provider detail view ------------------------------ */

function ProviderDetailView({ provider, onBack }: { provider: Provider; onBack: () => void }) {
  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-[#e5e7eb] bg-white px-4 py-3">
        <button type="button" onClick={onBack} aria-label="Back" className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#f3f4f6]">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="text-[17px] font-bold">Provider details</h1>
      </header>

      <div className="px-4 pb-10 pt-4">
        <SafeImage category="services" src={provider.image} alt={provider.name} className="aspect-[16/10] w-full rounded-2xl object-cover" loading="lazy" onError={(e) => { (e.target as HTMLImageElement).style.opacity = '0'; }} />

        <p className="mt-4 text-[11px] font-bold tracking-[0.02em] text-[#3b82f6]">{provider.categoryLabel}</p>
        <h2 className="mt-1.5 text-[19px] font-extrabold leading-[1.2]">{provider.title}</h2>
        <p className="mt-1.5 flex items-center gap-1 text-[12.5px] text-[#64748b]">
          <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> {provider.locality}
        </p>
        <div className="mt-3 flex items-baseline justify-between gap-3">
          <p className="text-[19px] font-extrabold text-[#111827]">
            {provider.price}<span className="text-[12px] font-semibold text-[#64748b]"> {provider.priceUnit}</span>
          </p>
          <p className="text-[11px] font-semibold text-[#64748b]">Listed by the provider</p>
        </div>

        <section className="mt-5 border-t border-[#e5e7eb] pt-4">
          <h3 className="text-[15px] font-extrabold">Scope of work</h3>
          <p className="mt-1.5 text-[13px] leading-6 text-[#4b5563]">{provider.scope}</p>
        </section>

        <section className="mt-5 border-t border-[#e5e7eb] pt-4">
          <h3 className="mb-2 text-[15px] font-extrabold">Listed details</h3>
          <dl className="grid gap-2.5 sm:grid-cols-2">
            {provider.details.map((row) => (
              <div key={row.label} className="rounded-xl border border-[#e5e7eb] p-2.5">
                <dt className="text-[11px] font-semibold text-[#64748b]">{row.label}</dt>
                <dd className="mt-0.5 text-[13px] leading-5">{row.value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mt-5 border-t border-[#e5e7eb] pt-4">
          <h3 className="mb-1.5 text-[15px] font-extrabold">Provider</h3>
          <p className="text-[13px] font-semibold">{provider.name}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[#64748b]">
            {provider.verified && (
              <span className="inline-flex items-center gap-1 font-bold text-[#2563eb]">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Verified provider
              </span>
            )}
            <span className="inline-flex items-center gap-1 font-semibold text-[#334155]">
              <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" aria-hidden="true" /> {provider.rating.toFixed(1)} from {provider.reviews} reviews
            </span>
          </div>
          <div className="mt-3.5">
            <SampleDeskContact subject={`${provider.title} with ${provider.name}`} />
          </div>
          <p className="mt-3 rounded-xl border border-[#e5e7eb] p-3 text-[11px] leading-5 text-[#64748b]">
            Booking and payment are disabled for home services. Agree timing, scope and price with the provider; BookOurSpace does not take payment here.
          </p>
        </section>
      </div>
    </div>
  );
}

/* --------------------------------- Main --------------------------------- */

export function HomeTriangleExperience({ onClose, inline = false, incomingQuery, incomingNonce = 0 }: HomeTriangleExperienceProps) {
  const [bottomTab, setBottomTab] = useState<'home' | 'orders'>('home');
  const [view, setView] = useState<'home' | 'categories'>('home');
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [bannerIndex, setBannerIndex] = useState(0);
  const [activeCategory, setActiveCategory] = useState('cleaning');
  const [selectedSub, setSelectedSub] = useState<{ category: string; item: string } | null>(null);
  const [highlightItem, setHighlightItem] = useState<string | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<Provider | null>(null);
  const [helperJourneyOpen, setHelperJourneyOpen] = useState(
    () => parseServicesRoute(typeof window === 'undefined' ? '' : window.location.hash)?.page === 'helper',
  );
  const [humanHelpBookings, setHumanHelpBookings] = useState<HumanHelpBooking[]>(() => loadHumanHelpBookings());
  const [trackingBooking, setTrackingBooking] = useState<HumanHelpBooking | null>(null);

  const refreshHumanHelpBookings = () => setHumanHelpBookings(loadHumanHelpBookings());

  const searchAliases = (text: string) => {
    const alias = englishAliasForSpokenService(text, subcategoryTranslations);
    return alias && alias.toLowerCase() !== text.trim().toLowerCase() ? [alias] : [];
  };

  const goServicesPage = (
    route: Parameters<typeof hashForServicesRoute>[0],
    mode: 'push' | 'replace' = 'push',
  ) => {
    pinSectionRoute(hashForServicesRoute(route), mode);
  };

  const applyServicesHash = (rawHash = typeof window === 'undefined' ? '' : window.location.hash) => {
    const route = parseServicesRoute(rawHash);
    if (!route) return;
    if (route.page === 'orders') {
      setBottomTab('orders');
      setHelperJourneyOpen(false);
      setSelectedProvider(null);
      setSelectedSub(null);
      return;
    }
    setBottomTab('home');
    if (route.page === 'helper') {
      setHelperJourneyOpen(true);
      return;
    }
    setHelperJourneyOpen(false);
    if (route.page === 'home') {
      setView('home');
      setSelectedSub(null);
      setSelectedProvider(null);
      setHighlightItem(null);
      return;
    }
    const category = route.category ?? 'cleaning';
    setView('categories');
    setActiveCategory(category);
    const itemName = route.itemSlug
      ? findItemNameForSlug(CATEGORY_GROUPS, category, route.itemSlug) || route.itemSlug.replace(/-/g, ' ')
      : null;
    if (route.page === 'item' || route.page === 'provider') {
      if (itemName) {
        setSelectedSub({ category, item: itemName });
        setHighlightItem(itemName);
      }
      if (route.page === 'provider' && route.providerId) {
        const provider = PROVIDERS.find((row) => row.id === route.providerId) ?? null;
        setSelectedProvider(provider);
      } else {
        setSelectedProvider(null);
      }
      return;
    }
    setSelectedSub(null);
    setSelectedProvider(null);
  };

  const closeSearch = () => {
    setSearchOpen(false);
    setQuery('');
  };

  const runSearch = (raw?: string) => {
    const text = (raw ?? query).trim();
    if (raw !== undefined) setQuery(raw);
    setSearchOpen(true);
    setSearching(true);
    window.setTimeout(() => setSearching(false), 180);
    if (!text) return;
    const matched = findCategoryForQuery(text, CATEGORY_SIDEBAR, CATEGORY_GROUPS, searchAliases(text));
    if (matched && isServicesCategoryId(matched)) {
      goServicesPage({ page: 'categories', category: matched, itemSlug: null, providerId: null });
    }
  };

  useEffect(() => {
    if (!incomingQuery) return;
    runSearch(incomingQuery);
    // Incoming voice/hub search should run once per nonce, not on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingQuery, incomingNonce]);

  useEffect(() => {
    refreshHumanHelpBookings();
    const onChange = () => refreshHumanHelpBookings();
    window.addEventListener(HUMAN_HELP_BOOKINGS_EVENT, onChange);
    window.addEventListener('storage', onChange);
    return () => {
      window.removeEventListener(HUMAN_HELP_BOOKINGS_EVENT, onChange);
      window.removeEventListener('storage', onChange);
    };
  }, []);

  // Auto-advance the banner carousel.
  useEffect(() => {
    const timer = window.setInterval(() => setBannerIndex((i) => (i + 1) % BANNERS.length), 4000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    applyServicesHash();
    const onHash = () => applyServicesHash();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
    // Apply once on mount, then follow hash changes from category pages.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (searchOpen) {
        closeSearch();
        return;
      }
      const route = parseServicesRoute(window.location.hash);
      if (route?.page === 'provider' && route.category && route.itemSlug) {
        goServicesPage({ page: 'item', category: route.category, itemSlug: route.itemSlug, providerId: null });
      } else if (route?.page === 'item' && route.category) {
        goServicesPage({ page: 'categories', category: route.category, itemSlug: null, providerId: null });
      } else if (route?.page === 'categories' || route?.page === 'orders' || route?.page === 'helper') {
        goServicesPage({ page: 'home', category: null, itemSlug: null, providerId: null });
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, searchOpen]);

  const filteredSections = useMemo(() => {
    const q = query.trim();
    if (!q) return SERVICE_SECTIONS;
    return SERVICE_SECTIONS
      .map((section) => ({
        ...section,
        items: section.items.filter((item) => serviceTextMatchesQuery(item.name, q)),
      }))
      .filter((section) => section.items.length > 0);
  }, [query]);

  const openCategory = (id: string) => {
    if (id === 'need-helper') {
      goServicesPage({ page: 'helper', category: null, itemSlug: null, providerId: null });
      return;
    }
    if (id === 'more') {
      goServicesPage({ page: 'categories', category: 'cleaning', itemSlug: null, providerId: null });
      return;
    }
    if (isServicesCategoryId(id)) {
      goServicesPage({ page: 'categories', category: id, itemSlug: null, providerId: null });
    }
  };

  const openItemPage = (category: string, itemName: string) => {
    const matched = isServicesCategoryId(category)
      ? category
      : findCategoryForQuery(itemName, CATEGORY_SIDEBAR, CATEGORY_GROUPS, searchAliases(itemName));
    if (!matched || !isServicesCategoryId(matched)) return;
    goServicesPage({ page: 'item', category: matched, itemSlug: itemName, providerId: null });
  };

  const openCategoryPage = (category: ServicesCategoryId) => {
    goServicesPage({ page: 'categories', category, itemSlug: null, providerId: null });
  };

  const splitMode = bottomTab === 'home' && view === 'categories' && !selectedProvider && !selectedSub;
  const nestedServicesPage = bottomTab === 'home' && view !== 'home';

  if (trackingBooking) {
    return (
      <HelperLiveTracking
        bookingId={trackingBooking.bookingRef}
        taskLabel={trackingBooking.taskLabel}
        address={trackingBooking.address}
        initialLat={trackingBooking.customerLat}
        initialLng={trackingBooking.customerLng}
        onBack={() => {
          setTrackingBooking(null);
          goServicesPage({ page: 'orders', category: null, itemSlug: null, providerId: null }, 'replace');
        }}
      />
    );
  }

  if (helperJourneyOpen) {
    return (
      <HelperJourney
        inline={false}
        onClose={() => {
          refreshHumanHelpBookings();
          goServicesPage({ page: 'home', category: null, itemSlug: null, providerId: null });
        }}
      />
    );
  }

  return (
    <div
      className={
        inline
          ? 'bos-services-device-shell flex min-h-0 w-full flex-1 flex-col overflow-hidden bg-white text-[#1f2937]'
          : 'fixed inset-0 z-[71] flex flex-col overflow-hidden bg-white text-[#1f2937]'
      }
      role={inline ? undefined : 'dialog'}
      aria-modal={inline ? undefined : true}
      aria-label="Services app"
    >
      {(!nestedServicesPage || bottomTab === 'orders') && (
      <div className="shrink-0 border-b border-[#e5e7eb] bg-white">
        <div className="mx-auto flex h-12 max-w-[640px] items-center gap-2 px-4">
          {searchOpen && bottomTab === 'home' ? (
            <WhatsAppServiceSearch
              value={query}
              onChange={setQuery}
              open
              onOpen={() => setSearchOpen(true)}
              onClose={closeSearch}
            />
          ) : (
            <>
              <span className="text-[15px] font-black text-[#1d4ed8]">Services</span>
              {bottomTab === 'home' && (
                <WhatsAppServiceSearch
                  value={query}
                  onChange={setQuery}
                  open={false}
                  onOpen={() => setSearchOpen(true)}
                  onClose={closeSearch}
                  className="ml-auto"
                />
              )}
              <button
                type="button"
                onClick={() => {
                  if (bottomTab === 'orders') {
                    goServicesPage({ page: 'home', category: null, itemSlug: null, providerId: null });
                    return;
                  }
                  refreshHumanHelpBookings();
                  goServicesPage({ page: 'orders', category: null, itemSlug: null, providerId: null });
                }}
                data-testid="human-help-my-bookings"
                aria-pressed={bottomTab === 'orders'}
                className={`${bottomTab === 'home' ? '' : 'ml-auto '}inline-flex h-9 items-center rounded-full border border-[#c7d2fe] bg-[#eef2ff] px-3 text-[11px] font-bold text-[#4338ca]`}
              >
                My bookings
              </button>
            </>
          )}
        </div>
      </div>
      )}
      <div className="mx-auto flex min-h-0 w-full max-w-[640px] flex-1 flex-col overflow-hidden">

        {/* Content: page scroll on home; independent rail/results on categories. */}
        <div className={splitMode ? 'flex min-h-0 flex-1 flex-col overflow-hidden' : 'min-h-0 flex-1 overflow-y-auto overflow-x-hidden'}>
          {bottomTab === 'home' && view === 'home' && (
            <div className="px-4 pb-8 pt-4">
              {!query.trim() && (
              <>
              <CategoryGrid onOpen={openCategory} />

              <div className="mt-6">
                <BannerCarousel
                  index={bannerIndex}
                  setIndex={setBannerIndex}
                  onBook={(id) => {
                    const byBanner: Record<string, ServicesCategoryId> = {
                      b1: 'appliances',
                      b2: 'cleaning',
                      b3: 'painting',
                      b4: 'appliances',
                      b5: 'handyman',
                    };
                    openCategoryPage(byBanner[id] ?? 'cleaning');
                  }}
                />
              </div>

              <div className="mt-7">
                <h2 className="text-[18px] font-bold text-[#111827]">Most Booked Services</h2>
                <div className="-mx-4 mt-3 flex gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {MOST_BOOKED.map((item) => (
                    <ServiceCard key={item.id} item={item} onOpen={() => openItemPage('appliances', item.name)} />
                  ))}
                </div>
              </div>
              </>
              )}

              <div className="mt-7 space-y-7">
                {filteredSections.map((section) => (
                  <SectionRow
                    key={section.id}
                    section={section}
                    onSeeAll={() => isServicesCategoryId(section.id) && openCategoryPage(section.id)}
                    onOpenItem={(item) => openItemPage(section.id, item.name)}
                  />
                ))}
                {filteredSections.length === 0 && (
                  <p className="py-10 text-center text-sm text-[#64748b]">No services match “{query}”.</p>
                )}
              </div>

              {!query.trim() && (
              <>
              {/* Village Services (MyVilej) */}
              <div className="mt-7">
                <div className="flex items-center justify-between">
                  <h2 className="text-[18px] font-bold text-[#111827]">Village Services</h2>
                  <button type="button" onClick={() => openCategoryPage('village')} className="rounded-md border border-[#3b82f6] px-3 py-1.5 text-[13px] font-semibold text-[#3b82f6]">See All</button>
                </div>
                <div className="-mx-4 mt-3 flex gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {VILLAGE_SERVICES.map((item) => (
                    <button key={item.id} type="button" onClick={() => openItemPage('village', item.label)} className="flex w-[92px] shrink-0 flex-col items-center gap-1.5 rounded-xl border border-[#e5e7eb] bg-white p-2.5 text-center">
                      <span className="block h-[64px] w-[64px] overflow-hidden rounded-2xl bg-[#f4f5f7]">
                        <SafeImage category="services" src={item.image || itemImage(item.label, 'village')} alt="" className="h-full w-full object-cover" loading="lazy" sizes="64px" referrerPolicy="no-referrer" />
                      </span>
                      <span className="text-[11px] font-medium leading-[14px] text-[#1f2937]">{item.label}</span>
                    </button>
                  ))}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {VILLAGE_MARKETPLACE.map((item) => (
                    <button type="button" key={item.id} onClick={() => openItemPage('village', item.name)} className="flex items-center gap-2 rounded-xl border border-[#e5e7eb] p-2 text-left">
                      <SafeImage category="services" src={item.image} alt={item.name} className="h-10 w-10 rounded-lg object-cover" loading="lazy" onError={(e) => { (e.target as HTMLImageElement).style.opacity = '0'; }} />
                      <div className="min-w-0">
                        <p className="truncate text-[12px] font-semibold">{item.name}</p>
                        <p className="text-[11px] text-[#64748b]">{item.price}</p>
                      </div>
                    </button>
                  ))}
                </div>
                <div className="mt-3 space-y-2">
                  {VILLAGE_NEWS.map((n) => (
                    <div key={n.id} className="flex items-center gap-2 rounded-xl border border-[#e5e7eb] p-2.5">
                      <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">{n.tag}</span>
                      <p className="min-w-0 flex-1 truncate text-[12px] font-medium text-[#1f2937]">{n.headline}</p>
                      <span className="shrink-0 text-[10px] text-[#94a3b8]">{n.date}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Milk & Dairy (LocalMilk) */}
              <div className="mt-7">
                <div className="flex items-center justify-between">
                  <h2 className="text-[18px] font-bold text-[#111827]">Milk & Dairy Delivery</h2>
                  <button type="button" onClick={() => openCategoryPage('milk')} className="rounded-md border border-[#3b82f6] px-3 py-1.5 text-[13px] font-semibold text-[#3b82f6]">See All</button>
                </div>
                <div className="-mx-4 mt-3 flex gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {MILK_PRODUCTS.map((item) => (
                    <ServiceCard key={item.id} item={item} onOpen={() => openItemPage('milk', item.name)} />
                  ))}
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {MILK_PLANS.map((plan) => (
                    <div key={plan.id} className={`rounded-xl border p-2.5 ${plan.popular ? 'border-[#3b82f6] ring-1 ring-[#3b82f6]/30' : 'border-[#e5e7eb]'}`}>
                      <p className="text-[11.5px] font-bold leading-4">{plan.name}</p>
                      <p className="mt-0.5 text-[10px] leading-3.5 text-[#64748b]">{plan.detail}</p>
                      <p className="mt-1 text-[13px] font-extrabold text-[#3b82f6]">{plan.price}</p>
                      <p className="text-[9.5px] font-semibold text-emerald-600">{plan.save}</p>
                    </div>
                  ))}
                </div>
              </div>
              </>
              )}
            </div>
          )}

          {bottomTab === 'home' && view === 'categories' && (
            selectedProvider ? (
              <ProviderDetailView
                provider={selectedProvider}
                onBack={() => {
                  if (selectedSub && isServicesCategoryId(selectedSub.category)) {
                    goServicesPage({ page: 'item', category: selectedSub.category, itemSlug: selectedSub.item, providerId: null });
                  } else if (isServicesCategoryId(activeCategory)) {
                    openCategoryPage(activeCategory);
                  } else {
                    goServicesPage({ page: 'home', category: null, itemSlug: null, providerId: null });
                  }
                }}
              />
            ) : selectedSub ? (
              <ProviderListView
                category={selectedSub.category}
                item={selectedSub.item}
                onBack={() => {
                  if (isServicesCategoryId(selectedSub.category)) openCategoryPage(selectedSub.category);
                  else goServicesPage({ page: 'home', category: null, itemSlug: null, providerId: null });
                }}
                onSelectProvider={(p) => {
                  if (isServicesCategoryId(selectedSub.category)) {
                    goServicesPage({
                      page: 'provider',
                      category: selectedSub.category,
                      itemSlug: selectedSub.item,
                      providerId: p.id,
                    });
                  } else {
                    setSelectedProvider(p);
                  }
                }}
              />
            ) : (
              <CategoriesView
                activeId={activeCategory}
                onActiveId={(id) => {
                  if (isServicesCategoryId(id)) {
                    goServicesPage({ page: 'categories', category: id, itemSlug: null, providerId: null }, 'replace');
                  }
                }}
                onBack={() => goServicesPage({ page: 'home', category: null, itemSlug: null, providerId: null })}
                onSelectItem={(item) => {
                  if (isServicesCategoryId(activeCategory)) openItemPage(activeCategory, item);
                }}
                query={query}
                onQueryChange={setQuery}
                searchOpen={searchOpen}
                onOpenSearch={() => setSearchOpen(true)}
                onCloseSearch={closeSearch}
                searching={searching}
                selectedItem={highlightItem}
                onOpenBookings={() => {
                  refreshHumanHelpBookings();
                  goServicesPage({ page: 'orders', category: null, itemSlug: null, providerId: null });
                }}
              />
            )
          )}

          {bottomTab === 'orders' && (
            <div className="px-4 py-4" data-testid="human-help-orders">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => goServicesPage({ page: 'home', category: null, itemSlug: null, providerId: null })}
                  aria-label="Back to services"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#f3f4f6]"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <h2 className="text-lg font-bold">My Orders</h2>
              </div>
              {humanHelpBookings.length === 0 ? (
                <div className="mt-10 flex flex-col items-center justify-center gap-3 px-2 py-8 text-center">
                  <ClipboardList className="h-12 w-12 text-[#94a3b8]" aria-hidden="true" />
                  <p className="max-w-xs text-sm text-[#64748b]">You have no Human Help bookings yet. Confirm a booking to see the details here.</p>
                  <button
                    type="button"
                    onClick={() => goServicesPage({ page: 'helper', category: null, itemSlug: null, providerId: null })}
                    className="mt-1 inline-flex h-10 items-center rounded-full bg-[#5b21b6] px-4 text-[13px] font-bold text-white"
                  >
                    Book Human Help
                  </button>
                </div>
              ) : (
                <div className="mt-3 space-y-3">
                  {humanHelpBookings.map((booking) => (
                    <article
                      key={booking.id}
                      data-testid="human-help-order-card"
                      className="rounded-2xl border border-[#e5e7eb] bg-white p-4 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[10px] font-black uppercase tracking-wide text-[#7c3aed]">{booking.bookingRef}</p>
                          <h3 className="mt-0.5 text-[15px] font-black text-[#1f1650]">{booking.taskLabel}</h3>
                        </div>
                        <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-emerald-700">
                          {booking.status.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="mt-3 space-y-1.5 text-[12px] font-semibold text-slate-600">
                        <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7c3aed]" /> {booking.address || 'Address saved with this booking'}</p>
                        {booking.extraAddress ? <p className="pl-5 text-[11px] text-slate-500">{booking.extraAddress}</p> : null}
                        <p>{booking.durationLabel} · {booking.helpers} helper{booking.helpers === 1 ? '' : 's'} · ₹{booking.amount.toFixed(2)}</p>
                        <p>{booking.scheduledDate} · {booking.timeSlot}</p>
                        {booking.description ? <p className="text-[11px] font-medium text-slate-500">{booking.description}</p> : null}
                      </div>
                      {booking.trackingEnabled ? (
                        <button
                          type="button"
                          onClick={() => setTrackingBooking(booking)}
                          data-testid="human-help-order-track"
                          className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#5b21b6] text-[13px] font-bold text-white"
                        >
                          <Navigation className="h-4 w-4" /> Track live GPS
                        </button>
                      ) : null}
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
