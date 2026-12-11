import { useEffect, useMemo, useRef, useState } from 'react';
import SafeImage from './SafeImage';
import { ArrowRight, ChevronLeft, ChevronRight, Heart, MapPin, Phone, Search, SlidersHorizontal, ShieldCheck, Star, Users, X } from 'lucide-react';
import type { MarketplaceListing } from '../types/marketplace';
import type { VenuesStyle } from '../lib/sectionStyleSettings';
import { VenueAgendaView } from './VenueAgendaView';
import { HALL_VENUE_TYPES } from '../data/hallsVenueTypes';
import { areasForCity, popularAreasList } from '../data/filterOptions';
import { BOS_CALL_HREF } from '../lib/contactNumbers';
import { listingImageSources } from '../lib/media/signedStorageUrl';
import { initialVenueListings } from '../data/venueData';
import { DEMO_DATA_ENABLED } from '../lib/demoDataPolicy';

interface HallsMandapExperienceProps {
  listings: MarketplaceListing[];
  activeType: string;
  onSelectType: (id: string) => void;
  onOpenListing: (listing: MarketplaceListing) => void;
  selectedCategory?: string;
  selectedCity?: string;
  selectedArea?: string;
  onSelectArea?: (area: string) => void;
  /**
   * The venues section is locked to the agenda rows; the card grid remains the
   * showcase presentation for when that decision changes. The prop is required
   * so a caller cannot silently fall back to the grid.
   */
  style: Extract<VenuesStyle, 'showcase' | 'agenda'>;
  /** Style 3 uses the compact popular-categories layout. */
  variant?: 'default' | 'style3';
}
type VenueCategory={id:string;label:string;emoji:string;subcategories:string[];active:boolean};

const FUNCTION_CATEGORIES = [
  { label: 'Venues', sub: 'Banquet Halls · Marriage Gardens · Lawns', image: 'photo-1519167758481-83f550bb49b3', type: 'banquet' },
  { label: 'Makeup', sub: 'Bridal Makeup Artists · Family Makeup', image: 'photo-1487412947147-5cebf100ffc2', type: 'makeup' },
  { label: 'Photographers', sub: 'Wedding Photography · Videography', image: 'photo-1516035069371-29a1b244cc32', type: 'photographers' },
  { label: 'Planning & Decor', sub: 'Wedding Planners · Decorators', image: 'photo-1478146896981-b80fe463b330', type: 'decor' },
  { label: 'Caterers', sub: 'In-house · External Food Counters', image: 'photo-1555244162-803834f70033', type: 'catering' },
  { label: 'Mehendi', sub: 'Mehendi Artists · Traditional Art', image: 'photo-1596484552834-6a58f850e0a1', type: 'mehendi' },
];

const functionCategoryImage = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=500&q=80`;

// Airbnb-style curated venue photography used when a demo listing has no
// attractive owner photo. Real owner photos are always preferred.
const HALL_SHOWCASE_PHOTOS: Record<string, string[]> = {
  marriage: ['photo-1519167758481-83f550bb49b3', 'photo-1519225421980-715cb0215aed', 'photo-1464366400600-7168b8af9bc3'],
  banquet: ['photo-1519167758481-83f550bb49b3', 'photo-1478146896981-b80fe463b330', 'photo-1464366400600-7168b8af9bc3'],
  government: ['photo-1529107386315-e1a2ed48a620', 'photo-1497366754035-f200968a6e72', 'photo-1517048676732-d65bc937f952'],
  political: ['photo-1529107386315-e1a2ed48a620', 'photo-1475721027785-f74eccf877e2', 'photo-1511578314322-379afb476865'],
  corporate: ['photo-1497366754035-f200968a6e72', 'photo-1497366811353-6870744d04b2', 'photo-1431540015161-0bf868a2d407'],
  education: ['photo-1523050854058-8df90110c9f1', 'photo-1562774053-701939374585', 'photo-1517245386807-bb43f82c33c4'],
  religious: ['photo-1548013146-72479768bada', 'photo-1604608672516-f1b9b3d6b6a3', 'photo-1582510003544-4d00b7f74220'],
  party: ['photo-1505236858219-8359eb29e329', 'photo-1470229722913-7c0e2dbbafd3', 'photo-1511795409834-ef04bbd61622'],
  convention: ['photo-1511578314322-379afb476865', 'photo-1505373877841-8d25f7d46678', 'photo-1540575467063-178a50c2df87'],
  default: ['photo-1519167758481-83f550bb49b3', 'photo-1519225421980-715cb0215aed', 'photo-1464366400600-7168b8af9bc3'],
};

const hallShowcaseImage = (listing: MarketplaceListing, index = 0): string | null => {
  const photos = listingImageSources(listing);
  const isMock = /mock|demo/i.test(`${listing.id} ${listing.title} ${listing.providerName || ''}`);
  if (photos[0] && !isMock && !DEMO_DATA_ENABLED) return photos[0];
  const haystack = `${listing.title} ${listing.subcategory} ${listing.categoryId}`.toLowerCase();
  const key = /marriage|mandap|kalyana|wedding/.test(haystack) ? 'marriage'
    : /government|municipal|town hall/.test(haystack) ? 'government'
      : /political|public gathering|community/.test(haystack) ? 'political'
        : /corporate|business|boardroom|office/.test(haystack) ? 'corporate'
          : /education|school|college|auditorium|exam/.test(haystack) ? 'education'
            : /religious|temple|church|mosque/.test(haystack) ? 'religious'
              : /party|lawn|garden|farm/.test(haystack) ? 'party'
                : /convention|conference|expo/.test(haystack) ? 'convention'
                  : /banquet|reception/.test(haystack) ? 'banquet' : 'default';
  const gallery = HALL_SHOWCASE_PHOTOS[key] || HALL_SHOWCASE_PHOTOS.default;
  const seed = Array.from(`${listing.id}-${index}`).reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return `https://images.unsplash.com/${gallery[seed % gallery.length]}?auto=format&fit=crop&w=1000&q=80`;
};

const formatPrice = (listing: MarketplaceListing) =>
  `₹${listing.price.toLocaleString('en-IN')} ${listing.priceUnit || ''}`.trim();

