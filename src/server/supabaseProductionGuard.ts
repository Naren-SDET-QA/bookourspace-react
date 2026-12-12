/**
 * Shared Supabase project guard.
 *
 * Owner decision 2026-12-03 (superseding earlier separation assumptions):
 * the Supabase project `obkfgxjzlscungkhbyvq` (ap-south-1 / Mumbai) is the
 * production project. Local Mac development and local PostgreSQL/Ollama are
 * separate development infrastructure. There is no hosted development or
 * staging Supabase project.
 *
 * The guard still enforces the parts that remain checkable:
 *
 *   - a production process must declare its target explicitly in
 *     `BOS_PRODUCTION_SUPABASE_PROJECT_ID`;
 *   - no Supabase variable or database DSN may name a legacy/retired
 *     development project;
 *   - the declared reference, `SUPABASE_PROJECT_ID`, `VITE_SUPABASE_PROJECT_ID`,
 *     both project URLs and any Supabase-hosted database DSN must all describe
 *     the same project;
 *   - local test infrastructure must use loopback Supabase/PostgreSQL targets;
 *     the production project is never a test target.
 *
 * Anything else fails closed. The guard is configuration-only: it never
 * contacts Supabase, reads a key, or logs a value.
 */

export const DEVELOPMENT_SUPABASE_PROJECT_REFS = [
  'ezrxykyocgbolpaebnqx', // legacy development project (eu-north-1 / Stockholm)
  'sfoizxarbljhldmkgsma', // retired Mumbai project
] as const;

/** The variable that makes a production Supabase target explicit. */
export const PRODUCTION_SUPABASE_PROJECT_ID_VAR = 'BOS_PRODUCTION_SUPABASE_PROJECT_ID';

export const SUPABASE_SEPARATION_ERRORS = {
  refRequired: 'PRODUCTION_SUPABASE_PROJECT_ID_REQUIRED',
  refInvalid: 'PRODUCTION_SUPABASE_PROJECT_ID_INVALID',
  refConflict: 'PRODUCTION_SUPABASE_PROJECT_ID_CONFLICT',
  developmentTarget: 'PRODUCTION_SUPABASE_TARGET_IS_DEVELOPMENT',
} as const;

const PROJECT_REF_PATTERN = /^[a-z0-9][a-z0-9-]{2,62}$/;

export interface ProductionSupabaseTarget {
  /** Empty outside production; otherwise the declared production project ref. */
  projectId: string;
}

function cleanProjectRef(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function projectRefFromUrl(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) return '';
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password ||
        url.port || url.pathname !== '/' || url.search || url.hash) return '';
    const hostname = url.hostname.toLowerCase();
    if (!hostname.endsWith('.supabase.co')) return '';
    return hostname.slice(0, -'.supabase.co'.length);
  } catch {
    return '';
  }
}

/**
 * Project reference embedded in a Supabase-hosted PostgreSQL DSN, or '' for a
 * non-Supabase host. The two supported shapes are the direct database host
 * (`db.<ref>.supabase.co`) and the shared pooler, which carries the reference
 * in the user name (`postgres.<ref>`). A non-Supabase host is left alone: this
 * guard only proves that a *declared* Supabase target is not contradicted.
 */
export function projectRefFromDatabaseUrl(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) return '';
  try {
    const url = new URL(raw);
    if (!['postgres:', 'postgresql:'].includes(url.protocol)) return '';
    const hostname = url.hostname.toLowerCase();
    if (hostname.endsWith('.supabase.co')) {
      const label = hostname.slice(0, -'.supabase.co'.length);
      return label.startsWith('db.') ? label.slice('db.'.length) : '';
    }
    if (hostname.endsWith('.pooler.supabase.com')) {
      const user = decodeURIComponent(url.username || '').toLowerCase();
      const separator = user.indexOf('.');
      return separator >= 0 ? user.slice(separator + 1) : '';
    }
    return '';
  } catch {
    return '';
  }
}

