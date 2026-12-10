import { classCategories } from '../../data/moduleCategories';
import { CLASS_TAXONOMY_ALL } from '../../lib/classTaxonomyFilter';

interface ClassesTaxonomyRailProps {
  categoryId: string;
  subcategory: string;
  onSelect: (categoryId: string, subcategory: string) => void;
  className?: string;
  flush?: boolean;
}

const pillSelected =
  'bg-[#6D28D9] text-white border-[#6D28D9] font-extrabold shadow-[0_4px_12px_rgba(109,40,217,0.35)]';
const pillIdle =
  'bg-white text-slate-700 border-slate-200/90 hover:border-[#6D28D9] hover:text-[#5B21B6] dark:bg-[#17133A]/90 dark:text-slate-200 dark:border-indigo-500/30';

function railLanguage(): 'en' | 'te' | 'hi' {
  try {
    const lang = window.localStorage.getItem('bos_language');
    if (lang === 'te' || lang === 'hi') return lang;
  } catch {
    /* ignore */
  }
  return 'en';
}

function categoryLabel(category: (typeof classCategories)[number], lang: 'en' | 'te' | 'hi') {
  if (lang === 'te') return category.nameTe;
  if (lang === 'hi') return category.nameHi;
  return category.name;
}

export function ClassesTaxonomyRail({ categoryId, subcategory, onSelect, className = '', flush = false }: ClassesTaxonomyRailProps) {
  const selected = classCategories.find((entry) => entry.id === categoryId) ?? null;
  const categoryIsAll = !categoryId || categoryId === CLASS_TAXONOMY_ALL;
  const lang = railLanguage();
  const allCoursesLabel = lang === 'te' ? 'అన్ని కోర్సులు' : lang === 'hi' ? 'सभी कोर्स' : 'All Courses';
  const allLabel = lang === 'te' ? 'అన్ని' : lang === 'hi' ? 'सभी' : 'All';

  return (
    <div data-testid="classes-taxonomy-rail" className={`${flush ? '' : 'border-t border-[#ece8fb] bg-white/95'} ${className}`.trim()}>
      <div className={flush ? '' : 'mx-auto max-w-6xl px-3 py-1.5 sm:px-5 xl:max-w-7xl'}>
        <div
          className="no-scrollbar flex items-center gap-2 overflow-x-auto scroll-smooth py-1"
          role="tablist"
          aria-label="Course categories"
        >
          <button
            type="button"
            role="tab"
            aria-selected={categoryIsAll}
            aria-label="All Courses"
            onClick={() => onSelect(CLASS_TAXONOMY_ALL, CLASS_TAXONOMY_ALL)}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-extrabold whitespace-nowrap transition ${
              categoryIsAll ? pillSelected : pillIdle
            }`}
          >
            {allCoursesLabel}
          </button>
          {classCategories.map((category) => {
            const active = categoryId === category.id;
            const name = categoryLabel(category, lang);
            return (
              <button
                key={category.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`${category.name} courses`}
                onClick={() => onSelect(active ? CLASS_TAXONOMY_ALL : category.id, CLASS_TAXONOMY_ALL)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold whitespace-nowrap transition ${
                  active ? pillSelected : pillIdle
                }`}
              >
                <span className="text-xs leading-none" aria-hidden="true">{category.emoji}</span>
                <span>{name}</span>
              </button>
            );
          })}
        </div>

        {selected ? (
          <div
            className="no-scrollbar mt-1 flex items-center gap-1.5 overflow-x-auto scroll-smooth py-1"
            role="tablist"
            aria-label={`${selected.name} subcategories`}
          >
            <button
              type="button"
              role="tab"
              aria-selected={!subcategory || subcategory === CLASS_TAXONOMY_ALL}
              onClick={() => onSelect(selected.id, CLASS_TAXONOMY_ALL)}
              className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-black whitespace-nowrap transition ${
                !subcategory || subcategory === CLASS_TAXONOMY_ALL
                  ? 'border-[#4338CA] bg-[#4338CA] text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-[#4338CA]'
              }`}
            >
              {allLabel}
            </button>
            {selected.subcategories.map((item) => {
              const active = subcategory === item.en;
              const name = lang === 'te' ? item.te : lang === 'hi' ? item.hi : item.en;
              return (
                <button
                  key={item.en}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSelect(selected.id, active ? CLASS_TAXONOMY_ALL : item.en)}
                  className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition ${
                    active
                      ? 'border-[#4338CA] bg-[#4338CA] text-white font-black'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-[#4338CA] hover:text-[#0F172A]'
                  }`}
                >
                  {name}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}