export function HallsMandapExperience({ listings, activeType, onSelectType, onOpenListing, selectedCategory = 'all', selectedCity = 'All Cities', selectedArea = 'all', onSelectArea, style, variant = 'default' }: HallsMandapExperienceProps) {
  const [categories,setCategories]=useState<VenueCategory[]>([]);
  const [sortBy, setSortBy] = useState('Recommended');
  const [priceMax, setPriceMax] = useState<'all' | 50000 | 100000 | 200000>('all');
  const [minimumCapacity, setMinimumCapacity] = useState('all');
  const [foodFilter, setFoodFilter] = useState('all');
  const [amenityFilter, setAmenityFilter] = useState('all');
  const [cateringFilter, setCateringFilter] = useState('all');
  const [saved, setSaved] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem('bos_saved_halls_v1') || '{}'); } catch { return {}; }
  });
  const [savedOnly, setSavedOnly] = useState(false);
  const [heroOccasion, setHeroOccasion] = useState('All');
  const [hallSection, setHallSection] = useState('all');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [instantOnly, setInstantOnly] = useState(false);
  const [budgetOnly, setBudgetOnly] = useState(false);
  const [topRatedOnly, setTopRatedOnly] = useState(false);
  const [statusDismissed, setStatusDismissed] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [recentIds, setRecentIds] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('crafto_recently_viewed_ids') || '[]'); } catch { return []; } });
  const [filterOpen, setFilterOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [heroQuery, setHeroQuery] = useState('');
  const [heroCity, setHeroCity] = useState('All cities');
  const [heroCapacity, setHeroCapacity] = useState('all');
  const [heroType, setHeroType] = useState('all');
  const [venueTypeFilters, setVenueTypeFilters] = useState<string[]>([]);
  const typeRailRef = useRef<HTMLDivElement>(null);

  useEffect(()=>{let live=true;fetch('/api/venues/categories').then(r=>r.ok?r.json():Promise.reject()).then(d=>{if(live)setCategories(Array.isArray(d.categories)?d.categories.filter((c:VenueCategory)=>c.active):[]);}).catch(()=>{if(live)setCategories([]);});return()=>{live=false;};},[]);
  const activeTile = HALL_VENUE_TYPES.find((t) => t.id === activeType) ?? null;
  const activeCategory=categories.find(category=>category.id===activeType)||null;

  const allListings = useMemo(() => {
    if (!DEMO_DATA_ENABLED) return listings;
    const ids = new Set(listings.map((listing) => listing.id));
    const extras = initialVenueListings.filter((listing) => !ids.has(listing.id));
    return extras.length ? [...listings, ...extras] : listings;
  }, [listings]);

  const filtered = useMemo(() => {
    let list = [...allListings];
    const search = searchTerm.trim().toLowerCase();
    if (search) {
      list = list.filter((listing) => `${listing.title} ${listing.location.area} ${listing.location.city} ${listing.subcategory}`.toLowerCase().includes(search));
    }
    if (heroCity !== 'All cities') {
      list = list.filter((listing) => listing.location.city.toLowerCase() === heroCity.toLowerCase());
    }
    if (savedOnly) {
      list = list.filter((listing) => Boolean(saved[listing.id]));
    }
    if (hallSection !== 'all') {
      list = list.filter((listing) => {
        const haystack = `${listing.title} ${listing.subcategory} ${listing.categoryId}`.toLowerCase();
        if (hallSection === 'marriage') return /marriage|mandap|kalyana/.test(haystack);
        if (hallSection === 'banquet') return /banquet|reception|marriage|mandap|kalyana/.test(haystack);
        if (hallSection === 'government') return /government|municipal|town hall|public/.test(haystack);
        if (hallSection === 'political') return /political|meeting|community|party office/.test(haystack);
        if (hallSection === 'corporate') return /corporate|business|boardroom|conference|seminar/.test(haystack);
        if (hallSection === 'education') return /education|training|auditorium|exam|school|college/.test(haystack);
        if (hallSection === 'religious') return /religious|temple|church|mosque|spiritual|mandir/.test(haystack);
        if (hallSection === 'convention') return /convention|plaza|expo|conference/.test(haystack);
        if (hallSection === 'party') return /party|lawn|garden|air function/.test(haystack);
        if (hallSection === 'events') return /event|expo|arena/.test(haystack);
        if (hallSection === 'mini') return /mini/.test(haystack);
        return true;
      });
    }
    if (verifiedOnly) list = list.filter((listing) => listing.isVerified);
    if (instantOnly) list = list.filter((listing) => Boolean(listing.customFieldValues?.instantHold));
    if (budgetOnly) list = list.filter((listing) => listing.price < 5000);
    if (topRatedOnly) list = list.filter((listing) => (listing.providerRating || 0) >= 4.5);
    if (heroOccasion !== 'All') {
      const occasionPattern = heroOccasion === 'Wedding' ? /wedding|marriage|shaadi|kalyan/i
        : heroOccasion === 'Engagement' ? /engagement|ring ceremony|sagai/i
          : heroOccasion === 'Reception' ? /reception/i
            : heroOccasion === 'Anniversary' ? /anniversary/i
              : heroOccasion === 'Birthday' ? /birthday|kids/i
                : heroOccasion === 'Corporate' ? /corporate|conference|meeting|business/i
                  : /kids|birthday/i;
      list = list.filter((listing) => {
        const fields = listing.customFieldValues || {};
        const haystack = `${listing.title} ${listing.subcategory} ${listing.categoryId} ${listing.location.area} ${fields.occasion || ''} ${fields.occasions || ''} ${fields.eventTypes || ''}`;
        return occasionPattern.test(haystack);
      });
    }
    if (venueTypeFilters.length > 0) {
      list = list.filter((listing) => {
        const haystack = `${listing.title} ${listing.subcategory} ${listing.categoryId}`.toLowerCase();
        return venueTypeFilters.some((type) => {
          if (type === 'banquet') return /banquet|kalyana|mandapam|venue-marriage/.test(haystack);
          if (type === 'lawn') return /lawn|garden|mandap/.test(haystack);
          if (type === 'convention') return /convention|conference|expo/.test(haystack);
          return /meeting|board.?room/.test(haystack);
        });
      });
    }
    if (selectedCategory !== 'all') {
      list = list.filter((listing) => listing.categoryId === selectedCategory);
    }
    if (activeTile) {
      list = list.filter((l) => activeTile.categoryIds.includes(l.categoryId));
    } else if(activeCategory) {
      list=list.filter(listing=>listing.categoryId===activeCategory.id);
    }
    if (priceMax !== 'all') {
      list = list.filter((l) => l.price <= priceMax);
    }
    if (minimumCapacity !== 'all') {
      const minimum = Number(minimumCapacity);
      list = list.filter((listing) => {
        const raw = String(listing.customFieldValues?.capacity ?? listing.customFieldValues?.seatingCapacity ?? '');
        const capacity = Number(raw.match(/\d[\d,]*/)?.[0]?.replaceAll(',', '') || 0);
        return capacity >= minimum;
      });
    }
    if (foodFilter !== 'all') {
      list = list.filter((listing) => {
        const policy = String(listing.customFieldValues?.cateringPolicy ?? '').toLowerCase();
        return foodFilter === 'vegetarian'
          ? /vegetarian|veg only/.test(policy)
          : foodFilter === 'outside'
            ? /outside catering/.test(policy)
            : /in.house/.test(policy);
      });
    }
    if (amenityFilter !== 'all') {
      list = list.filter((listing) => {
        const fields = listing.customFieldValues || {};
        const ac = String(fields.acType ?? fields.acHallType ?? '').toLowerCase();
        const parking = String(fields.parkingCapacity ?? '').trim();
        const power = String(fields.powerBackup ?? fields.guestRooms ?? '').trim();
        return amenityFilter === 'ac' ? /air.?condition|\bac\b/.test(ac) && !/non.?ac/.test(ac)
          : amenityFilter === 'parking' ? Boolean(parking)
            : Boolean(power);
      });
    }
    if (cateringFilter !== 'all') {
      list = list.filter((listing) => {
        const policy = String(listing.customFieldValues?.cateringPolicy ?? '').toLowerCase();
        return cateringFilter === 'outside' ? /outside catering/.test(policy)
          : cateringFilter === 'in_house' ? /in.house/.test(policy)
            : /included/.test(policy);
      });
    }
    if (sortBy === 'Price: Low to High') list.sort((a, b) => a.price - b.price);
    if (sortBy === 'Price: High to Low') list.sort((a, b) => b.price - a.price);
    return list;
  }, [allListings, selectedCategory, activeTile, activeCategory, priceMax, minimumCapacity, foodFilter, amenityFilter, cateringFilter, sortBy, searchTerm, venueTypeFilters, heroCity, savedOnly, saved, heroOccasion, hallSection, verifiedOnly, instantOnly, budgetOnly, topRatedOnly]);

  const heading = activeTile ? activeTile.label : activeCategory?.label || 'Function Halls';
  const cityForAreas = /all cities|all locations|all india/i.test(selectedCity) ? 'Hyderabad' : selectedCity;
  const areaOptions = areasForCity(cityForAreas).length > 0
    ? areasForCity(cityForAreas)
    : popularAreasList.filter((area) => area !== 'All Areas in City');
  const visibleAreas = searchTerm.trim()
    ? areaOptions.filter((area) => area.toLowerCase().includes(searchTerm.trim().toLowerCase()))
    : areaOptions;
  const activeFilterCount = [
    sortBy !== 'Recommended',
    priceMax !== 'all',
    minimumCapacity !== 'all',
    foodFilter !== 'all',
    amenityFilter !== 'all',
    cateringFilter !== 'all',
    venueTypeFilters.length > 0,
    Boolean(activeTile),
  ].filter(Boolean).length;

  const toggleSavedHall = (id: string) => {
    setSaved((current) => {
      const next = { ...current, [id]: !current[id] };
      try { localStorage.setItem('bos_saved_halls_v1', JSON.stringify(next)); } catch { /* best effort */ }
      return next;
    });
  };
  const savedCount = Object.values(saved).filter(Boolean).length;

  const hallSectionCounts = {
    all: allListings.length,
    marriage: allListings.filter((l) => /marriage|mandap|kalyana/i.test(`${l.title} ${l.subcategory} ${l.categoryId}`)).length,
    banquet: allListings.filter((l) => /banquet|reception|marriage|mandap|kalyana/i.test(`${l.title} ${l.subcategory} ${l.categoryId}`)).length,
    convention: allListings.filter((l) => /convention|plaza|expo|conference/i.test(`${l.title} ${l.subcategory} ${l.categoryId}`)).length,
    party: allListings.filter((l) => /party|lawn|garden|air function/i.test(`${l.title} ${l.subcategory} ${l.categoryId}`)).length,
    events: allListings.filter((l) => /event|expo|arena/i.test(`${l.title} ${l.subcategory} ${l.categoryId}`)).length,
    mini: allListings.filter((l) => /mini/i.test(`${l.title} ${l.subcategory} ${l.categoryId}`)).length,
    government: allListings.filter((l) => /government|municipal|town hall|public/i.test(`${l.title} ${l.subcategory} ${l.categoryId}`)).length,
    political: allListings.filter((l) => /political|meeting|community|party office/i.test(`${l.title} ${l.subcategory} ${l.categoryId}`)).length,
    corporate: allListings.filter((l) => /corporate|business|boardroom|conference|seminar/i.test(`${l.title} ${l.subcategory} ${l.categoryId}`)).length,
    education: allListings.filter((l) => /education|training|auditorium|exam|school|college/i.test(`${l.title} ${l.subcategory} ${l.categoryId}`)).length,
    religious: allListings.filter((l) => /religious|temple|church|mosque|spiritual|mandir/i.test(`${l.title} ${l.subcategory} ${l.categoryId}`)).length,
  };
  const matchesHallSection = (listing: MarketplaceListing, section: string): boolean => {
    const haystack = `${listing.title} ${listing.subcategory} ${listing.categoryId}`.toLowerCase();
    if (section === 'marriage') return /marriage|mandap|kalyana/.test(haystack);
    if (section === 'government') return /government|municipal|town hall|public/.test(haystack);
    if (section === 'political') return /political|meeting|community|party office/.test(haystack);
    if (section === 'corporate') return /corporate|business|boardroom|conference|seminar/.test(haystack);
    if (section === 'education') return /education|training|auditorium|exam|school|college/.test(haystack);
    if (section === 'religious') return /religious|temple|church|mosque|spiritual|mandir/.test(haystack);
    if (section === 'banquet') return /banquet|reception|marriage|mandap|kalyana/.test(haystack);
    if (section === 'convention') return /convention|plaza|expo|conference/.test(haystack);
    if (section === 'party') return /party|lawn|garden|air function/.test(haystack);
    if (section === 'events') return /event|expo|arena/.test(haystack);
    if (section === 'mini') return /mini/.test(haystack);
    return true;
  };

  const HALL_SECTIONS = [
    { id: 'all', label: 'All Venues' },
    { id: 'marriage', label: 'Marriage & Functions' },
    { id: 'government', label: 'Government Halls' },
    { id: 'political', label: 'Political Meetings' },
    { id: 'corporate', label: 'Corporate & Business' },
    { id: 'education', label: 'Education & Training' },
    { id: 'religious', label: 'Religious & Cultural' },
    { id: 'banquet', label: 'Banquet & Reception Halls' },
    { id: 'convention', label: 'Convention Centers & Plazas' },
    { id: 'party', label: 'Party Halls & Lawns' },
    { id: 'events', label: 'Events & Expos' },
    { id: 'mini', label: 'Mini Function Halls' },
  ].filter((section) => section.id === 'all' || hallSectionCounts[section.id as keyof typeof hallSectionCounts] > 0);

  const spotlightSections = HALL_SECTIONS.filter((section) => section.id !== 'all')
    .map((section) => ({ ...section, items: allListings.filter((listing) => matchesHallSection(listing, section.id)) }))
    .filter((section) => section.items.length > 0);

  const recentHalls = allListings.filter((listing) => recentIds.includes(listing.id)).slice(0, 6);

  const hallCities = ['All cities', ...Array.from(new Set(allListings.map((listing) => listing.location.city).filter(Boolean)))].sort((a, b) => a === 'All cities' ? -1 : b === 'All cities' ? 1 : a.localeCompare(b));
  const applyHeroSearch = () => {
    setSearchTerm(heroQuery);
    setMinimumCapacity(heroCapacity);
    setVenueTypeFilters(heroType === 'all' ? [] : [heroType]);
    document.getElementById('hall-filters')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const renderHallSectionChips = () => (
    <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
      {HALL_SECTIONS.map((section) => {
        const count = hallSectionCounts[section.id as keyof typeof hallSectionCounts] || 0;
        const active = hallSection === section.id;
        return (
          <button
            key={section.id}
            type="button"
            onClick={() => setHallSection(section.id)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-2 text-[11px] font-black transition ${active ? 'border-violet-700 bg-violet-700 text-white shadow-sm' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'}`}
          >
            {section.id === 'all' ? '🏛️' : section.id === 'marriage' ? '💍' : section.id === 'government' ? '🏛️' : section.id === 'political' ? '🎤' : section.id === 'corporate' ? '💼' : section.id === 'education' ? '🎓' : section.id === 'religious' ? '🛕' : section.id === 'banquet' ? '🎉' : section.id === 'convention' ? '🏢' : section.id === 'party' ? '🌿' : section.id === 'events' ? '🎤' : '🏠'} {section.label}
            <span className={`rounded-full px-1.5 py-0.5 text-[9px] ${active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'}`}>{count}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <section className="bos-marketplace-module w-full">

      {/* Heading */}
      {/* The app shell owns the document h1; module and section titles are h2. */}
      <h2 className="mt-3 text-[22px] font-black tracking-tight text-slate-900 sm:text-[26px]">
        {heading}
      </h2>
      <p className="mt-1 max-w-3xl text-[12px] leading-5 text-slate-600">
        Find the right function hall for weddings, receptions and celebrations — venue capacity, pricing and availability in one place.
        Every card shows only what the venue listed — sample listings are marked demo.
      </p>

      {variant !== 'style3' && (<>
          <section className="mt-4" aria-label="Wedding categories">
            <div className="mb-2 flex items-end justify-between gap-2">
              <h3 className="text-[15px] font-black text-slate-900 dark:text-white">Wedding Categories</h3>
              <span className="text-[10.5px] font-semibold text-slate-500">Everything for the big day</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {FUNCTION_CATEGORIES.map((category, index) => (
                <button
                  key={category.label}
                  type="button"
                  onClick={() => {
                    if (['banquet', 'lawn', 'convention'].includes(category.type)) setVenueTypeFilters([category.type]);
                    else window.location.hash = '#services';
                    document.getElementById('hall-filters')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className={`group flex items-center justify-between gap-3 overflow-hidden rounded-xl px-3 py-2 text-left ${index % 2 === 0 ? 'bg-[#eef2ff] dark:bg-indigo-950/40' : 'bg-[#fff1e8] dark:bg-amber-950/30'}`}
                >
                  <span className="min-w-0">
                    <span className="block text-[13px] font-black text-slate-900 dark:text-white">{category.label}</span>
                    <span className="block truncate text-[9.5px] font-semibold text-slate-500 dark:text-slate-400">{category.sub}</span>
                  </span>
                  <span className="h-14 w-28 shrink-0 overflow-hidden rounded-lg">
                    <SafeImage category="venues" src={functionCategoryImage(category.image)} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" sizes="112px" />
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className="mt-5" aria-label="Recommended function halls">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-black text-slate-900 dark:text-white">Recommended Function Halls</h3>
              <button type="button" onClick={() => document.getElementById('hall-filters')?.scrollIntoView({ behavior: 'smooth' })} className="text-[11px] font-bold text-violet-700">View All →</button>
            </div>
            <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1">
              {filtered.slice(0, 10).map((listing) => {
                const fields = listing.customFieldValues || {};
                const capacity = String(fields.capacity ?? fields.seatingCapacity ?? '').match(/\d[\d,]*/)?.[0];
                const photo = hallShowcaseImage(listing);
                return (
                  <article key={`rec-${listing.id}`} className="w-[230px] shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
                    <button type="button" onClick={() => onOpenListing(listing)} className="relative block h-28 w-full overflow-hidden">
                      {photo ? <SafeImage category="venues" src={photo} alt={listing.title} className="h-full w-full object-cover" sizes="230px" /> : <span className="flex h-full items-center justify-center bg-violet-50 text-[10px] font-semibold text-violet-700">No photo</span>}
                      {listing.isVerified ? <span className="absolute left-2 top-2 rounded bg-emerald-600 px-1.5 py-0.5 text-[8px] font-black uppercase text-white">Verified</span> : null}
                      {capacity ? <span className="absolute bottom-2 left-2 rounded-full bg-black/70 px-2 py-0.5 text-[8.5px] font-bold text-white">{capacity} guests</span> : null}
                    </button>
                    <div className="p-2.5">
                      <h4 className="truncate text-[12px] font-black text-slate-900 dark:text-white">{listing.title}</h4>
                      <p className="truncate text-[9.5px] font-semibold text-slate-500">{listing.location.area} · {listing.location.city}</p>
                      <p className="mt-1 text-[12px] font-black text-slate-900 dark:text-white">{formatPrice(listing)}</p>
                      <button type="button" onClick={() => onOpenListing(listing)} className="mt-2 h-8 w-full rounded-lg bg-[#dc2626] text-[10.5px] font-black text-white">View Deal</button>
                    </div>
                  </article>
                );
              })}
              {filtered.length === 0 ? <p className="rounded-xl border border-dashed border-slate-200 p-4 text-[11px] text-slate-500">No function halls match this filter yet.</p> : null}
            </div>
          </section>

          <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950" aria-label="How it works">
            <h3 className="text-[15px] font-black text-slate-900 dark:text-white">How It Works?</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {[
                { title: 'Discover', body: 'Explore verified banquet halls and wedding venues across the city.' },
                { title: 'Find your perfect match', body: 'Compare capacity, price, food and amenities in one place.' },
                { title: 'Secure your venue', body: 'Check availability and request a booking before dates fill up.' },
              ].map((step, index) => (
                <div key={step.title} className="flex gap-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#fef2f2] text-[11px] font-black text-[#dc2626]">{index + 1}</span>
                  <div>
                    <p className="text-[12px] font-black text-slate-900 dark:text-white">{step.title}</p>
                    <p className="mt-0.5 text-[10px] leading-4 text-slate-500">{step.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
      </>)}

      {variant !== 'style3' && (<section className="relative mt-3 overflow-hidden rounded-2xl bg-gradient-to-br from-[#a1004b] via-[#cf0a5b] to-[#e91e63] text-white">
        <span className="pointer-events-none absolute inset-0 opacity-20 [background-image:radial-gradient(circle_at_1px_1px,#fff_1px,transparent_0)] [background-size:18px_18px]" aria-hidden="true" />
        <div className="relative grid gap-4 p-5 sm:p-6 md:grid-cols-[1.05fr_0.95fr]">
          <div>
            <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-amber-300">Find a venue, city by city</p>
            <h3 className="mt-1.5 max-w-lg text-[26px] font-black leading-[1.05] tracking-tight sm:text-[32px]">
              Every convention hall, <span className="text-amber-300">under one pandal.</span>
            </h3>
            <p className="mt-2 max-w-lg text-[11.5px] leading-5 text-white/85">
              Weddings, receptions, engagements, birthdays and corporate events — compare capacity, amenities and contacts before you book.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {['All', 'Wedding', 'Engagement', 'Reception', 'Anniversary', 'Birthday', 'Corporate', 'Kids'].map((occasion) => (
                <button
                  key={occasion}
                  type="button"
                  onClick={() => setHeroOccasion(occasion)}
                  className={`rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${heroOccasion === occasion ? 'border-amber-300 bg-amber-300 text-[#4c0519]' : 'border-white/40 bg-white/5 text-white hover:bg-white/15'}`}
                >
                  {occasion === 'All' ? 'All occasions' : occasion}
                </button>
              ))}
              <button type="button" onClick={() => setSavedOnly((value) => !value)} className={`rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${savedOnly ? 'border-amber-300 bg-amber-300 text-[#4c0519]' : 'border-white/40 bg-white/5 text-white hover:bg-white/15'}`}>
                ♥ Shortlist{savedCount ? ` (${savedCount})` : ''}
              </button>
            </div>

            <div className="mt-4 rounded-2xl bg-white p-3 text-slate-800 shadow-xl">
              <div className="grid grid-cols-2 gap-2">
                <label className="block text-[9px] font-black uppercase tracking-wide text-slate-500">Search by name or area
                  <input value={heroQuery} onChange={(event) => setHeroQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') applyHeroSearch(); }} placeholder="Search by hall name, area" className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-2.5 text-[11px] font-semibold outline-none focus:border-[#cf0a5b]" />
                </label>
                <label className="block text-[9px] font-black uppercase tracking-wide text-slate-500">City
                  <select value={heroCity} onChange={(event) => setHeroCity(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-2 text-[11px] font-semibold outline-none">
                    {hallCities.map((cityName) => <option key={cityName} value={cityName}>{cityName}</option>)}
                  </select>
                </label>
                <label className="block text-[9px] font-black uppercase tracking-wide text-slate-500">Guest capacity
                  <select value={heroCapacity} onChange={(event) => setHeroCapacity(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-2 text-[11px] font-semibold outline-none">
                    <option value="all">Any capacity</option>
                    <option value="100">100+ guests</option>
                    <option value="250">250+ guests</option>
                    <option value="500">500+ guests</option>
                    <option value="1000">1000+ guests</option>
                  </select>
                </label>
                <label className="block text-[9px] font-black uppercase tracking-wide text-slate-500">Venue type
                  <select value={heroType} onChange={(event) => setHeroType(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-2 text-[11px] font-semibold outline-none">
                    <option value="all">All types</option>
                    <option value="banquet">Indoor AC Hall</option>
                    <option value="lawn">Open Garden / Lawn</option>
                    <option value="convention">Convention Centre</option>
                    <option value="meeting">Meeting / Board room</option>
                  </select>
                </label>
              </div>
              <button type="button" onClick={applyHeroSearch} className="mt-2 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#a1004b] text-[12px] font-black text-white transition hover:bg-[#87003f]">
                <Search className="h-3.5 w-3.5" aria-hidden="true" /> Search
              </button>
            </div>
          </div>
          <div className="relative hidden min-h-[220px] overflow-hidden rounded-xl ring-1 ring-white/25 md:block">
            <SafeImage category="venues" src={functionCategoryImage('photo-1519167758481-83f550bb49b3')} alt="" className="h-full w-full object-cover" sizes="520px" />
            <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#a1004b]/40 via-transparent to-transparent" />
          </div>
        </div>
      </section>)}

      {variant === 'style3' && (
        <div className="-mx-1 mt-2 rounded-xl border border-slate-200 bg-[#faf9ff] px-1 py-2 dark:border-slate-800 dark:bg-slate-950" aria-label="Function hall subcategory filters">
          {renderHallSectionChips()}
        </div>
      )}

      {variant === 'style3' && !statusDismissed && (
        <aside className="mt-3 flex items-start gap-3 rounded-xl bg-gradient-to-r from-[#4c1d95] via-[#7c3aed] to-[#c2410c] px-4 py-3 text-white" aria-label="Module status notice">
          <span className="mt-0.5 rounded bg-amber-300 px-1.5 py-0.5 text-[8.5px] font-black uppercase tracking-wide text-slate-900">Module Status Notice</span>
          <p className="flex-1 text-[11px] font-semibold leading-4">Under development—we&apos;ll update you soon. New live seat availability &amp; instant virtual tour schedules are being rolled out across selected categories.</p>
          <button type="button" aria-label="Dismiss module status notice" onClick={() => setStatusDismissed(true)} className="rounded-full p-1 text-white/80 hover:bg-white/10 hover:text-white">✕</button>
        </aside>
      )}

      {variant === 'style3' && (
        <section className="mt-3 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950" aria-label="Popular categories">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-[14px] font-black text-slate-900 dark:text-white">⭐ Popular Categories <span className="ml-1 rounded-full bg-violet-100 px-1.5 py-0.5 text-[9px] font-bold text-violet-700">Function Halls · {hallSectionCounts.all}</span></h3>
            <button type="button" onClick={() => setHallSection('all')} className="text-[10.5px] font-bold text-violet-700">See All ({hallSectionCounts.all}) →</button>
          </div>
          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
            {[
              { id: 'marriage', label: 'Marriage & Functions', image: 'photo-1519741497674-611481863552', emoji: '💍' },
              { id: 'government', label: 'Government Halls', image: 'photo-1529107386315-e1a2ed48a620', emoji: '🏛️' },
              { id: 'political', label: 'Political Meetings', image: 'photo-1529107386315-e1a2ed48a620', emoji: '🎤' },
              { id: 'corporate', label: 'Corporate & Business', image: 'photo-1497366216548-37526070297c', emoji: '💼' },
              { id: 'education', label: 'Education & Training', image: 'photo-1523050854058-8df90110c9f1', emoji: '🎓' },
              { id: 'religious', label: 'Religious & Cultural', image: 'photo-1548013146-72479768bada', emoji: '🛕' },
            ].map((category) => {
              const count = hallSectionCounts[category.id as keyof typeof hallSectionCounts] || 0;
              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setHallSection(category.id)}
                  className="w-[180px] shrink-0 overflow-hidden rounded-xl border border-slate-200 text-left transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800"
                >
                  <span className="relative block h-20 overflow-hidden">
                    <SafeImage category="venues" src={functionCategoryImage(category.image)} alt="" className="h-full w-full object-cover" sizes="180px" />
                    <span className="absolute left-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-md bg-white/90 text-[12px]">{category.emoji}</span>
                    <span className="absolute bottom-1.5 right-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[8px] font-bold text-white">{count}+</span>
                  </span>
                  <span className="flex items-center gap-1 px-2 py-1.5">
                    <span className="text-[12px]">{category.emoji}</span>
                    <span className="truncate text-[10px] font-black text-slate-800 dark:text-white">{category.label}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section className="mt-4" aria-label="Function hall sections">
        {variant !== 'style3' && renderHallSectionChips()}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[10px] font-bold text-slate-500">Filter by:</span>
          {[
            { label: 'All Verified', active: verifiedOnly, toggle: () => setVerifiedOnly((v) => !v) },
            { label: 'Instant Hold Only', active: instantOnly, toggle: () => setInstantOnly((v) => !v) },
            { label: 'Budget Under ₹5,000', active: budgetOnly, toggle: () => setBudgetOnly((v) => !v) },
            { label: 'Top Rated 4.5+', active: topRatedOnly, toggle: () => setTopRatedOnly((v) => !v) },
          ].map((chip) => (
            <button
              key={chip.label}
              type="button"
              aria-pressed={chip.active}
              onClick={chip.toggle}
              className={`rounded-full border px-2.5 py-1.5 text-[10px] font-bold transition ${chip.active ? 'border-violet-600 bg-violet-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}
            >
              {chip.label}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="text-[17px] font-black tracking-tight text-slate-900 dark:text-white">Function Halls &amp; Celebrations in {selectedCity && !/all cities/i.test(selectedCity) ? selectedCity : 'India'}</h3>
            <p className="text-[10.5px] font-semibold text-slate-500">Showing verified spaces with capacity, amenities and direct host contact.</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5" role="group" aria-label="View mode">
              <button type="button" aria-pressed={viewMode === 'grid'} onClick={() => setViewMode('grid')} className={`rounded-md px-2 py-1 text-[10px] font-bold ${viewMode === 'grid' ? 'bg-violet-700 text-white' : 'text-slate-600'}`}>▦ Grid</button>
              <button type="button" aria-pressed={viewMode === 'list'} onClick={() => setViewMode('list')} className={`rounded-md px-2 py-1 text-[10px] font-bold ${viewMode === 'list' ? 'bg-violet-700 text-white' : 'text-slate-600'}`}>☰ List</button>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-600">{filtered.length} available</span>
          </div>
        </div>
      </section>

      {viewMode !== 'list' && spotlightSections.length > 0 && (
        <section className="mt-4 space-y-3" aria-label="Spotlight venues by section">
          {spotlightSections.map((section) => (
            <div key={`spotlight-${section.id}`}>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <h3 className="text-[13px] font-black text-slate-900 dark:text-white">Spotlight · {section.label}</h3>
                <span className="text-[9.5px] font-bold text-slate-500">{section.items.length} venues</span>
              </div>
              <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                {section.items.map((listing) => {
                  const fields = listing.customFieldValues || {};
                  const capacity = String(fields.capacity ?? fields.seatingCapacity ?? '').match(/\d[\d,]*/)?.[0];
                  const photo = hallShowcaseImage(listing);
                  return (
                    <article key={`spot-${section.id}-${listing.id}`} className="w-[190px] shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
                      <button type="button" onClick={() => onOpenListing(listing)} className="relative block h-24 w-full overflow-hidden">
                        {photo ? <SafeImage category="venues" src={photo} alt={listing.title} className="h-full w-full object-cover" sizes="190px" /> : <span className="flex h-full items-center justify-center bg-violet-50 text-[9px] font-semibold text-violet-700">No photo</span>}
                        <span className="absolute left-1.5 top-1.5 rounded bg-amber-300 px-1.5 py-0.5 text-[7.5px] font-black uppercase text-slate-900">Spotlight</span>
                        {listing.location.distanceKm !== undefined && <span className="absolute bottom-1.5 left-1.5 rounded bg-black/70 px-1 py-0.5 text-[7.5px] font-bold text-white">{listing.location.distanceKm} km</span>}
                      </button>
                      <div className="p-2">
                        <p className="truncate text-[8px] font-black uppercase tracking-wide text-violet-700">{listing.subcategory || 'Function Hall'}</p>
                        <p className="line-clamp-2 text-[10.5px] font-black leading-3.5 text-slate-900 dark:text-white">{listing.title}</p>
                        <p className="mt-0.5 text-[8.5px] font-bold text-amber-500">★ {listing.providerRating ? listing.providerRating.toFixed(1) : 'New'} <span className="font-semibold text-slate-400">{capacity ? `· ${capacity} guests` : ''}</span></p>
                        <div className="mt-1 flex items-center justify-between gap-1">
                          <span className="text-[10px] font-black text-slate-900 dark:text-white">{formatPrice(listing)}</span>
                          <button type="button" onClick={() => onOpenListing(listing)} className="rounded bg-[#0f766e] px-1.5 py-0.5 text-[8px] font-black text-white">Book</button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      )}

      <div id="hall-filters" className="mt-3 flex items-center gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-900">
          <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          <input value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Search Hyderabad, Kukatpally or venue" className="min-w-0 flex-1 bg-transparent text-[11px] font-semibold text-slate-800 outline-none placeholder:text-slate-400 dark:text-white" />
        </label>
        <button type="button" onClick={() => setSavedOnly((value) => !value)} aria-pressed={savedOnly} className={`inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-black ${savedOnly ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-violet-200 bg-white text-violet-800'}`}>
          ♥ {savedCount || ''}
        </button>
        <button type="button" onClick={() => setFilterOpen(true)} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border border-violet-200 bg-white px-2.5 text-[11px] font-black text-violet-800 dark:border-violet-800 dark:bg-slate-900 dark:text-violet-200">
          <SlidersHorizontal className="h-3.5 w-3.5" /> Filters
          {activeFilterCount > 0 && (
            <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-violet-700 px-1 text-[9px] text-white">{activeFilterCount}</span>
          )}
        </button>
      </div>

      <div className="relative mt-3">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Venue types</p>
          <div className="flex gap-1">
            <button type="button" aria-label="Scroll venue types left" onClick={() => typeRailRef.current?.scrollBy({ left: -220, behavior: 'smooth' })} className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700"><ChevronLeft className="h-4 w-4" /></button>
            <button type="button" aria-label="Scroll venue types right" onClick={() => typeRailRef.current?.scrollBy({ left: 220, behavior: 'smooth' })} className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700"><ChevronRight className="h-4 w-4" /></button>
          </div>
        </div>
        <div ref={typeRailRef} className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {HALL_VENUE_TYPES.map((type) => {
            const selected = activeType === type.id;
            return (
              <button
                key={type.id}
                type="button"
                onClick={() => onSelectType(selected ? 'all' : type.id)}
                aria-pressed={selected}
                className={`w-[7.5rem] shrink-0 overflow-hidden rounded-2xl border text-left ${selected ? 'border-violet-700 ring-2 ring-violet-200' : 'border-slate-200'}`}
              >
                <span className="block h-16 w-full overflow-hidden bg-slate-100">
                  <SafeImage src={type.image} alt={type.label} category="venues" className="h-full w-full object-cover" sizes="120px" />
                </span>
                <span className="block truncate px-2 py-1.5 text-[10px] font-black text-slate-800">{type.emoji} {type.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950">
        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{cityForAreas} areas</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onSelectArea?.('all')}
            className={`rounded-full border px-2.5 py-1 text-[10.5px] font-bold ${selectedArea === 'all' ? 'border-violet-700 bg-violet-700 text-white' : 'border-slate-200 bg-white text-slate-700'}`}
          >
            All {cityForAreas}
          </button>
          {visibleAreas.map((area) => (
            <button
              key={area}
              type="button"
              onClick={() => onSelectArea?.(area)}
              className={`rounded-full border px-2.5 py-1 text-[10.5px] font-bold ${selectedArea === area ? 'border-violet-700 bg-violet-700 text-white' : 'border-slate-200 bg-white text-slate-700'}`}
            >
              {area.replace(' / ', ' · ')}
            </button>
          ))}
        </div>
      </div>

      {filterOpen && (
        <div className="fixed inset-0 z-[130] bg-slate-950/45" role="presentation" onClick={() => setFilterOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="Hall filters" onClick={(event) => event.stopPropagation()} className="absolute inset-y-0 right-0 flex w-full max-w-sm flex-col bg-white shadow-2xl dark:bg-slate-950">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
              <h2 className="text-lg font-black text-slate-900 dark:text-white">Filters</h2>
              <button type="button" onClick={() => setFilterOpen(false)} aria-label="Close filters" className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-5 w-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-4">
              <section>
                <h3 className="text-[13px] font-black text-slate-900 dark:text-white">Sort</h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {['Recommended', 'Price: Low to High', 'Price: High to Low'].map((value) => (
                    <button key={value} type="button" onClick={() => setSortBy(value)} className={`rounded-lg border px-2.5 py-1.5 text-[10px] font-bold ${sortBy === value ? 'border-violet-700 bg-violet-700 text-white' : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'}`}>{value}</button>
                  ))}
                </div>
              </section>

              <section className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                <h3 className="flex items-center gap-2 text-[13px] font-black text-slate-900 dark:text-white"><ShieldCheck className="h-4 w-4" /> Venue Type</h3>
                <div className="mt-2 space-y-2">
                  {[['banquet', 'Banquet Hall'], ['lawn', 'Marriage Garden / Lawn'], ['convention', 'Convention Hall'], ['meeting', 'Meeting Room']].map(([value, label]) => (
                    <label key={value} className="flex items-center gap-2 text-[12px] font-semibold text-slate-700 dark:text-slate-200">
                      <input type="checkbox" checked={venueTypeFilters.includes(value)} onChange={() => setVenueTypeFilters((prev) => prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value])} className="h-4 w-4 rounded border-slate-300 accent-violet-700" />
                      {label}
                    </label>
                  ))}
                </div>
              </section>

              <section className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                <h3 className="text-[13px] font-black text-slate-900 dark:text-white">Price range</h3>
                <select value={String(priceMax)} onChange={(e) => setPriceMax(e.target.value === 'all' ? 'all' : Number(e.target.value) as 50000 | 100000 | 200000)} className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[12px] font-bold text-slate-800">
                  <option value="all">Any</option>
                  <option value="50000">Up to ₹50k</option>
                  <option value="100000">Up to ₹1L</option>
                  <option value="200000">Up to ₹2L</option>
                </select>
              </section>

              <section className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                <h3 className="flex items-center gap-2 text-[13px] font-black text-slate-900 dark:text-white"><Users className="h-4 w-4" /> Capacity</h3>
                <select value={minimumCapacity} onChange={(event) => setMinimumCapacity(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[12px] font-bold text-slate-800">
                  <option value="all">Any</option>
                  <option value="100">100+ guests</option>
                  <option value="250">250+ guests</option>
                  <option value="500">500+ guests</option>
                  <option value="1000">1,000+ guests</option>
                </select>
              </section>

              <section className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                <h3 className="text-[13px] font-black text-slate-900 dark:text-white">Food</h3>
                <select value={foodFilter} onChange={(event) => setFoodFilter(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[12px] font-bold text-slate-800">
                  <option value="all">Any</option>
                  <option value="vegetarian">Vegetarian</option>
                  <option value="outside">Outside catering</option>
                  <option value="in_house">In-house</option>
                </select>
              </section>

              <section className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                <h3 className="text-[13px] font-black text-slate-900 dark:text-white">Amenities</h3>
                <select value={amenityFilter} onChange={(event) => setAmenityFilter(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[12px] font-bold text-slate-800">
                  <option value="all">Any</option>
                  <option value="ac">AC</option>
                  <option value="parking">Parking listed</option>
                  <option value="power">Power backup listed</option>
                </select>
              </section>

              <section className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                <h3 className="text-[13px] font-black text-slate-900 dark:text-white">Catering</h3>
                <select value={cateringFilter} onChange={(event) => setCateringFilter(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[12px] font-bold text-slate-800">
                  <option value="all">Any</option>
                  <option value="outside">Outside allowed</option>
                  <option value="in_house">In-house</option>
                  <option value="included">Included</option>
                </select>
              </section>
              <button type="button" onClick={() => { setVenueTypeFilters([]); setSortBy('Recommended'); setPriceMax('all'); setMinimumCapacity('all'); setFoodFilter('all'); setAmenityFilter('all'); setCateringFilter('all'); setSearchTerm(''); onSelectType('all'); }} className="mt-5 w-full rounded-lg border border-slate-200 py-2 text-[11px] font-black text-slate-600 dark:border-slate-700 dark:text-slate-300">Clear all</button>
            </div>
            <div className="border-t border-slate-200 p-3 dark:border-slate-800">
              <button type="button" onClick={() => setFilterOpen(false)} className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-violet-700 text-sm font-black text-white">Show {filtered.length} Results</button>
            </div>
          </div>
        </div>
      )}

      {/* Presentation: the venues section ships the agenda rows. */}
      {style === 'agenda' ? (
        <VenueAgendaView listings={filtered} onOpen={onOpenListing} />
      ) : viewMode === 'list' ? (
        <div className="mt-4 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950" aria-label="Function hall list">
          {filtered.map((listing) => {
            const fields = listing.customFieldValues || {};
            const capacity = String(fields.capacity ?? fields.seatingCapacity ?? '').match(/\d[\d,]*/)?.[0];
            const photo = hallShowcaseImage(listing);
            return (
              <article key={`list-${listing.id}`} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
                <button type="button" onClick={() => onOpenListing(listing)} className="relative h-32 w-full shrink-0 overflow-hidden rounded-xl sm:h-24 sm:w-36">
                  {photo ? <SafeImage category="venues" src={photo} alt={listing.title} className="h-full w-full object-cover" sizes="144px" /> : <span className="flex h-full items-center justify-center bg-violet-50 text-[10px] font-semibold text-violet-700">No photo</span>}
                  <span className="absolute left-1.5 top-1.5 rounded bg-white/95 px-1.5 py-0.5 text-[8px] font-black text-slate-800">{listing.subcategory || 'Function Hall'}</span>
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => onOpenListing(listing)} className="truncate text-left text-[13px] font-black text-slate-900 hover:text-violet-700 dark:text-white">{listing.title}</button>
                    {listing.isVerified && <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[8px] font-black text-white">Verified</span>}
                  </div>
                  <p className="mt-0.5 text-[10px] font-semibold text-slate-500">{listing.location.area}, {listing.location.city}{listing.location.distanceKm !== undefined ? ` · ${listing.location.distanceKm} km` : ''}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[9.5px] font-semibold text-slate-600">
                    <span className="text-amber-500">★ {listing.providerRating ? listing.providerRating.toFixed(1) : 'New'} <span className="text-slate-400">({listing.reviewCount || 0})</span></span>
                    <span className="inline-flex items-center gap-1"><Users className="h-3 w-3 text-violet-600" /> {capacity ? `${capacity} guests` : 'Capacity on request'}</span>
                    {listing.location.distanceKm !== undefined && <span>{listing.location.distanceKm} km away</span>}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {[fields.acType || fields.acHallType, fields.parkingCapacity ? 'Valet Parking' : '', fields.cateringPolicy ? 'Catering' : ''].filter(Boolean).slice(0, 3).map((chip) => <span key={String(chip)} className="rounded bg-slate-100 px-1.5 py-0.5 text-[8px] font-bold text-slate-600">{String(chip)}</span>)}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-end">
                  <div className="text-right">
                    <p className="text-[8px] font-black uppercase tracking-wide text-slate-400">From</p>
                    <p className="text-[13px] font-black text-slate-900 dark:text-white">{formatPrice(listing)}</p>
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => onOpenListing(listing)} className="h-8 rounded-lg border border-slate-300 px-2.5 text-[10px] font-bold text-slate-700">Details</button>
                    <button type="button" onClick={() => onOpenListing(listing)} className="h-8 rounded-lg bg-[#0f766e] px-2.5 text-[10px] font-black text-white">Book</button>
                  </div>
                </div>
              </article>
            );
          })}
          {filtered.length === 0 && <p className="p-6 text-center text-[11px] font-semibold text-slate-500">No halls match these filters.</p>}
        </div>
      ) : (
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-2 2xl:grid-cols-3">
        {filtered.map((listing) => {
          const isSaved = Boolean(saved[listing.id]);
          const fields = listing.customFieldValues || {};
          const capacity = String(fields.capacity ?? fields.seatingCapacity ?? '').match(/\d[\d,]*/)?.[0];
          const tags = [
            fields.acType || fields.acHallType ? 'AC Hall' : '',
            fields.parkingCapacity ? 'Parking' : '',
            capacity ? `${capacity} guests` : '',
          ].filter(Boolean).slice(0, 3);
          return (
            <article key={listing.id} className="group overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-lg dark:border-slate-800 dark:bg-slate-950">
              <div className="relative">
                <button type="button" onClick={() => onOpenListing(listing)} className="block aspect-[4/3] w-full overflow-hidden" aria-label={`View and book ${listing.title}`}>
                  {hallShowcaseImage(listing) ? (
                    <SafeImage category="venues"
                      src={hallShowcaseImage(listing) || listingImageSources(listing)[0]}
                      alt={listing.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
                      onError={(e) => { (e.target as HTMLImageElement).style.opacity = '0'; }}
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center bg-violet-50 px-3 text-center text-xs font-semibold text-violet-700">
                      No venue photo provided
                    </span>
                  )}
                </button>
                <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-[9px] font-black text-slate-800 shadow-sm">
                  {listing.subcategory || 'Function Hall'}
                </span>
                {listing.isVerified && (
                  <span className="absolute left-2.5 top-9 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[8.5px] font-extrabold text-white shadow-sm">
                    <ShieldCheck className="h-2.5 w-2.5" /> Verified
                  </span>
                )}
                {listing.location.distanceKm !== undefined && (
                  <span className="absolute bottom-2 left-2.5 rounded-full bg-black/65 px-2 py-0.5 text-[8.5px] font-bold text-white">
                    {listing.location.distanceKm} km away
                  </span>
                )}
                {(listing.providerRating > 0 || capacity) && (
                  <div className="absolute inset-x-2.5 bottom-2 flex items-center justify-between gap-2">
                    {listing.providerRating > 0 ? (
                      <span className="rounded bg-black/65 px-1.5 py-0.5 text-[8.5px] font-bold text-white">
                        ★ {listing.providerRating.toFixed(1)} {listing.reviewCount ? `(${listing.reviewCount})` : ''}
                      </span>
                    ) : <span />}
                    {capacity ? (
                      <span className="rounded bg-black/65 px-1.5 py-0.5 text-[8.5px] font-bold text-white">
                        Up to {capacity} guests
                      </span>
                    ) : null}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => toggleSavedHall(listing.id)}
                  aria-label={`${isSaved ? 'Remove' : 'Save'} ${listing.title}`}
                  aria-pressed={isSaved}
                  className="absolute right-2.5 top-2.5 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-slate-700 shadow-sm transition hover:scale-105"
                >
                  <Heart className={`h-4 w-4 ${isSaved ? 'fill-[#e11d48] text-[#e11d48]' : ''}`} />
                </button>
              </div>
              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="line-clamp-2 text-[16px] font-black leading-[1.3] text-slate-900 dark:text-white">{listing.title}</h3>
                  {listing.providerRating > 0 && (
                    <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-black text-slate-900 dark:text-white">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" /> {listing.providerRating.toFixed(1)}
                    </span>
                  )}
                </div>
                <p className="mt-1 flex items-center gap-1 truncate text-[10.5px] font-semibold text-slate-500">
                  <MapPin className="h-3 w-3 shrink-0" /> {listing.location.area}, {listing.location.city}
                </p>
                {(() => {
                  const chips = [fields.acType || fields.acHallType, fields.parkingCapacity ? 'Valet Parking' : '', fields.foodPolicy || fields.cateringPolicy ? 'Catering' : '', fields.guestRooms ? 'Guest Rooms' : '']
                    .filter(Boolean).slice(0, 3);
                  return chips.length ? (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {chips.map((chip) => <span key={String(chip)} className="rounded bg-slate-100 px-1.5 py-0.5 text-[8.5px] font-bold text-slate-600">{String(chip)}</span>)}
                    </div>
                  ) : null;
                })()}
                <div className="mt-2 flex items-end justify-between gap-2">
                  <div>
                    <p className="text-[8px] font-black uppercase tracking-wide text-slate-400">From</p>
                    <p className="text-[20px] font-black leading-tight text-slate-900 dark:text-white">
                      {formatPrice(listing)}
                    </p>
                    <p className="mt-0.5 text-[9.5px] font-bold text-emerald-600">
                      {listing.customFieldValues?.instantHold ? 'Instant hold available' : 'Direct owner pricing'}
                    </p>
                  </div>
                  <span className="flex min-w-0 items-center gap-1 text-[9.5px] font-bold text-slate-500">
                    <Users className="h-3 w-3 shrink-0 text-violet-600" aria-hidden="true" />
                    <span className="truncate">{capacity ? `${capacity} guests` : 'Capacity on request'}</span>
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => onOpenListing(listing)} className="inline-flex min-h-9 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white text-[11px] font-black text-slate-800 transition hover:bg-slate-50">
                    Details
                  </button>
                  <button type="button" onClick={() => onOpenListing(listing)} className="inline-flex min-h-9 items-center justify-center gap-1 rounded-lg bg-[#0f766e] text-[11px] font-black text-white transition hover:bg-[#115e59]">
                    Book Now
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      )}

      {viewMode === 'grid' && filtered.length === 0 && (
        <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-[13px] font-bold text-slate-800">No venues match these filters</p>
          <p className="mt-0.5 text-[11px] text-slate-500">Try a different venue type or price range.</p>
        </div>
      )}

      {!statusDismissed && variant !== 'style3' && (
        <aside className="mt-6 flex items-start gap-3 rounded-xl bg-gradient-to-r from-[#4c1d95] via-[#7c3aed] to-[#c2410c] px-4 py-3 text-white" aria-label="Module status notice">
          <span className="mt-0.5 rounded bg-amber-300 px-1.5 py-0.5 text-[8.5px] font-black uppercase tracking-wide text-slate-900">Module Status Notice</span>
          <p className="flex-1 text-[11px] font-semibold leading-4">Under development—we&apos;ll update you soon. New live seat availability &amp; instant virtual tour schedules are being rolled out across selected categories.</p>
          <button type="button" aria-label="Dismiss module status notice" onClick={() => setStatusDismissed(true)} className="rounded-full p-1 text-white/80 hover:bg-white/10 hover:text-white">✕</button>
        </aside>
      )}

      {recentHalls.length > 0 && (
        <section className="mt-6" aria-label="Recently viewed services">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-violet-100 text-[13px] text-violet-700">↺</span>
              <div>
                <h3 className="text-[14px] font-black text-slate-900 dark:text-white">Recently Viewed Services <span className="ml-1 rounded-full bg-violet-100 px-1.5 text-[9px] text-violet-700">{recentHalls.length}</span></h3>
                <p className="text-[10px] font-semibold text-slate-500">Quickly revisit profiles you explored earlier</p>
              </div>
            </div>
            <button type="button" onClick={() => { setRecentIds([]); try { localStorage.removeItem('crafto_recently_viewed_ids'); } catch { /* best effort */ } }} className="text-[10.5px] font-bold text-slate-500 hover:text-slate-800">↺ Clear</button>
          </div>
          <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto pb-1">
            {recentHalls.map((listing) => {
              const photo = hallShowcaseImage(listing);
              return (
                <article key={`recent-${listing.id}`} className="flex w-[250px] shrink-0 gap-2 rounded-xl border border-slate-200 bg-white p-2 shadow-sm dark:border-slate-800 dark:bg-slate-950">
                  <button type="button" onClick={() => onOpenListing(listing)} className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg">
                    {photo ? <SafeImage category="venues" src={photo} alt={listing.title} className="h-full w-full object-cover" sizes="80px" /> : <span className="flex h-full items-center justify-center bg-violet-50 text-[9px] text-violet-700">No photo</span>}
                    {listing.location.distanceKm !== undefined && <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1 py-0.5 text-[7.5px] font-bold text-white">{listing.location.distanceKm} km</span>}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[8.5px] font-black uppercase tracking-wide text-violet-700">{listing.subcategory || 'Function Hall'}</p>
                    <p className="line-clamp-2 text-[11px] font-black leading-3.5 text-slate-900 dark:text-white">{listing.title}</p>
                    <p className="mt-0.5 text-[9.5px] font-bold text-amber-500">★ {listing.providerRating ? listing.providerRating.toFixed(1) : 'New'} <span className="font-semibold text-slate-400">({listing.reviewCount || 0})</span></p>
                    <div className="mt-0.5 flex items-center justify-between gap-1">
                      <span className="text-[10px] font-black text-slate-900 dark:text-white">{formatPrice(listing)}</span>
                      <button type="button" onClick={() => onOpenListing(listing)} className="rounded-full bg-[#4f46e5] px-2 py-0.5 text-[8.5px] font-black text-white">Book Pro</button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </section>
  );
}