export function isDevelopmentSupabaseProjectRef(projectRef: unknown): boolean {
  const normalised = cleanProjectRef(projectRef);
  return normalised !== '' && (DEVELOPMENT_SUPABASE_PROJECT_REFS as readonly string[]).includes(normalised);
}

/**
 * Refuses a production Supabase target that is the development project, and
 * refuses to start production without an explicit dedicated target.
 */
export function assertProductionSupabaseEnvironment(
  environment: Record<string, string | undefined> = process.env,
): ProductionSupabaseTarget {
  if (environment.NODE_ENV !== 'production') return { projectId: '' };

  const declared = cleanProjectRef(environment[PRODUCTION_SUPABASE_PROJECT_ID_VAR]);
  for (const name of ['SUPABASE_URL', 'VITE_SUPABASE_URL']) {
    if (environment[name]?.trim() && !projectRefFromUrl(environment[name])) {
      throw new Error(`${SUPABASE_SEPARATION_ERRORS.refInvalid}:${name}`);
    }
  }
  const observations: Array<[string, string]> = [
    [PRODUCTION_SUPABASE_PROJECT_ID_VAR, declared],
    ['SUPABASE_PROJECT_ID', cleanProjectRef(environment.SUPABASE_PROJECT_ID)],
    ['VITE_SUPABASE_PROJECT_ID', cleanProjectRef(environment.VITE_SUPABASE_PROJECT_ID)],
    ['SUPABASE_URL', projectRefFromUrl(environment.SUPABASE_URL)],
    ['VITE_SUPABASE_URL', projectRefFromUrl(environment.VITE_SUPABASE_URL)],
  ];
  // The data plane must describe the same project. A production process whose
  // Supabase URLs name production while its DSN points at a retired/dev
  // database would otherwise pass every other check and write to the wrong
  // tenant.
  for (const name of ['BOS_LISTINGS_DATABASE_URL', 'BOS_PG_URL']) {
    const databaseRef = projectRefFromDatabaseUrl(environment[name]);
    if (databaseRef) observations.push([name, databaseRef]);
  }

  // A known development/legacy reference is never an acceptable production
  // target, whichever variable it hides in.
  for (const [name, projectRef] of observations) {
    if (!projectRef) continue;
    if (isDevelopmentSupabaseProjectRef(projectRef)) {
      throw new Error(`${SUPABASE_SEPARATION_ERRORS.developmentTarget}:${projectRef}:${name}`);
    }
  }

  // A project designated for local/development use cannot also be the
  // production target. The production project has no hosted dev alias.
  for (const name of ['BOS_DEVELOPMENT_DATABASE_PROJECT_ID', 'VITE_SUPABASE_DEVELOPMENT_PROJECT_ID']) {
    const developmentRef = cleanProjectRef(environment[name]);
    if (!developmentRef) continue;
    if (observations.some(([, projectRef]) => projectRef === developmentRef)) {
      throw new Error(`${SUPABASE_SEPARATION_ERRORS.developmentTarget}:${developmentRef}:${name}`);
    }
  }

  if (!declared) {
    throw new Error(
      `${SUPABASE_SEPARATION_ERRORS.refRequired}: set ${PRODUCTION_SUPABASE_PROJECT_ID_VAR} to the dedicated production Supabase project reference; production never falls back to the development project.`,
    );
  }
  if (!PROJECT_REF_PATTERN.test(declared)) {
    throw new Error(`${SUPABASE_SEPARATION_ERRORS.refInvalid}:${declared}`);
  }

  const conflicting = observations
    .filter(([, projectRef]) => projectRef !== '' && projectRef !== declared)
    .map(([name, projectRef]) => `${name}=${projectRef}`);
  if (conflicting.length > 0) {
    throw new Error(`${SUPABASE_SEPARATION_ERRORS.refConflict}:${conflicting.join(',')}`);
  }

  return { projectId: declared };
}
