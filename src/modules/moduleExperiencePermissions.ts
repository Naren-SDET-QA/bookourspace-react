import type { ModuleFlagRow } from '../server/moduleGate';
import type { BusinessModuleId } from './businessModuleMap';
import { businessModuleById } from './businessModuleMap';

export type CustomerModulePreference = {
  enabled?: unknown;
};

export type EffectiveCustomerModule = {
  moduleKey: string;
  globallyEnabled: boolean;
  customerAllowed: boolean;
  visible: boolean;
};

/**
 * Customer visibility is an intersection, never an elevation:
 * platform flags are authoritative and a user preference can only hide a
 * module. Unknown/malformed data fails closed.
 */
export function resolveCustomerModuleVisibility(
  flags: readonly ModuleFlagRow[] | null | undefined,
  preferences: Record<string, CustomerModulePreference | undefined> | null | undefined,
  moduleKey: string,
): EffectiveCustomerModule {
  const row = Array.isArray(flags) ? flags.find((item) => item?.module_key === moduleKey) : undefined;
  const globallyEnabled = row?.is_enabled === true;
  const preference = preferences?.[moduleKey];
  const customerAllowed = preference === undefined || preference.enabled !== false;
  return { moduleKey, globallyEnabled, customerAllowed, visible: globallyEnabled && customerAllowed };
}

/** Provider access is an allow-list decision derived from approved business scope. */
export function isProviderModuleAssigned(
  assignedModules: readonly string[] | null | undefined,
  requestedModule: string,
): requestedModule is BusinessModuleId {
  const module = businessModuleById(requestedModule);
  if (!module || !Array.isArray(assignedModules)) return false;
  return assignedModules.includes(module.id);
}

/** A provider can never mutate its own category entitlement. */
export function canAssignProviderModule(actorIsSuperAdmin: boolean, targetUserId: string, actorUserId: string): boolean {
  return actorIsSuperAdmin === true && Boolean(targetUserId) && Boolean(actorUserId);
}
