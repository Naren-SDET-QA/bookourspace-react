import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  BadgeCheck,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  FileText,
  GraduationCap,
  Heart,
  Home,
  MapPin,
  Mic,
  Phone,
  SlidersHorizontal,
  Search,
  Star,
  User,
  Users,
  Zap,
} from 'lucide-react';
import SafeImage from '../SafeImage';
import { BOS_CONTACT_PHONE, callHrefForPhone } from '../../lib/contactNumbers';
import { isCourseFavorite, toggleCourseFavorite } from '../../lib/courseFavorites';
import {
  classifySpeechError,
  finalTranscriptFromEvent,
  getSpeechRecognitionCtor,
  isSecureMicrophoneContext,
  speechLangForAppLanguage,
  spokenTextFromRecognition,
} from '../../lib/speechRecognition';
import { COURSE_MODES, TIMING_SLOTS, type CourseListing } from '../../data/classesTimingsData';
import { classCategories } from '../../data/moduleCategories';
import { CLASS_TAXONOMY_ALL, courseMatchesClassTaxonomy } from '../../lib/classTaxonomyFilter';

export type StyleFivePane = 'home' | 'courses' | 'live' | 'admissions' | 'timings' | 'wishlist' | 'profile';

interface ClassesStyleFiveProps {
  courses: CourseListing[];
  query: string;
  onQuery: (value: string) => void;
  verifiedOnly: boolean;
  onVerifiedOnly: (value: boolean) => void;
  filtersOpen: boolean;
  onToggleFilters: () => void;
  onOpen: (course: CourseListing) => void;
  onEnroll: (course: CourseListing) => void;
  onAdmissions?: () => void;
  onOpenTimings?: () => void;
  onAdmissionSection?: (short: string) => void;
  onViewAll?: () => void;
  taxonomyCategory: string;
  taxonomySubcategory: string;
  onSelectTaxonomy: (categoryId: string, subcategory: string) => void;
  mode: string;
  onMode: (value: string) => void;
  timing: string;
  onTiming: (value: string) => void;
  feeBand: string;
  onFeeBand: (value: string) => void;
  distance: string;
  onDistance: (value: string) => void;
  duration: string;
  onDuration: (value: string) => void;
  age: string;
  onAge: (value: string) => void;
  year: string;
  onYear: (value: string) => void;
  language: string;
  onLanguage: (value: string) => void;
  city: string;
  onCity: (value: string) => void;
  cities: string[];
  languages: string[];
  years: string[];
  pane: StyleFivePane;
  onPane: (pane: StyleFivePane) => void;
  category: string;
  onCategory: (value: string) => void;
  categoryOptions: string[];
  area: string;
  onArea: (value: string) => void;
  wishlistCourses: CourseListing[];
  admissionsView?: ReactNode;
  timingsView?: ReactNode;
  onMyClasses?: () => void;
}

const COPY = {
  en: {
    featured: 'Featured courses',
    all: 'View all',
    admissions: 'Admissions open',
    admissionsSub: 'Apply now for new batches',
    timings: 'Class timings',
    timingsSub: "See today's and upcoming schedules",
    verified: 'Verified only',
    filters: 'Filters',
    sortNearest: 'Sort: Nearest',
    sortDefault: 'Sort: Default',
    voice: 'Search by voice',
    live: 'Live batches',
    tag: 'Featured',
    compare: 'Compare',
    call: 'Call owner',
    demo: 'Free demo',
    contact: 'Join',
    batches: 'Current running batches',
    starts: 'Starts',
    placed: 'Placed',
    feedback: 'Feedback',
    certified: 'Certified',
    emptyTitle: 'No courses match these filters',
    emptyText: 'Clear a filter or try another category.',
    allChip: 'All',
    admissionsChip: 'Admissions',
    timingsChip: 'Class timings',
    coursesChip: 'Courses',
    more: 'More',
    cities: 'All cities',
    search: 'Search course, institute or faculty',
    year: 'Year',
    mode: 'Mode',
    timing: 'Time',
    fee: 'Fees',
    distance: 'Distance',
    duration: 'Duration',
    age: 'Age',
    language: 'Language',
    allValue: 'All',
    anyValue: 'Any',
    homeNav: 'Home',
    coursesNav: 'Courses',
    admissionsNav: 'Admissions',
    timingsNav: 'Timings',
    wishlistNav: 'Wishlist',
    profileNav: 'Profile',
    wishlistTitle: 'Wishlist',
    wishlistEmpty: 'Save a course with the heart to see it here.',
    profileTitle: 'Profile',
    myClasses: 'My classes',
    extraCategory: 'Category',
    extraArea: 'Area',
  },
  te: {
    featured: 'ప్రముఖ కోర్సులు',
    all: 'అన్ని చూడండి',
    admissions: 'ప్రవేశాలు ప్రారంభం',
    admissionsSub: 'కొత్త బ్యాచ్‌లకు ఇప్పుడే దరఖాస్తు చేయండి',
    timings: 'క్లాస్ టైమింగ్స్',
    timingsSub: 'ఈ రోజు మరియు రాబోయే షెడ్యూల్స్ చూడండి',
    verified: 'ధృవీకరించబడినవే మాత్రమే',
    filters: 'ఫిల్టర్లు',
    sortNearest: 'సార్ట్: సమీపంలో',
    sortDefault: 'సార్ట్: డిఫాల్ట్',
    voice: 'వాయిస్‌తో వెతకండి',
    live: 'లైవ్ బ్యాచ్‌లు',
    tag: 'ప్రత్యేకం',
    compare: 'పోల్చండి',
    call: 'యజమానికి కాల్ చేయండి',
    demo: 'ఉచిత డెమో',
    contact: 'సంప్రదించండి',
    batches: 'ప్రస్తుత బ్యాచ్‌లు',
    starts: 'ప్రారంభం',
    placed: 'ఉద్యోగం',
    feedback: 'ఫీడ్‌బ్యాక్',
    certified: 'ధృవీకరణ',
    emptyTitle: 'ఈ ఫిల్టర్లకు కోర్సులు లేవు',
    emptyText: 'ఫిల్టర్ తీసివేయండి లేదా మరో విభాగం ప్రయత్నించండి.',
    allChip: 'అన్ని',
    admissionsChip: 'ప్రవేశాలు',
    timingsChip: 'క్లాస్ టైమింగ్స్',
    coursesChip: 'కోర్సులు',
    more: 'మరిన్ని',
    cities: 'అన్ని నగరాలు',
    search: 'కోర్సు, సంస్థ లేదా ఫ్యాకల్టీ పేరు వెతకండి',
    year: 'వర్షం',
    mode: 'మోడ్',
    timing: 'సమయం',
    fee: 'ఫీజు',
    distance: 'దూరం',
    duration: 'వ్యవధి',
    age: 'వయసు',
    language: 'భాష',
    allValue: 'అన్ని',
    anyValue: 'ఏదైనా',
    homeNav: 'హోమ్',
    coursesNav: 'కోర్సులు',
    admissionsNav: 'ప్రవేశాలు',
    timingsNav: 'టైమింగ్స్',
    wishlistNav: 'ఇష్టమైనవి',
    profileNav: 'ప్రొఫైల్',
    wishlistTitle: 'ఇష్టమైనవి',
    wishlistEmpty: 'హార్ట్ నొక్కి కోర్సును ఇక్కడ చూడండి.',
    profileTitle: 'ప్రొఫైల్',
    myClasses: 'నా క్లాసులు',
    extraCategory: 'విభాగం',
    extraArea: 'ప్రాంతం',
  },
} as const;

type Copy = (typeof COPY)['en'];

function currentCopy(): Copy {
  try {
    const lang = window.localStorage.getItem('bos_language');
    if (lang === 'te') return COPY.te as unknown as Copy;
  } catch {
    /* ignore */
  }
  return COPY.en;
}


const SHELF_IMAGES: Record<string, string> = {
  'class-academic': 'photo-1503676260728-1c00da094a0b',
  'class-govtexams': 'photo-1434030216411-0b793f4b4173',
  'class-software': 'photo-1517694712202-14dd9538aa97',
  'class-ai': 'photo-1551288049-bebda4e38f71',
  'class-government-skills': 'photo-1454165804606-c3d57bc86b40',
  'class-languages': 'photo-1546410531-bb4caa6b424d',
  'class-music': 'photo-1511379938547-c1f69419868d',
  'class-dance': 'photo-1508807526345-15e9b5f4eaff',
  'class-fitness': 'photo-1544367567-0f2fcb009e0b',
  'class-kids': 'photo-1503454537195-1dcabb73ffb9',
  'class-sports': 'photo-1461896836934-ffe607ba8211',
  'class-professional': 'photo-1556761175-b413da4baf72',
  'class-arts': 'photo-1508700115892-45ecd05ae2ad',
  'class-vocational': 'photo-1581091226825-a6a2a5aee158',
  'class-online': 'photo-1516321318423-f06f85e504b3',
  'class-beauty': 'photo-1522335789203-aabd1fc54bc9',
  'class-religious': 'photo-1533174072545-7a4b6ad7a6c3',
  'class-special': 'photo-1509062522246-3755977927d7',
  'class-life-skills': 'photo-1523240795612-9a054b0db644',
  'class-business': 'photo-1554224155-6726b3ff858f',
};

const promoImage = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=600&q=80`;

const PROMOS = [
  { id: 'admissions', badge: 'Admissions', badgeTe: 'ప్రవేశాలు', title: 'Admissions open', titleTe: 'ప్రవేశాలు ప్రారంభం', sub: 'New batches 2026', subTe: 'కొత్త బ్యాచ్లు 2026', image: 'photo-1541339907198-e08756dedf3f' },
  { id: 'timings', badge: 'Timings', badgeTe: 'టైమింగ్స్', title: 'Class timings', titleTe: 'క్లాస్ టైమింగ్స్', sub: "Today's batches", subTe: 'ఈ రోజు బ్యాచ్లు', image: 'photo-1509062522246-3755977927d7' },
  { id: 'class-software', badge: 'Software', badgeTe: 'సాఫ్ట్‌వేర్', title: 'Software & IT', titleTe: 'సాఫ్ట్‌వేర్ & ఐటీ', sub: 'Code your future', subTe: 'కోడింగ్ నేర్చుకోండి', image: 'photo-1498050108023-c5249f4df085' },
  { id: 'class-music', badge: 'Music', badgeTe: 'సంగీతం', title: 'Music & Dance', titleTe: 'సంగీతం & డ్యాన్స్', sub: 'Find your rhythm', subTe: 'మీ రిదమ్ కనుగొనండి', image: 'photo-1511671782779-c97d3d27a1d4' },
  { id: 'class-sports', badge: 'Sports', badgeTe: 'క్రీడలు', title: 'Sports & Fitness', titleTe: 'క్రీడలు & ఫిట్నెస్', sub: 'Train with experts', subTe: 'నిపుణులతో శిక్షణ', image: 'photo-1461896836934-ffe607ba8211' },
  { id: 'class-ai', badge: 'AI & Tech', badgeTe: 'AI & టెక్', title: 'AI & Emerging Tech', titleTe: 'AI & కొత్త టెక్నాలజీ', sub: 'Future-ready skills', subTe: 'భవిష్యత్తు నైపుణ్యాలు', image: 'photo-1620712943543-bcc4688e7485' },
];




const HERO_SLIDES = [
  {
    id: 'admissions',
    badge: 'Admissions Going On!',
    badgeTe: 'అడ్మిషన్స్ గోయింగ్ ఆన్!',
    title: 'Apply now for new batches 2026',
    titleTe: 'కొత్త బ్యాచ్లకు ఇప్పుడే దరఖాస్తు చేయండి',
    checks: ['School', 'Inter', 'Degree', 'PG & More'],
    checksTe: ['స్కూల్', 'ఇంటర్', 'డిగ్రీ', 'PG & మరిన్ని'],
    cta: 'Apply for Admission',
    ctaTe: 'అడ్మిషన్ కోసం దరఖాస్తు',
    image: 'photo-1523240795612-9a054b0db644',
  },
  {
    id: 'timings',
    badge: 'Class Timings',
    badgeTe: 'క్లాస్ టైమింగ్స్',
    title: "Today's batches are filling fast",
    titleTe: 'ఈ రోజు బ్యాచ్లు త్వరగా నిండుతున్నాయి',
    checks: ['Morning', 'Evening', 'Weekend', 'Online'],
    checksTe: ['ఉదయం', 'సాయంత్రం', 'వీకెండ్', 'ఆన్‌లైన్'],
    cta: 'View class timings',
    ctaTe: 'టైమింగ్స్ చూడండి',
    image: 'photo-1509062522246-3755977927d7',
  },
  {
    id: 'scholarships',
    badge: 'Scholarships 2026',
    badgeTe: 'స్కాలర్‌షిప్స్ 2026',
    title: 'Learn more, pay less this season',
    titleTe: 'ఈ సీజన్‌లో ఎక్కువ నేర్చుకోండి, తక్కువ చెల్లించండి',
    checks: ['Merit', 'Sports', 'Girls', 'Need-based'],
    checksTe: ['మెరిట్', 'క్రీడలు', 'బాలికలు', 'అవసరం'],
    cta: 'Explore scholarships',
    ctaTe: 'స్కాలర్‌షిప్స్ చూడండి',
    image: 'photo-1524995997946-a1c2e315a42f',
  },
];

const PATHWAY_EMOJI: Record<string, string> = {
  School: '🏫', Inter: '📚', Degree: '🎓', Engineering: '⚙️', Medical: '🩺',
  Law: '⚖️', MBA: '📊', PG: '🏛️', PhD: '🔬', Diploma: '📜', 'Entrance Exams': '🎯',
};

const PATHWAYS = ['School', 'Inter', 'Degree', 'Engineering', 'Medical', 'Law', 'MBA', 'PG', 'PhD', 'Diploma', 'Entrance Exams'];

const SECTION_LINKS: Array<{ id: string; label: string; labelTe: string; emoji: string }> = [
  { id: 'all', label: 'All Courses', labelTe: 'అన్ని కోర్సులు', emoji: '🎓' },
  { id: 'institutes', label: 'Find Institutes', labelTe: 'ఇన్‌స్టిట్యూట్స్', emoji: '🏫' },
  { id: 'admissions', label: 'Admissions', labelTe: 'ప్రవేశాలు', emoji: '📝' },
  { id: 'exams', label: 'Exams & Alerts', labelTe: 'పరీక్షలు', emoji: '📢' },
  { id: 'certifications', label: 'Certifications', labelTe: 'సర్టిఫికేషన్స్', emoji: '🏅' },
  { id: 'online', label: 'Online & Offline', labelTe: 'ఆన్‌లైన్ & ఆఫ్‌లైన్', emoji: '💻' },
  { id: 'near', label: 'Near Me', labelTe: 'నా దగ్గర', emoji: '📍' },
  { id: 'saved', label: 'Saved', labelTe: 'సేవ్ చేసినవి', emoji: '❤️' },
];

const SHELF_LABELS: Record<string, { en: string; te: string }> = {
  'class-academic': { en: 'Academic', te: 'అకాడమిక్' },
  'class-govtexams': { en: 'Govt Exams', te: 'ప్రభుత్వ పరీక్షలు' },
  'class-software': { en: 'Software & IT', te: 'సాఫ్ట్‌వేర్ & IT' },
  'class-ai': { en: 'AI & Tech', te: 'AI & టెక్' },
  'class-music': { en: 'Music', te: 'సంగీతం' },
  'class-dance': { en: 'Dance', te: 'డ్యాన్స్' },
  'class-fitness': { en: 'Yoga & Fitness', te: 'యోగా & ఫిట్‌నెస్' },
  'class-sports': { en: 'Sports', te: 'క్రీడలు' },
  'class-professional': { en: 'Professional', te: 'ప్రొఫెషనల్' },
  'class-business': { en: 'Business', te: 'వ్యాపారం' },
  'class-vocational': { en: 'Vocational', te: 'వృత్తి విద్య' },
  'class-languages': { en: 'Languages', te: 'భాషలు' },
  'class-kids': { en: 'Kids', te: 'పిల్లలు' },
  'class-arts': { en: 'Arts', te: 'కళలు' },
  'class-online': { en: 'Online', te: 'ఆన్‌లైన్' },
  'class-life-skills': { en: 'Life Skills', te: 'జీవన నైపుణ్యాలు' },
};

const SHELVES: Array<{ title: string; titleTe: string; ids: string[] }> = [
  { title: 'Top picks for you', titleTe: 'మీ కోసం టాప్ పిక్స్', ids: ['class-academic', 'class-govtexams', 'class-software', 'class-ai'] },
  { title: 'Creative & wellness', titleTe: 'క్రియేటివ్ & వెల్నెస్', ids: ['class-music', 'class-dance', 'class-fitness', 'class-sports'] },
  { title: 'Career boosters', titleTe: 'కెరీర్ బూస్టర్స్', ids: ['class-professional', 'class-business', 'class-vocational', 'class-languages'] },
  { title: 'For kids & beginners', titleTe: 'పిల్లలు & ప్రారంభకులకు', ids: ['class-kids', 'class-arts', 'class-online', 'class-life-skills'] },
];

const feeLabel = (value: number) => `₹${Math.round(value).toLocaleString('en-IN')}`;
const unitLabel = (unit: string | undefined, lang: string) => {
  if (!unit) return '';
  if (lang !== 'te') return unit;
  if (unit === 'month') return 'నెల';
  if (unit === 'course') return 'కోర్సు';
  if (unit === 'year') return 'సంవత్సరం';
  return unit;
};

function publishedDiscount(course: CourseListing): number {
  if (!course.originalFee || course.originalFee <= course.fee) return 0;
  return Math.round((1 - course.fee / course.originalFee) * 100);
}

function FilterSection({
  title,
  children,
  defaultOpen = true,
}: {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-slate-100 py-1 last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-2 py-1.5 text-left"
      >
        <span className="text-[12px] font-extrabold text-slate-700">{title}</span>
        <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open ? <div className="pb-1 pt-0.5">{children}</div> : null}
    </div>
  );
}

function ChipGroup({
  title,
  options,
  value,
  onChange,
  defaultOpen = true,
}: {
  title: string;
  options: Array<[string, string]>;
  value: string;
  onChange: (value: string) => void;
  defaultOpen?: boolean;
}) {
  return (
    <FilterSection title={title} defaultOpen={defaultOpen}>
    <div className="flex flex-wrap items-center gap-1.5">
      {options.map(([option, label]) => {
        const active = value === option;
        return (
          <button
            key={option}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option)}
            className={`inline-flex h-8 shrink-0 items-center rounded-full border px-3 text-[11px] font-bold transition ${
              active
                ? 'border-transparent bg-gradient-to-r from-[#7c3aed] to-[#a855f7] text-white shadow-[0_4px_10px_rgba(124,58,237,0.28)]'
                : 'border-slate-200 bg-white text-slate-600 hover:border-violet-300'
            }`}
          >
            {label}
          </button>
        );
      })}
    </div>
    </FilterSection>
  );
}

function FilterChip({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<string | [string, string]>;
}) {
  return (
    <label className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-3 text-[11px] font-semibold text-slate-600 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <span className="whitespace-nowrap">{label}:</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
        className="max-w-[7.5rem] appearance-none bg-transparent font-bold text-slate-800 outline-none"
      >
        {options.map((option) => {
          const [val, text] = Array.isArray(option) ? option : [option, option];
          return (
            <option key={val} value={val}>
              {text}
            </option>
          );
        })}
      </select>
      <ChevronDown className="h-3 w-3 text-slate-400" aria-hidden="true" />
    </label>
  );
}

function StyleFiveCard({
  course,
  copy,
  lang,
  compared,
  onToggleCompare,
  onOpen,
  onEnroll,
  onDemo,
  onJoin,
  onCall,
  onLive,
}: {
  course: CourseListing;
  copy: Copy;
  lang: string;
  compared: boolean;
  onToggleCompare: () => void;
  onOpen: () => void;
  onEnroll: () => void;
  onDemo: () => void;
  onJoin: () => void;
  onCall: () => void;
  onLive: () => void;
}) {
  const [favorite, setFavorite] = useState(() => isCourseFavorite(course.id));
  const discount = publishedDiscount(course);
  const location = [course.area, course.city].filter(Boolean).join(' / ') || course.area || course.city;
  const live = Boolean(course.liveCalendar) || course.batches.length > 0;
  const showStats = course.placedPercent != null || course.feedbackRating != null || course.certifiedCount != null;
  const badge = live ? copy.live : course.highEnrollment ? copy.tag : '';
  const unit = unitLabel(course.feeUnit, lang);

  return (
    <article
      aria-label={`Course ${course.title}`}
      className="group flex h-full flex-col overflow-hidden rounded-[18px] border border-slate-100 bg-white shadow-[0_8px_24px_-16px_rgba(15,23,42,0.35)]"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
        <button type="button" onClick={onOpen} className="block h-full w-full" aria-label={`View details for ${course.title}`}>
          <SafeImage
            src={course.image}
            alt={course.title}
            category="classes"
            className="h-full w-full object-cover"
            sizes="(max-width: 640px) 100vw, (max-width: 1280px) 45vw, 300px"
          />
        </button>

        {badge ? (
          <span className="absolute left-2.5 top-2.5 inline-flex items-center rounded-full bg-[#ec4899] px-2.5 py-1 text-[10px] font-extrabold text-white shadow-sm">
            {badge}
          </span>
        ) : null}

        <button
          type="button"
          onClick={() => setFavorite(toggleCourseFavorite(course.id))}
          aria-label={`${favorite ? 'Remove' : 'Save'} ${course.title}`}
          aria-pressed={favorite}
          className="absolute right-2.5 top-2.5 inline-flex h-8 w-8 items-center justify-center rounded-full bg-white text-rose-500 shadow-md"
        >
          <Heart className={`h-4 w-4 ${favorite ? 'fill-rose-500' : ''}`} aria-hidden="true" />
        </button>

        <div className="absolute inset-x-2.5 bottom-2.5 flex items-end justify-between gap-1.5">
          {location ? (
            <span className="inline-flex min-w-0 max-w-[62%] items-center gap-1 rounded-full bg-slate-950/80 px-2 py-1 text-[10px] font-bold text-white">
              <MapPin className="h-3 w-3 shrink-0 text-amber-300" aria-hidden="true" />
              <span className="truncate">{location}</span>
            </span>
          ) : null}
          <span className="inline-flex min-w-0 items-center rounded-full bg-pink-100 px-2 py-1 text-[10px] font-extrabold text-pink-700">
            <span className="truncate">{course.category}</span>
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 px-3 pb-3 pt-2.5">
        <button type="button" onClick={onOpen} className="text-left">
          <h3 className="line-clamp-2 text-[15px] font-extrabold leading-5 text-[#111827]">{course.title}</h3>
        </button>

        <div className="flex min-w-0 items-center gap-1.5 text-[12px]">
          {typeof course.rating === 'number' ? (
            <span className="inline-flex shrink-0 items-center gap-0.5 font-bold text-slate-800">
              {course.rating.toFixed(1)}
              <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
            </span>
          ) : null}
          {typeof course.reviews === 'number' ? (
            <span className="shrink-0 font-semibold text-slate-400">({course.reviews})</span>
          ) : null}
          <span className="ml-auto flex min-w-0 items-center gap-1 text-[11px] font-bold text-slate-500">
            {course.providerWebsite ? (
              <a
                href={course.providerWebsite}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(event) => event.stopPropagation()}
                className="truncate underline decoration-slate-300 decoration-dotted underline-offset-2 hover:text-[#6d28d9]"
              >
                {course.provider}
              </a>
            ) : (
              <button type="button" onClick={onOpen} className="truncate text-left hover:text-[#6d28d9]">{course.provider}</button>
            )}
            {course.verified ? <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" /> : null}
          </span>
        </div>

        <div className="flex flex-wrap items-baseline gap-1.5">
          <span className="text-[20px] font-black tracking-tight text-[#111827]">
            {course.free ? 'Free' : feeLabel(course.fee)}
            {unit ? <span className="text-[12px] font-bold text-slate-500"> /{unit}</span> : null}
          </span>
          {discount > 0 && course.originalFee ? (
            <>
              <span className="text-[12px] font-semibold text-slate-400 line-through">{feeLabel(course.originalFee)}</span>
              <span className="text-[11px] font-extrabold text-emerald-600">{discount}% off</span>
            </>
          ) : null}
        </div>

        {course.startDate ? (
          <p className="text-[11px] font-semibold text-slate-500">{copy.starts}: {course.startDate}</p>
        ) : null}

        {showStats ? (
          <div className="grid grid-cols-3 gap-1.5">
            <div className="rounded-lg bg-emerald-50 px-1 py-1.5 text-center">
              <p className="text-[12px] font-black text-emerald-700">{course.placedPercent != null ? `${course.placedPercent}%` : '—'}</p>
              <p className="text-[8px] font-bold text-slate-500">{copy.placed}</p>
            </div>
            <div className="rounded-lg bg-amber-50 px-1 py-1.5 text-center">
              <p className="text-[12px] font-black text-amber-600">{course.feedbackRating ?? course.rating ?? '—'}</p>
              <p className="text-[8px] font-bold text-slate-500">{copy.feedback}</p>
            </div>
            <div className="rounded-lg bg-violet-50 px-1 py-1.5 text-center">
              <p className="text-[12px] font-black text-[#4338CA]">{course.certifiedCount != null ? `${course.certifiedCount.toLocaleString('en-IN')}+` : '—'}</p>
              <p className="text-[8px] font-bold text-slate-500">{copy.certified}</p>
            </div>
          </div>
        ) : null}

        <button
          type="button"
          onClick={onLive}
          className="inline-flex min-h-9 w-full items-center justify-between rounded-xl bg-[#2563eb] px-3 text-[12px] font-extrabold text-white"
        >
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" /> {copy.batches}
          </span>
          <span className="rounded-md bg-white/20 px-1.5 py-0.5 text-[11px]">{course.batches.length}</span>
        </button>

        <div className="flex items-center justify-between gap-2 text-[11px]">
          <label className="flex items-center gap-1.5 font-semibold text-slate-600">
            <input type="checkbox" checked={compared} onChange={onToggleCompare} className="h-3.5 w-3.5 accent-[#4338CA]" />
            {copy.compare}
          </label>
          <button type="button" onClick={onCall} className="inline-flex items-center gap-1 font-extrabold text-[#2563eb]">
            <Phone className="h-3 w-3" aria-hidden="true" /> {copy.call}
          </button>
        </div>

        <div className="mt-auto grid grid-cols-2 gap-2">
          <button type="button" onClick={onDemo} className="inline-flex min-h-10 items-center justify-center gap-1 rounded-xl bg-[#fbbf24] text-[12px] font-extrabold text-slate-900">
            <FileText className="h-3.5 w-3.5" aria-hidden="true" /> {copy.demo}
          </button>
          <button type="button" onClick={onJoin} className="inline-flex min-h-10 items-center justify-center gap-1 rounded-xl bg-[#f97316] text-[12px] font-extrabold text-white">
            <Zap className="h-3.5 w-3.5" aria-hidden="true" /> {copy.contact}
          </button>
        </div>
      </div>
    </article>
  );
}

export function ClassesStyleFive({
  courses,
  query,
  onQuery,
  verifiedOnly,
  onVerifiedOnly,
  filtersOpen,
  onToggleFilters,
  onOpen,
  onEnroll,
  onAdmissions,
  onOpenTimings,
  onAdmissionSection,
  onViewAll,
  taxonomyCategory,
  taxonomySubcategory,
  onSelectTaxonomy,
  mode,
  onMode,
  timing,
  onTiming,
  feeBand,
  onFeeBand,
  distance,
  onDistance,
  duration,
  onDuration,
  age,
  onAge,
  year,
  onYear,
  language,
  onLanguage,
  city,
  onCity,
  cities,
  languages,
  years,
  pane,
  onPane,
  category,
  onCategory,
  categoryOptions,
  area,
  onArea,
  wishlistCourses,
  admissionsView,
  timingsView,
  onMyClasses,
}: ClassesStyleFiveProps) {
  const [sortNearest, setSortNearest] = useState(true);
  const [minRating, setMinRating] = useState(0);
  const [service, setService] = useState('All');
  const [schoolClass, setSchoolClass] = useState('All');
  const [board, setBoard] = useState('All');
  const [providerQuery, setProviderQuery] = useState('');
  const [providerFilter, setProviderFilter] = useState('All');
  const [maxFee, setMaxFee] = useState(0);
  const [heroSlide, setHeroSlide] = useState(0);
  const [compareOpen, setCompareOpen] = useState(false);
  const [demoCourse, setDemoCourse] = useState<CourseListing | null>(null);
  const [joinCourse, setJoinCourse] = useState<CourseListing | null>(null);
  const [lead, setLead] = useState({ first: '', last: '', email: '', phone: '' });
  const [leadError, setLeadError] = useState('');
  const [callCourse, setCallCourse] = useState<CourseListing | null>(null);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [liveArea, setLiveArea] = useState('All');
  const [liveInstitute, setLiveInstitute] = useState('All');
  const [liveFaculty, setLiveFaculty] = useState('All');
  const [liveSort, setLiveSort] = useState<'recent' | 'nearest'>('recent');
  const [comparedIds, setComparedIds] = useState<string[]>([]);
  const [compareMode, setCompareMode] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState('');
  const [showAllShortcuts, setShowAllShortcuts] = useState(false);
  const recognitionRef = useRef<{ stop?: () => void; abort?: () => void } | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const copy = currentCopy();
  const lang = (() => {
    try { return window.localStorage.getItem('bos_language') || 'en'; } catch { return 'en'; }
  })();
  const te = lang === 'te';

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setHeroSlide((index) => (index + 1) % HERO_SLIDES.length), 6500);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    document.body.classList.add('bos-s5-immersive');
    window.dispatchEvent(new CustomEvent('bos-classes-immersive', { detail: { active: true } }));
    return () => {
      document.body.classList.remove('bos-s5-immersive');
      window.dispatchEvent(new CustomEvent('bos-classes-immersive', { detail: { active: false } }));
      try { recognitionRef.current?.abort?.(); } catch { /* ignore */ }
    };
  }, []);

  const priceCeiling = useMemo(() => {
    const highest = courses.reduce((max, course) => Math.max(max, course.fee || 0), 0);
    return Math.max(1000, Math.ceil(highest / 1000) * 1000);
  }, [courses]);
  const providerOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const course of courses) {
      if (!course.provider) continue;
      counts.set(course.provider, (counts.get(course.provider) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [courses]);
  const visibleProviders = providerOptions
    .filter(([name]) => name.toLowerCase().includes(providerQuery.trim().toLowerCase()))
    .slice(0, 8);

  const sorted = useMemo(() => {
    const pool = (compareMode && comparedIds.length ? courses.filter((course) => comparedIds.includes(course.id)) : courses)
      .filter((course) => {
        if (minRating > 0 && (course.rating ?? 0) < minRating) return false;
        if (maxFee > 0 && course.fee > maxFee) return false;
        if (providerFilter !== 'All' && course.provider !== providerFilter) return false;
        if (service !== 'All' || schoolClass !== 'All' || board !== 'All') {
          const text = `${course.title} ${course.category} ${course.subcategory ?? ''} ${course.description}`.toLowerCase();
          if (service !== 'All' && !text.includes(service.toLowerCase())) return false;
          if (schoolClass !== 'All' && !text.includes(schoolClass.toLowerCase())) return false;
          if (board !== 'All' && !text.includes(board.toLowerCase())) return false;
        }
        return true;
      });
    if (!sortNearest) return pool;
    return [...pool].sort((a, b) => {
      const da = a.distanceKm;
      const db = b.distanceKm;
      if (da == null && db == null) return 0;
      if (da == null) return 1;
      if (db == null) return -1;
      return da - db;
    });
  }, [courses, sortNearest, compareMode, comparedIds, minRating, service, schoolClass, board, maxFee, providerFilter]);

  useEffect(() => {
    const section = sectionRef.current;
    let scroller: HTMLElement | null = section?.parentElement ?? null;
    while (scroller && scroller.scrollHeight <= scroller.clientHeight + 40) scroller = scroller.parentElement;
    if (!scroller) return;
    if (typeof scroller.scrollTo === 'function') scroller.scrollTo({ top: 0, behavior: 'smooth' });
    else scroller.scrollTop = 0;
  }, [pane]);

  const startVoiceSearch = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || !isSecureMicrophoneContext()) {
      setVoiceNote('Voice search needs a supported browser on HTTPS or localhost.');
      return;
    }
    try { recognitionRef.current?.abort?.(); } catch { /* ignore */ }
    const rec = new Ctor();
    recognitionRef.current = rec;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    try {
      rec.lang = speechLangForAppLanguage(window.localStorage.getItem('bos_language') || 'en');
    } catch {
      rec.lang = 'en-IN';
    }
    rec.onstart = () => { setListening(true); setVoiceNote('Listening…'); };
    rec.onresult = (event) => {
      const { interim, finalText } = finalTranscriptFromEvent(event);
      const spoken = spokenTextFromRecognition(finalText, interim);
      if (spoken) onQuery(spoken);
      if (finalText) setVoiceNote(`Heard: ${finalText}`);
    };
    rec.onerror = (event) => {
      setListening(false);
      const kind = classifySpeechError(event.error);
      if (kind === 'not-allowed') setVoiceNote('Microphone permission is needed for voice search.');
      else if (kind === 'no-speech') setVoiceNote('No speech heard. Try again.');
      else if (kind === 'unsupported') setVoiceNote('This browser does not support voice search.');
      else setVoiceNote('Voice search could not finish.');
    };
    rec.onend = () => {
      setListening(false);
      setVoiceNote((current) => (current === 'Listening…' ? '' : current));
    };
    try { rec.start(); } catch { setListening(false); setVoiceNote('Voice search could not start.'); }
  };

  useEffect(() => {
    const onHeaderVoice = () => startVoiceSearch();
    window.addEventListener('bos-classes-voice', onHeaderVoice);
    return () => window.removeEventListener('bos-classes-voice', onHeaderVoice);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const goHome = () => {
    onSelectTaxonomy(CLASS_TAXONOMY_ALL, CLASS_TAXONOMY_ALL);
    onViewAll?.();
    onPane('home');
  };

  const visibleCategories = showAllShortcuts ? classCategories : classCategories.slice(0, 8);
  const taxonomyIsAll = !taxonomyCategory || taxonomyCategory === CLASS_TAXONOMY_ALL;
  const allSelected = pane === 'home' && taxonomyIsAll;
  const showDiscovery = pane === 'home' || pane === 'courses';
  const listingCourses = pane === 'wishlist' ? wishlistCourses : sorted;
  const chipBase = 'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-[12px] font-bold whitespace-nowrap transition';
  const chipOn = 'border-transparent bg-[#6d28d9] text-white shadow-[0_6px_14px_rgba(109,40,217,0.28)]';
  const chipOff = 'border-slate-200 bg-white text-slate-700';
  const navItems: Array<{ id: StyleFivePane; label: string; icon: typeof Home }> = [
    { id: 'home', label: copy.homeNav, icon: Home },
    { id: 'courses', label: copy.coursesNav, icon: BookOpen },
    { id: 'admissions', label: copy.admissionsNav, icon: GraduationCap },
    { id: 'wishlist', label: copy.wishlistNav, icon: Heart },
    { id: 'profile', label: copy.profileNav, icon: User },
  ];
  const activeFilterCount = [
    distance !== 'Any',
    feeBand !== 'All',
    mode !== 'All',
    minRating > 0,
    timing !== 'All',
    duration !== 'Any',
    age !== 'Any',
    language !== 'All',
    service !== 'All',
    schoolClass !== 'All',
    board !== 'All',
  ].filter(Boolean).length;

  return (
    <section ref={sectionRef} data-testid="classes-style5" aria-label="Image-first course cards" className="bos-classes-s5 space-y-3">
      <div data-testid="classes-style5-shortcuts" className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5" role="tablist" aria-label="Class shortcuts">
        <button type="button" role="tab" aria-selected={allSelected} onClick={goHome} className={`${chipBase} ${allSelected ? chipOn : chipOff}`}>
          {copy.allChip}
        </button>
        <button type="button" role="tab" aria-label="Courses" aria-selected={pane === 'courses' && taxonomyIsAll} onClick={() => { onViewAll?.(); onPane('courses'); }} className={`${chipBase} ${pane === 'courses' && taxonomyIsAll ? chipOn : chipOff}`}>
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          {copy.coursesChip}
        </button>
        <button type="button" role="tab" aria-label="Live classes" aria-selected={pane === 'live'} onClick={() => onPane('live')} className={`${chipBase} ${pane === 'live' ? chipOn : chipOff}`}>
          <Zap className="h-3.5 w-3.5" aria-hidden="true" />
          {te ? 'లైవ్ క్లాసులు' : 'Live classes'}
        </button>
        {visibleCategories.map((entry) => {
          const active = (pane === 'home' || pane === 'courses') && taxonomyCategory === entry.id;
          return (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={active}
              aria-label={`${entry.name} courses`}
              onClick={() => {
                onPane('courses');
                onSelectTaxonomy(active ? CLASS_TAXONOMY_ALL : entry.id, CLASS_TAXONOMY_ALL);
              }}
              className={`${chipBase} ${active ? chipOn : chipOff}`}
            >
              <span aria-hidden="true">{entry.emoji}</span>
              {te ? entry.nameTe : entry.name}
            </button>
          );
        })}
        {classCategories.length > 8 ? (
          <button type="button" onClick={() => setShowAllShortcuts((open) => !open)} className={`${chipBase} ${chipOff}`}>
            {copy.more} <ChevronDown className={`h-3.5 w-3.5 ${showAllShortcuts ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {showDiscovery && taxonomyCategory !== CLASS_TAXONOMY_ALL ? (() => {
        const selectedCategory = classCategories.find((entry) => entry.id === taxonomyCategory);
        if (!selectedCategory) return null;
        return (
          <div data-testid="classes-style5-subcategories" className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              aria-pressed={taxonomySubcategory === CLASS_TAXONOMY_ALL}
              onClick={() => onSelectTaxonomy(taxonomyCategory, CLASS_TAXONOMY_ALL)}
              className={`inline-flex shrink-0 items-center rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${
                taxonomySubcategory === CLASS_TAXONOMY_ALL
                  ? 'border-transparent bg-[#6d28d9] text-white'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              {te ? 'అన్ని' : 'All'}
            </button>
            {selectedCategory.subcategories.map((subcategory) => {
              const label = te ? subcategory.te : subcategory.en;
              const active = taxonomySubcategory === subcategory.en;
              return (
                <button
                  key={subcategory.en}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelectTaxonomy(taxonomyCategory, subcategory.en)}
                  className={`inline-flex shrink-0 items-center rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${
                    active
                      ? 'border-transparent bg-[#6d28d9] text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-violet-300'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        );
      })() : null}

      {pane === 'courses' ? (
        <div data-testid="classes-style5-filters" className="space-y-2">
          <button
            type="button"
            aria-expanded={filtersOpen}
            onClick={onToggleFilters}
            className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-[12.5px] font-extrabold shadow-sm transition ${
              filtersOpen ? 'border-violet-300 bg-violet-50 text-[#6d28d9]' : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            {copy.filters}
            {activeFilterCount > 0 ? <span className="rounded-full bg-[#6d28d9] px-1.5 text-[10px] text-white">{activeFilterCount}</span> : null}
          </button>
          {filtersOpen ? (
            <div className="mt-3 grid gap-4 border-t border-slate-100 pt-3 lg:grid-cols-[250px_1fr]">
              <aside className="space-y-4 border-b border-slate-100 pb-4 lg:border-b-0 lg:border-r lg:pr-4">
                <p className="text-[13px] font-black uppercase tracking-wide text-[#111827]">{copy.filters}</p>
                <FilterSection title={te ? 'నగరం' : 'City'} defaultOpen={false}>
                  <FilterChip
                    label={te ? 'నగరం' : 'City'}
                    value={city}
                    onChange={onCity}
                    options={[['All', copy.cities], ...cities.map((item) => [item, item] as [string, string])]}
                  />
                </FilterSection>
                <FilterSection title={te ? 'క్రమం' : 'Sort'} defaultOpen={false}>
                  <button
                    type="button"
                    onClick={() => setSortNearest((value) => !value)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-[11px] font-bold text-slate-600"
                  >
                    <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    {sortNearest ? copy.sortNearest : copy.sortDefault}
                  </button>
                </FilterSection>
                <FilterSection title={copy.extraCategory}>
                  <div className="max-h-52 space-y-1 overflow-y-auto pr-1">
                    {classCategories.slice(0, 12).map((entry) => {
                      const count = courses.filter((course) => courseMatchesClassTaxonomy(course, entry.id, CLASS_TAXONOMY_ALL)).length;
                      const checked = taxonomyCategory === entry.id;
                      return (
                        <label key={entry.id} className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1 text-[11.5px] font-semibold text-slate-600 hover:bg-slate-50">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => onSelectTaxonomy(checked ? CLASS_TAXONOMY_ALL : entry.id, CLASS_TAXONOMY_ALL)}
                            className="h-3.5 w-3.5 accent-[#6d28d9]"
                          />
                          <span className="min-w-0 flex-1 truncate">{te ? entry.nameTe : entry.name}</span>
                          <span className="text-[10px] text-slate-400">({count})</span>
                        </label>
                      );
                    })}
                  </div>
                </FilterSection>
                <FilterSection title={te ? 'ప్రొవైడర్' : 'Provider'}>
                  <label className="mb-1.5 flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2">
                    <Search className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    <input value={providerQuery} onChange={(event) => setProviderQuery(event.target.value)} aria-label="Search provider" placeholder={te ? 'వెతకండి' : 'Search provider'} className="min-w-0 flex-1 bg-transparent text-[11px] outline-none" />
                  </label>
                  <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
                    {visibleProviders.map(([name, count]) => (
                      <label key={name} className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1 text-[11.5px] font-semibold text-slate-600 hover:bg-slate-50">
                        <input
                          type="checkbox"
                          checked={providerFilter === name}
                          onChange={() => setProviderFilter(providerFilter === name ? 'All' : name)}
                          className="h-3.5 w-3.5 accent-[#6d28d9]"
                        />
                        <span className="min-w-0 flex-1 truncate">{name}</span>
                        <span className="text-[10px] text-slate-400">({count})</span>
                      </label>
                    ))}
                  </div>
                </FilterSection>
                <FilterSection title={te ? 'ధర' : 'Price'}>
                  <input
                    type="range"
                    min={0}
                    max={priceCeiling}
                    step={500}
                    value={maxFee || priceCeiling}
                    onChange={(event) => setMaxFee(Number(event.target.value) >= priceCeiling ? 0 : Number(event.target.value))}
                    aria-label="Maximum price"
                    className="w-full accent-[#6d28d9]"
                  />
                  <p className="mt-1 text-[11px] font-bold text-slate-500">
                    {maxFee > 0 ? `Up to ₹${maxFee.toLocaleString('en-IN')}` : (te ? 'ఏ ధర అయినా' : 'Any price')}
                  </p>
                </FilterSection>
              </aside>
              <div className="space-y-3">
              <ChipGroup
                title="Distance"
                value={distance}
                onChange={onDistance}
                options={[['Any', 'All Distances'], ['5', 'Within 5 km'], ['10', 'Within 10 km'], ['20', 'Within 20 km']]}
              />
              <ChipGroup
                title="Price"
                value={feeBand}
                onChange={onFeeBand}
                options={[['All', 'All Prices'], ['Free', 'Free'], ['Under3k', 'Under ₹3k'], ['3k8k', '₹3k – ₹8k'], ['8kPlus', 'Above ₹8k']]}
              />
              <ChipGroup
                title="Rating"
                value={String(minRating)}
                onChange={(value) => setMinRating(Number(value))}
                options={[['0', 'All Ratings'], ['4.5', '4.5+ Top Rated'], ['4', '4.0+ High Rated']]}
              />
              <ChipGroup
                title="Mode"
                defaultOpen={false}
                value={mode}
                onChange={onMode}
                options={[['All', 'All Modes'], ...(COURSE_MODES.map((item) => [item, item] as [string, string]))]}
              />
              <ChipGroup
                title="Service"
                defaultOpen={false}
                value={service}
                onChange={setService}
                options={[['All', 'All Services'], ['Admissions', 'Admissions'], ['Tuition', 'Tuition'], ['Coaching', 'Coaching']]}
              />
              <FilterSection title={te ? 'తరగతి' : 'Class'} defaultOpen={false}>
                <FilterChip
                  label={te ? 'తరగతి' : 'Class'}
                  value={schoolClass}
                  onChange={setSchoolClass}
                  options={[['All', 'All Classes'], ['Nursery', 'Nursery'], ['LKG', 'LKG'], ['UKG', 'UKG'], ['Class 1', 'Class 1'], ['Class 2', 'Class 2'], ['Class 3', 'Class 3'], ['Class 4', 'Class 4'], ['Class 5', 'Class 5'], ['Class 6', 'Class 6'], ['Class 7', 'Class 7'], ['Class 8', 'Class 8'], ['Class 9', 'Class 9'], ['Class 10', 'Class 10'], ['Class 11', 'Class 11'], ['Class 12', 'Class 12']]}
                />
              </FilterSection>
              <ChipGroup
                title="Board"
                defaultOpen={false}
                value={board}
                onChange={setBoard}
                options={[['All', 'All Boards'], ['CBSE', 'CBSE'], ['ICSE', 'ICSE'], ['State board', 'State board']]}
              />
              <FilterSection title={te ? 'వర్గం & ప్రాంతం' : 'Category & area'} defaultOpen={false}>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <FilterChip
                  label={copy.extraCategory}
                  value={category}
                  onChange={onCategory}
                  options={categoryOptions.map((item) => [item, item === 'All' ? copy.allValue : item])}
                />
                <label className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-[11px] font-semibold text-slate-600">
                  <span>{copy.extraArea}:</span>
                  <input value={area} onChange={(event) => onArea(event.target.value)} aria-label="Filter by area" className="w-full min-w-0 bg-transparent font-bold text-slate-800 outline-none" />
                </label>
              </div>
              </FilterSection>
              <FilterSection title={te ? 'సమయం & షెడ్యూల్' : 'Timing & schedule'} defaultOpen={false}>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <FilterChip label={copy.timing} value={timing} onChange={onTiming} options={[['All', copy.allValue], ...TIMING_SLOTS]} />
                <FilterChip label={copy.duration} value={duration} onChange={onDuration} options={[['Any', copy.anyValue], ['short', 'Under 4 weeks'], ['mid', '4–12 weeks'], ['long', '12+ weeks']]} />
                <FilterChip label={copy.age} value={age} onChange={onAge} options={[['Any', copy.anyValue], ['kids', 'Kids (8–13)'], ['teens', 'Teens (14–19)'], ['adults', 'Adults (18+)']]} />
                <FilterChip label={copy.language} value={language} onChange={onLanguage} options={languages.map((item) => [item, item === 'All' ? copy.allValue : item])} />
              </div>
              </FilterSection>
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onVerifiedOnly(false);
                    setMaxFee(0);
                    setProviderFilter('All');
                    setProviderQuery('');
                    onDistance('Any');
                    onFeeBand('All');
                    onMode('All');
                    setMinRating(0);
                    setService('All');
                    setSchoolClass('All');
                    setBoard('All');
                    onTiming('All');
                    onDuration('Any');
                    onAge('Any');
                    onLanguage('All');
                    onCategory('All');
                    onArea('');
                  }}
                  className="rounded-full border border-slate-200 bg-white px-4 py-2 text-[12px] font-extrabold text-slate-600"
                >
                  Clear All
                </button>
                <button type="button" onClick={onToggleFilters} className="rounded-full bg-[#6d28d9] px-6 py-2 text-[12px] font-extrabold text-white shadow-[0_6px_14px_rgba(109,40,217,0.3)]">
                  Done · {sorted.length}
                </button>
              </div>
              </div>
            </div>
          ) : null}
          {voiceNote ? <p className="mt-2 text-[11px] font-semibold text-slate-500">{voiceNote}</p> : null}
        </div>
      ) : null}



      {pane === 'home' ? (
        <div className="space-y-3.5">
          {(() => {
            const slide = HERO_SLIDES[heroSlide];
            return (
              <section data-testid="classes-style5-hero" className="relative overflow-hidden rounded-3xl border border-violet-100 bg-[linear-gradient(135deg,#ffffff_0%,#faf6ff_46%,#ede9fe_100%)] shadow-[0_28px_70px_-46px_rgba(76,29,149,0.55)]">
                <span className="bos-blob pointer-events-none absolute -left-16 -top-20 h-64 w-64 rounded-full bg-fuchsia-200/40 blur-3xl" aria-hidden="true" />
                <span className="bos-blob pointer-events-none absolute -right-20 top-10 h-72 w-72 rounded-full bg-violet-300/30 blur-3xl [animation-delay:-5s]" aria-hidden="true" />
                <span className="pointer-events-none absolute right-10 top-6 hidden h-40 w-40 rounded-full border border-violet-200/60 sm:block" aria-hidden="true" />

                <div className="relative z-10 grid items-center gap-3.5 p-3.5 pb-10 sm:gap-5 sm:p-7 sm:pb-12 md:grid-cols-[1.05fr_0.95fr]">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-100 px-3 py-1 text-[10.5px] font-black uppercase tracking-wide text-violet-800">
                      <span aria-hidden="true">📣</span> {te ? slide.badgeTe : slide.badge}
                    </span>
                    <h2 className="mt-2.5 max-w-[34rem] text-[27px] font-black leading-[1.03] tracking-tight text-[#2e1065] sm:text-[36px]">
                      {te ? slide.titleTe : slide.title}
                    </h2>
                    <p className="mt-1.5 max-w-[30rem] text-[11.5px] font-medium text-slate-500 sm:mt-2 sm:text-[12.5px]">
                      {te ? 'స్కూల్, ఇంటర్, డిగ్రీ, PG ప్రవేశాలు ఒకే చోట.' : 'School, Inter, Degree and PG admissions in one simple place.'}
                    </p>
                    <div className="no-scrollbar mt-3 flex flex-nowrap gap-1.5 overflow-x-auto sm:flex-wrap">
                      {(te ? slide.checksTe : slide.checks).map((item) => (
                        <span key={item} className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 ring-1 ring-violet-100">
                          <span className="grid h-4 w-4 place-items-center rounded-full bg-emerald-100 text-[9px] font-black text-emerald-700" aria-hidden="true">✓</span>
                          {item}
                        </span>
                      ))}
                    </div>
                    <div className="mt-4 flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (slide.id === 'timings') onPane('live');
                          else if (slide.id === 'scholarships') onPane('courses');
                          else onPane('admissions');
                        }}
                        className="inline-flex h-11 items-center gap-1.5 rounded-full bg-gradient-to-r from-[#6d28d9] to-[#a855f7] px-5 text-[12.5px] font-black text-white shadow-[0_12px_24px_-14px_rgba(109,40,217,0.8)] transition hover:-translate-y-0.5"
                      >
                        {te ? slide.ctaTe : slide.cta} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button type="button" onClick={() => onPane('admissions')} className="hidden h-11 items-center gap-1 px-2 text-[12px] font-bold text-[#6d28d9] sm:inline-flex">
                        {te ? 'ప్రవేశాలు చూడండి' : 'View admissions'} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="relative order-first md:order-none">
                    <div className="relative order-first h-32 overflow-hidden rounded-[1.5rem] shadow-[0_24px_50px_-30px_rgba(46,16,101,0.7)] ring-1 ring-white/70 sm:h-56 md:order-none md:h-64">
                      <SafeImage src={promoImage(slide.image)} alt="" category="classes" className="h-full w-full object-cover" sizes="(max-width: 768px) 100vw, 520px" />
                      <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#2e1065]/30 via-transparent to-transparent" />
                    </div>
                    <div className="absolute -bottom-4 left-3 rounded-2xl bg-white/95 px-3 py-2 shadow-[0_12px_30px_-18px_rgba(15,23,42,0.6)] ring-1 ring-violet-100 backdrop-blur">
                      <p className="text-[11px] font-black text-[#2e1065]">{te ? 'ప్రవేశాలు ప్రారంభం' : 'Admissions open'}</p>
                      <p className="text-[9.5px] font-semibold text-slate-500">{te ? 'కొత్త బ్యాచ్లు · 2026' : 'New batches · 2026'}</p>
                    </div>
                    <div className="absolute -right-1 top-3 hidden rounded-full bg-white/95 px-3 py-1.5 text-[10px] font-black text-emerald-700 shadow-md ring-1 ring-emerald-100 sm:inline-flex">
                      ● {te ? 'ధృవీకరించబడినవి' : 'Verified institutes'}
                    </div>
                  </div>
                </div>

                <div className="absolute inset-x-4 bottom-3 z-10 flex items-center justify-between sm:inset-x-7">
                  <div className="flex items-center gap-1.5">
                    {HERO_SLIDES.map((item, index) => (
                      <button
                        key={item.id}
                        type="button"
                        aria-label={`Slide ${index + 1}`}
                        aria-pressed={index === heroSlide}
                        onClick={() => setHeroSlide(index)}
                        className={`h-1.5 rounded-full transition-all ${index === heroSlide ? 'w-6 bg-[#6d28d9]' : 'w-1.5 bg-violet-300'}`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button type="button" aria-label="Previous slide" onClick={() => setHeroSlide((index) => (index - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)} className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-violet-200 bg-white/90 text-[15px] font-bold text-[#6d28d9] shadow-sm">
                      ‹
                    </button>
                    <button type="button" aria-label="Next slide" onClick={() => setHeroSlide((index) => (index + 1) % HERO_SLIDES.length)} className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-violet-200 bg-white/90 text-[15px] font-bold text-[#6d28d9] shadow-sm">
                      ›
                    </button>
                  </div>
                </div>
              </section>
            );
          })()}
          <div className="no-scrollbar -mx-0.5 flex snap-x gap-2.5 overflow-x-auto px-0.5 pb-1">
            {PROMOS.map((promo) => (
              <button
                key={promo.id}
                type="button"
                onClick={() => {
                  if (promo.id === 'admissions') onPane('admissions');
                  else if (promo.id === 'timings') onPane('live');
                  else {
                    onSelectTaxonomy(promo.id, CLASS_TAXONOMY_ALL);
                    onPane('courses');
                  }
                }}
                className="group relative h-[250px] w-[220px] shrink-0 snap-start overflow-hidden rounded-2xl text-left shadow-[0_18px_36px_-22px_rgba(15,23,42,0.7)] sm:h-[280px] sm:w-[240px]"
              >
                <SafeImage
                  src={promoImage(promo.image)}
                  alt=""
                  category="classes"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                  sizes="(max-width: 640px) 220px, 240px"
                />
                <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/10" />
                <span className="absolute left-3 top-3 z-10 inline-flex items-center rounded-full bg-white/95 px-2.5 py-1 text-[9px] font-black uppercase tracking-wide text-slate-900 shadow-sm">
                  {te ? promo.badgeTe : promo.badge}
                </span>
                <span className="absolute inset-x-3 bottom-3 z-10 block">
                  <span className="block text-[21px] font-black leading-[1.02] tracking-tight text-white drop-shadow">
                    {te ? promo.titleTe : promo.title}
                  </span>
                  <span className="mt-1 block text-[11.5px] font-semibold text-white/85">{te ? promo.subTe : promo.sub}</span>
                  <span className="mt-2 inline-flex items-center gap-1 text-[10.5px] font-extrabold text-white">
                    {te ? 'అన్వేషించండి' : 'Explore'} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </span>
              </button>
            ))}
          </div>

          <section className="relative overflow-hidden rounded-3xl border border-rose-100 bg-gradient-to-br from-white via-[#fffaf9] to-[#fff1f2] p-4 shadow-[0_18px_40px_-30px_rgba(244,63,94,0.4)] sm:p-5">
            <div className="mb-3 flex items-end justify-between gap-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-[0.14em] text-rose-500">{te ? 'అకాడమిక్ ప్రవేశాలు 2026' : 'Academic Admissions 2026'}</span>
                <h2 className="mt-0.5 text-[20px] font-black tracking-tight text-[#111827] sm:text-[23px]">{te ? 'మీ మార్గాన్ని ఎంచుకోండి' : 'Choose your admission path'}</h2>
              </div>
              <button type="button" onClick={() => onPane('admissions')} className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-200 bg-white px-3 py-1.5 text-[11px] font-bold text-rose-600">
                {te ? 'అన్ని చూడండి' : 'View all'} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-x-2 gap-y-3 sm:grid-cols-6">
              {[
                { id: 'School', label: 'School', labelTe: 'స్కూల్', image: 'photo-1503676260728-1c00da094a0b' },
                { id: 'Inter', label: 'Inter', labelTe: 'ఇంటర్', image: 'photo-1523240795612-9a054b0db644' },
                { id: 'Degree', label: 'Degree', labelTe: 'డిగ్రీ', image: 'photo-1541339907198-e08756dedf3f' },
                { id: 'Engineering', label: 'Engineering', labelTe: 'ఇంజినీరింగ్', image: 'photo-1581091226825-a6a2a5aee158' },
                { id: 'Medical', label: 'Medical', labelTe: 'మెడికల్', image: 'photo-1576091160399-112ba8d25d1d' },
                { id: 'Law', label: 'Law', labelTe: 'లా', image: 'photo-1589829545856-d10d557cf95f' },
                { id: 'MBA', label: 'MBA', labelTe: 'MBA', image: 'photo-1556761175-b413da4baf72' },
                { id: 'PG', label: 'PG', labelTe: 'PG', image: 'photo-1497366811353-6870744d04b2' },
                { id: 'PhD', label: 'PhD', labelTe: 'PhD', image: 'photo-1532094349884-543bc11b234d' },
                { id: 'Diploma', label: 'Diploma', labelTe: 'డిప్లొమా', image: 'photo-1581091226825-a6a2a5aee158' },
                { id: 'Entrance Exams', label: 'Entrance', labelTe: 'ప్రవేశ పరీక్షలు', image: 'photo-1434030216411-0b793f4b4173' },
                { id: 'all', label: 'All Courses', labelTe: 'అన్ని కోర్సులు', image: 'photo-1523050854058-8df90110c9f1' },
              ].map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => {
                    if (card.id === 'all') onPane('courses');
                    else { onAdmissionSection?.(card.id); onPane('admissions'); }
                  }}
                  className="group flex min-w-0 flex-col items-center gap-1.5"
                >
                  <span className="block aspect-square w-full max-w-[5.5rem] overflow-hidden rounded-2xl bg-white ring-1 ring-rose-100 transition group-hover:-translate-y-0.5 group-hover:shadow-[0_12px_24px_-16px_rgba(244,63,94,0.5)]">
                    <SafeImage
                      src={promoImage(card.image)}
                      alt=""
                      category="classes"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      sizes="(max-width: 640px) 30vw, 96px"
                    />
                  </span>
                  <span className="block w-full truncate text-center text-[11px] font-extrabold text-slate-700 group-hover:text-rose-600">
                    {te ? card.labelTe : card.label}
                  </span>
                </button>
              ))}
            </div>
          </section>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {SHELVES.map((shelf) => (
              <section key={shelf.title} className="rounded-2xl border border-slate-200 bg-white p-3 shadow-[0_10px_26px_-24px_rgba(15,23,42,0.5)]">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h3 className="text-[14px] font-black tracking-tight text-[#111827]">{te ? shelf.titleTe : shelf.title}</h3>
                  <button type="button" onClick={() => onPane('courses')} aria-label={te ? 'అన్ని కోర్సులు చూడండి' : 'View all courses'} className="rounded-full p-0.5 text-slate-400 transition hover:bg-violet-50 hover:text-violet-700">
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {shelf.ids.map((id) => {
                    const entry = classCategories.find((category) => category.id === id);
                    if (!entry) return null;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          onSelectTaxonomy(id, CLASS_TAXONOMY_ALL);
                          onPane('courses');
                        }}
                        className="group overflow-hidden rounded-xl border border-slate-100 bg-white text-left transition hover:-translate-y-0.5 hover:shadow-[0_10px_20px_-14px_rgba(76,29,149,0.45)]"
                      >
                        <span className="block aspect-[4/3] overflow-hidden bg-slate-100">
                          <SafeImage
                            src={promoImage(SHELF_IMAGES[id] || SHELF_IMAGES['class-academic'])}
                            alt=""
                            category="classes"
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                            sizes="(max-width: 640px) 45vw, 160px"
                          />
                        </span>
                        <span className="block truncate px-2 py-1.5 text-[11px] font-bold text-[#1e1b4b]">
                          <span aria-hidden="true">{entry.emoji} </span>
                          {te ? (SHELF_LABELS[id]?.te ?? entry.nameTe) : (SHELF_LABELS[id]?.en ?? entry.name)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </div>
      ) : null}

      {pane === 'live' ? (() => {
        const liveCourses = courses
          .filter((course) => course.batches.length > 0)
          .filter((course) => liveArea === 'All' || course.area === liveArea)
          .filter((course) => liveInstitute === 'All' || course.provider === liveInstitute)
          .filter((course) => liveFaculty === 'All' || course.faculty.name === liveFaculty)
          .sort((a, b) => liveSort === 'nearest'
            ? (a.distanceKm ?? 999) - (b.distanceKm ?? 999)
            : (b.rating ?? 0) - (a.rating ?? 0));
        const areas = [...new Set(courses.map((course) => course.area).filter(Boolean))].sort();
        const institutes = [...new Set(courses.map((course) => course.provider).filter(Boolean))].sort();
        const faculties = [...new Set(courses.map((course) => course.faculty.name).filter(Boolean))].sort();
        const sections = [
          { key: 'sports', title: 'Sports Classes', titleTe: 'క్రీడా తరగతులు', subtitle: 'Play · Learn · Grow', subtitleTe: 'ఆడండి · నేర్చుకోండి · ఎదగండి', emoji: '⭐', match: /sport|fitness|yoga|swim|dance/i },
          { key: 'motivational', title: 'Motivational Classes', titleTe: 'ప్రేరణాత్మక తరగతులు', subtitle: 'Be Inspired · Achieve More', subtitleTe: 'స్ఫూర్తి పొందండి · ఎక్కువ సాధించండి', emoji: '🏆', match: /motivat|community|life|leadership|personality/i },
        ];
        const used = new Set(liveCourses.filter((course) => sections.some((section) => section.match.test(`${course.title} ${course.category}`))).map((course) => course.id));
        const groups: Array<{ key: string; title: string; titleTe: string; subtitle: string; subtitleTe: string; emoji: string; match: RegExp | null; items: CourseListing[] }> = [
          ...sections.map((section) => ({ ...section, items: liveCourses.filter((course) => section.match.test(`${course.title} ${course.category}`)) })),
          { key: 'all', title: 'All Classes', titleTe: 'అన్ని తరగతులు', subtitle: 'Explore all classes in one place', subtitleTe: 'అన్ని తరగతులు ఒకే చోట', emoji: '🎓', match: null, items: liveCourses.filter((course) => !used.has(course.id)) },
        ];
        const startJoin = (course: CourseListing) => {
          setJoinCourse(course);
          setLead({ first: '', last: '', email: '', phone: '' });
          setLeadError('');
        };
        return (
          <div className="space-y-3">
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
              <label className="inline-flex h-11 shrink-0 items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 text-[11px] font-bold text-slate-600">
                <MapPin className="h-3.5 w-3.5 text-violet-600" aria-hidden="true" />
                <select value={liveArea} onChange={(event) => setLiveArea(event.target.value)} aria-label="Area" className="max-w-[7rem] appearance-none bg-transparent font-extrabold text-slate-800 outline-none">
                  <option value="All">{te ? 'అన్ని ప్రాంతాలు' : 'All Areas'}</option>
                  {areas.map((area) => <option key={area} value={area}>{area}</option>)}
                </select>
              </label>
              <label className="inline-flex h-11 shrink-0 items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 text-[11px] font-bold text-slate-600">
                <GraduationCap className="h-3.5 w-3.5 text-violet-600" aria-hidden="true" />
                <select value={liveInstitute} onChange={(event) => setLiveInstitute(event.target.value)} aria-label="Institute" className="max-w-[8rem] appearance-none bg-transparent font-extrabold text-slate-800 outline-none">
                  <option value="All">{te ? 'అన్ని ఇన్‌స్టిట్యూట్స్' : 'All Institutes'}</option>
                  {institutes.map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
              </label>
              <label className="inline-flex h-11 shrink-0 items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 text-[11px] font-bold text-slate-600">
                <Users className="h-3.5 w-3.5 text-violet-600" aria-hidden="true" />
                <select value={liveFaculty} onChange={(event) => setLiveFaculty(event.target.value)} aria-label="Faculty" className="max-w-[8rem] appearance-none bg-transparent font-extrabold text-slate-800 outline-none">
                  <option value="All">{te ? 'అందరు ఫ్యాకల్టీ' : 'All Faculties'}</option>
                  {faculties.map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
              </label>
              <label className="inline-flex h-11 shrink-0 items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 text-[11px] font-bold text-slate-600">
                <ArrowUpDown className="h-3.5 w-3.5 text-violet-600" aria-hidden="true" />
                <select value={liveSort} onChange={(event) => setLiveSort(event.target.value as 'recent' | 'nearest')} aria-label="Sort by" className="appearance-none bg-transparent font-extrabold text-slate-800 outline-none">
                  <option value="recent">{te ? 'రేటింగ్' : 'Top rated'}</option>
                  <option value="nearest">{te ? 'సమీపంలో' : 'Nearest'}</option>
                </select>
              </label>
            </div>

            {groups.map((group) => group.items.length === 0 ? null : (
              <section key={group.key}>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[20px]" aria-hidden="true">{group.emoji}</span>
                    <div>
                      <h2 className="text-[16px] font-black tracking-tight text-[#111827]">{te ? group.titleTe : group.title}</h2>
                      <p className="text-[10px] font-semibold text-slate-500">{te ? group.subtitleTe : group.subtitle}</p>
                    </div>
                  </div>
                  <button type="button" onClick={() => onPane('courses')} className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[#6d28d9]">
                    {te ? 'అన్ని చూడండి' : 'View all'} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
                <div className="space-y-2">
                  {group.items.map((course) => (
                    <article key={course.id} className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-[0_10px_24px_-22px_rgba(15,23,42,0.5)]">
                      <SafeImage src={course.image} alt="" category="classes" className="h-24 w-24 shrink-0 rounded-xl object-cover" sizes="96px" />
                      <div className="flex min-w-0 flex-1 flex-col">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="line-clamp-2 text-[13px] font-black leading-tight text-[#1e1b4b]">{course.title}</h3>
                          <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-black text-emerald-700">{course.batches.length} {te ? 'బ్యాచ్' : 'Batch'}</span>
                        </div>
                        <p className="truncate text-[10.5px] font-semibold text-slate-500">{course.provider} · {course.area}</p>
                        <p className="mt-1 inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-700">
                          <CalendarDays className="h-3 w-3" aria-hidden="true" />
                          {te ? 'ఈ రోజు' : 'Today'} · {course.batches[0]?.label || course.startDate}
                        </p>
                        <div className="mt-auto flex items-center justify-between pt-1.5">
                          <button type="button" onClick={() => onOpen(course)} className="text-[10px] font-bold text-[#6d28d9]">{te ? 'వివరాలు' : 'View details'}</button>
                          <button type="button" onClick={() => startJoin(course)} className="rounded-full bg-[#7c3aed] px-3 py-1.5 text-[10.5px] font-black text-white">
                            {te ? 'చేరండి' : 'Join Now'}
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            ))}

            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#f3e8ff] via-[#ede9fe] to-[#e0f2fe] p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[15px] font-black text-[#3b0764]">{te ? 'మీ నేర్చుకునే ప్రయాణాన్ని ప్లాన్ చేయండి' : 'Plan Your Learning Journey'}</p>
                  <p className="text-[11px] font-semibold text-slate-500">{te ? 'సరైన సమయంలో సరైన క్లాసులు' : 'Find the best classes, at the right time!'}</p>
                </div>
                <button type="button" onClick={() => onPane('courses')} className="shrink-0 rounded-full bg-[#6d28d9] px-4 py-2 text-[11px] font-black text-white">
                  {te ? 'మరింత చూడండి' : 'Explore More'}
                </button>
              </div>
            </div>
          </div>
        );
      })() : pane === 'admissions' ? (
        <div data-testid="classes-style5-admissions" className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <button type="button" onClick={() => onPane('home')} className="text-[12px] font-bold text-[#6d28d9]">← {te ? 'అన్ని కోర్సులు' : 'All courses'}</button>
            <span className="text-[11px] font-semibold text-slate-500">{te ? 'ప్రవేశాలు' : 'Admissions'}</span>
          </div>
          {admissionsView ?? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {classCategories.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => {
                    onSelectTaxonomy(entry.id, CLASS_TAXONOMY_ALL);
                    onPane('courses');
                  }}
                  className="flex items-center gap-3 rounded-2xl border border-violet-100 bg-white px-4 py-3 text-left shadow-[0_8px_20px_-18px_rgba(76,29,149,0.35)]"
                >
                  <span className="text-[20px]" aria-hidden="true">{entry.emoji}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-extrabold text-[#1e1b4b]">{te ? entry.nameTe : entry.name}</span>
                    <span className="block text-[11px] text-slate-500">{te ? 'కోర్సులు చూడండి' : 'Browse courses'}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-violet-500" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
        </div>
      ) : pane === 'timings' ? (
        <div data-testid="classes-style5-timings" className="space-y-2">
          <button type="button" onClick={() => onPane('home')} className="text-[12px] font-bold text-[#6d28d9]">← {te ? 'అన్ని కోర్సులు' : 'All courses'}</button>
          {timingsView ?? <p className="rounded-2xl border border-dashed border-violet-200 bg-white p-6 text-center text-[12px] text-slate-500">No batches match the current filters.</p>}
        </div>
      ) : pane === 'profile' ? (
        <div data-testid="classes-style5-profile" className="rounded-2xl border border-slate-100 bg-white p-5">
          <h2 className="text-[20px] font-black text-[#111827]">{copy.profileTitle}</h2>
          <button type="button" onClick={onMyClasses} className="mt-3 inline-flex min-h-10 items-center rounded-xl bg-[#6d28d9] px-4 text-[13px] font-extrabold text-white">
            {copy.myClasses}
          </button>
        </div>
      ) : (
        <>
      <div className="flex items-end justify-between gap-2 pt-1">
        <h2 className="text-[20px] font-black tracking-tight text-[#111827]">{pane === 'wishlist' ? copy.wishlistTitle : pane === 'courses' ? copy.coursesChip : copy.featured}</h2>
        {pane === 'home' ? (
        <button type="button" onClick={() => { onViewAll?.(); onPane('courses'); }} className="inline-flex items-center gap-1 text-[13px] font-bold text-[#6d28d9]">
          {copy.all} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        ) : null}
      </div>

      {listingCourses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-violet-200 bg-white p-8 text-center">
          <p className="text-[13px] font-bold text-[#1e1b4b]">{pane === 'wishlist' ? copy.wishlistTitle : copy.emptyTitle}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">{pane === 'wishlist' ? copy.wishlistEmpty : copy.emptyText}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {listingCourses.map((course) => (
            <StyleFiveCard
              key={course.id}
              course={course}
              copy={copy}
              lang={lang}
              compared={comparedIds.includes(course.id)}
              onToggleCompare={() => setComparedIds((prev) => prev.includes(course.id) ? prev.filter((id) => id !== course.id) : [...prev, course.id])}
              onOpen={() => onOpen(course)}
              onEnroll={() => onEnroll(course)}
              onDemo={() => setDemoCourse(course)}
              onJoin={() => { setJoinCourse(course); setLead({ first: '', last: '', email: '', phone: '' }); setLeadError(''); }}
              onCall={() => { setCallCourse(course); setCopiedPhone(false); }}
              onLive={() => onPane('live')}
            />
          ))}
        </div>
      )}
        </>
      )}

      {voiceNote ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[80] flex justify-center px-4">
          <p role="status" className="rounded-full bg-slate-900/90 px-4 py-2 text-[11.5px] font-bold text-white shadow-lg backdrop-blur">
            {voiceNote}
          </p>
        </div>
      ) : null}

      {comparedIds.length > 0 ? (
        <div className="fixed inset-x-0 bottom-[66px] z-[70] flex justify-center px-3">
          <div className="flex items-center gap-2 rounded-full bg-slate-900 px-3 py-2 text-white shadow-xl">
            <span className="text-[11px] font-bold">{comparedIds.length} {te ? 'ఎంపిక' : 'selected'}</span>
            <button
              type="button"
              onClick={() => setCompareOpen(true)}
              disabled={comparedIds.length < 2}
              className="rounded-full bg-white px-3 py-1 text-[11px] font-black text-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {te ? 'పోల్చండి' : 'Compare'}
            </button>
            <button type="button" onClick={() => setComparedIds([])} className="text-[11px] font-bold text-white/70">×</button>
          </div>
        </div>
      ) : null}

      {compareOpen ? (
        <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/50 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Compare courses" onClick={() => setCompareOpen(false)}>
          <div className="max-h-[88vh] w-full max-w-4xl overflow-y-auto rounded-t-3xl bg-white p-4 sm:rounded-3xl" onClick={(event) => event.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[16px] font-black text-[#1e1b4b]">{te ? 'కోర్సులను పోల్చండి' : 'Compare courses'}</h2>
              <button type="button" onClick={() => setCompareOpen(false)} aria-label="Close compare" className="text-[20px] leading-none text-slate-400">×</button>
            </div>
            <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(Math.max(comparedIds.length, 1), 4)}, minmax(0, 1fr))` }}>
              {courses.filter((course) => comparedIds.includes(course.id)).map((course) => (
                <div key={course.id} className="flex flex-col overflow-hidden rounded-2xl border border-slate-200">
                  <SafeImage src={course.image} alt={course.title} category="classes" className="h-24 w-full object-cover" sizes="240px" />
                  <div className="flex flex-1 flex-col gap-1 p-2.5">
                    <p className="line-clamp-2 text-[12px] font-black text-[#1e1b4b]">{course.title}</p>
                    <p className="truncate text-[10px] font-semibold text-slate-500">{course.provider}</p>
                    <p className="text-[13px] font-black text-[#1e1b4b]">{course.free ? 'Free' : feeLabel(course.fee)}</p>
                    <p className="text-[10px] font-semibold text-slate-500">{course.mode} · {course.rating ?? '—'} ★ · {course.batches.length} batches</p>
                    <p className="text-[10px] text-slate-500">{copy.starts} {course.startDate}</p>
                    <button type="button" onClick={() => { setCompareOpen(false); setJoinCourse(course); setLead({ first: '', last: '', email: '', phone: '' }); setLeadError(''); }} className="mt-auto h-8 rounded-lg bg-[#6d28d9] text-[10.5px] font-black text-white">
                      {copy.contact}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {demoCourse ? (
        <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/50 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Free demo" onClick={() => setDemoCourse(null)}>
          <div className="w-full max-w-sm rounded-t-3xl bg-white p-5 sm:rounded-3xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[9.5px] font-black uppercase tracking-wide text-amber-600">{copy.demo}</p>
                <h2 className="mt-1 text-[16px] font-black text-[#1e1b4b]">{demoCourse.title}</h2>
                <p className="mt-0.5 text-[11px] font-semibold text-slate-500">{demoCourse.provider} · {demoCourse.area}</p>
              </div>
              <button type="button" onClick={() => setDemoCourse(null)} aria-label="Close demo" className="text-[20px] leading-none text-slate-400">×</button>
            </div>
            <div className="mt-3 rounded-xl bg-[#faf9ff] p-3 text-[11px] font-semibold text-slate-600">
              <p>{demoCourse.batches[0]?.label || 'Batch timing shared on call'}</p>
              <p className="mt-0.5">{copy.starts} {demoCourse.startDate}</p>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <a href={callHrefForPhone(demoCourse.providerPhone)} className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-slate-200 text-[11.5px] font-extrabold text-slate-700">
                <Phone className="h-3.5 w-3.5" aria-hidden="true" /> {copy.call}
              </a>
              <button
                type="button"
                onClick={() => { const selectedDemo = demoCourse; setDemoCourse(null); onEnroll(selectedDemo); }}
                className="inline-flex h-10 items-center justify-center rounded-xl bg-amber-400 text-[11.5px] font-extrabold text-slate-950"
              >
                {te ? 'డెమో కోరండి' : 'Request demo'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {joinCourse ? (
        <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/50 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Join class" onClick={() => setJoinCourse(null)}>
          <form
            className="w-full max-w-md rounded-t-3xl bg-white p-5 sm:rounded-3xl"
            onClick={(event) => event.stopPropagation()}
            onSubmit={(event) => {
              event.preventDefault();
              if (!lead.first.trim() || !lead.last.trim()) { setLeadError('First and last name are required.'); return; }
              if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email.trim())) { setLeadError('Enter a valid email address.'); return; }
              if (lead.phone.replace(/\D/g, '').length < 10) { setLeadError('Enter a valid phone number.'); return; }
              try {
                const key = 'bos_class_leads_v1';
                const list = JSON.parse(localStorage.getItem(key) || '[]');
                list.push({ ...lead, courseId: joinCourse.id, courseTitle: joinCourse.title, provider: joinCourse.provider, createdAt: new Date().toISOString() });
                localStorage.setItem(key, JSON.stringify(list));
              } catch { /* best effort */ }
              const course = joinCourse;
              setJoinCourse(null);
              onEnroll(course);
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[9.5px] font-black uppercase tracking-wide text-[#6d28d9]">{te ? 'చేరడం' : 'Join class'}</p>
                <h2 className="mt-1 text-[16px] font-black text-[#1e1b4b]">{joinCourse.title}</h2>
                <p className="mt-0.5 text-[11px] font-semibold text-slate-500">{joinCourse.provider}</p>
              </div>
              <button type="button" onClick={() => setJoinCourse(null)} aria-label="Close join" className="text-[20px] leading-none text-slate-400">×</button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="mb-1 block text-[11px] font-extrabold text-slate-700">{te ? 'మొదటి పేరు' : 'First Name'} <span className="text-rose-500">*</span></span>
                <input value={lead.first} onChange={(event) => setLead({ ...lead, first: event.target.value })} required autoComplete="given-name" className="h-10 w-full rounded-xl border border-slate-200 px-3 text-[12px] outline-none focus:border-violet-400" />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-extrabold text-slate-700">{te ? 'చివరి పేరు' : 'Last Name'} <span className="text-rose-500">*</span></span>
                <input value={lead.last} onChange={(event) => setLead({ ...lead, last: event.target.value })} required autoComplete="family-name" className="h-10 w-full rounded-xl border border-slate-200 px-3 text-[12px] outline-none focus:border-violet-400" />
              </label>
            </div>
            <label className="mt-2.5 block">
              <span className="mb-1 block text-[11px] font-extrabold text-slate-700">{te ? 'ఇమెయిల్' : 'Email Address'} <span className="text-rose-500">*</span></span>
              <input type="email" value={lead.email} onChange={(event) => setLead({ ...lead, email: event.target.value })} required autoComplete="email" placeholder="you@example.com" className="h-10 w-full rounded-xl border border-slate-200 px-3 text-[12px] outline-none focus:border-violet-400" />
            </label>
            <label className="mt-2.5 block">
              <span className="mb-1 block text-[11px] font-extrabold text-slate-700">{te ? 'ఫోన్' : 'Phone'} <span className="text-rose-500">*</span></span>
              <input type="tel" value={lead.phone} onChange={(event) => setLead({ ...lead, phone: event.target.value })} required autoComplete="tel" placeholder={te ? 'మీ ఫోన్ నంబర్' : 'Your phone number'} className="h-10 w-full rounded-xl border border-slate-200 px-3 text-[12px] outline-none focus:border-violet-400" />
            </label>
            {leadError ? <p className="mt-2 text-[11px] font-bold text-rose-600">{leadError}</p> : null}
            <button type="submit" className="mt-3 h-11 w-full rounded-xl bg-gradient-to-r from-[#6d28d9] to-[#a855f7] text-[12.5px] font-black text-white">
              {te ? 'సమర్పించి చేరండి' : 'Submit & Join'}
            </button>
          </form>
        </div>
      ) : null}

      {callCourse ? (() => {
        const raw = String(callCourse.providerPhone || BOS_CONTACT_PHONE).replace(/\D/g, '');
        const display = raw.length === 10 ? `+91 ${raw.slice(0, 5)} ${raw.slice(5)}` : `+${raw}`;
        return (
          <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/50 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Call owner" onClick={() => setCallCourse(null)}>
            <div className="w-full max-w-sm rounded-t-3xl bg-white p-5 sm:rounded-3xl" onClick={(event) => event.stopPropagation()}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[9.5px] font-black uppercase tracking-wide text-[#2563eb]">{copy.call}</p>
                  <h2 className="mt-1 text-[16px] font-black text-[#1e1b4b]">{callCourse.provider}</h2>
                  <p className="mt-0.5 text-[11px] font-semibold text-slate-500">{callCourse.title}</p>
                </div>
                <button type="button" onClick={() => setCallCourse(null)} aria-label="Close call" className="text-[20px] leading-none text-slate-400">×</button>
              </div>
              <p className="mt-4 rounded-2xl bg-[#eff6ff] px-4 py-3 text-center text-[22px] font-black tracking-tight text-[#1e3a8a]">{display}</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <a href={raw.length === 10 ? `tel:+91${raw}` : `tel:+${raw}`} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#2563eb] text-[12px] font-extrabold text-white">
                  <Phone className="h-4 w-4" aria-hidden="true" /> {te ? 'కాల్ చేయండి' : 'Call now'}
                </a>
                <button
                  type="button"
                  onClick={async () => {
                    try { await navigator.clipboard.writeText(display); setCopiedPhone(true); } catch { setCopiedPhone(false); }
                  }}
                  className="inline-flex h-11 items-center justify-center rounded-xl border border-slate-200 text-[12px] font-extrabold text-slate-700"
                >
                  {copiedPhone ? (te ? 'కాపీ అయింది' : 'Copied') : (te ? 'నంబర్ కాపీ' : 'Copy number')}
                </button>
              </div>
            </div>
          </div>
        );
      })() : null}

      <nav data-testid="classes-style5-nav" aria-label="Classes sections" className="sticky bottom-0 z-10 -mx-3 mt-3 border-t border-slate-100 bg-white/95 px-2 py-1.5 backdrop-blur sm:-mx-5">
        <div className="grid grid-cols-5 gap-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pane === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                aria-label={item.label}
                onClick={() => {
                  if (item.id === 'home') goHome();
                  else if (item.id === 'courses') { onViewAll?.(); onPane('courses'); }
                  else if (item.id === 'admissions') { onPane('admissions'); }
                  else onPane(item.id);
                }}
                className={`flex min-w-0 flex-col items-center gap-0.5 rounded-xl px-0.5 py-1.5 text-[9.5px] font-bold leading-tight ${active ? 'text-[#6d28d9]' : 'text-slate-500'}`}
              >
                <Icon className={`h-4 w-4 ${active && item.id === 'wishlist' ? 'fill-[#6d28d9]' : ''}`} aria-hidden="true" />
                <span className="truncate">{item.label}</span>
                {active ? <span className="h-0.5 w-6 rounded-full bg-[#6d28d9]" /> : null}
              </button>
            );
          })}
        </div>
      </nav>
    </section>
  );
}

export default ClassesStyleFive;
