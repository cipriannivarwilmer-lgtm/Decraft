import type { DecraftPlanTier } from './decraftEngine';

export const NAME_MAX_LENGTH = 80;
export const EMAIL_MAX_LENGTH = 160;
export const PROVIDER_MAX_LENGTH = 40;
export const MIN_AGE = 15;
export const MAX_AGE = 120;

export const ONBOARDING_PROFILE_STORAGE_KEY = 'decraft_onboarding_profile_v1';

export type OnboardingStep = 1 | 2 | 3;

export type AuthMethod = 'google' | 'apple' | 'microsoft' | 'email';

export interface OnboardingProfile {
  uid?: string;
  name: string;
  age: number;
  acceptedPrivacy: boolean;
  isOver15: boolean;
  authProvider: AuthMethod;
  email?: string;
  selectedPlan?: DecraftPlanTier;
  completed: boolean;
}

export function sanitizeName(raw: string): string {
  return raw.trim().slice(0, NAME_MAX_LENGTH);
}

export function isValidName(raw: string): boolean {
  return sanitizeName(raw).length >= 1;
}

export function canContinueStep2(name: string): boolean {
  return isValidName(name);
}

export function parseAge(raw: string): number | null {
  const cleaned = raw.trim();
  if (!/^\d+$/.test(cleaned)) return null;
  const parsed = Number.parseInt(cleaned, 10);
  if (!Number.isSafeInteger(parsed)) return null;
  return parsed;
}

export function isValidAge(raw: string): boolean {
  const age = parseAge(raw);
  return age !== null && age >= MIN_AGE && age <= MAX_AGE;
}

export function getAgeValidationMessage(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = parseAge(trimmed);
  if (parsed === null) {
    return 'Ingresa tu edad usando solo números.';
  }
  if (parsed < MIN_AGE) {
    return `Debes tener al menos ${MIN_AGE} años para usar DECRAFT.`;
  }
  if (parsed > MAX_AGE) {
    return `Ingresa una edad válida (hasta ${MAX_AGE} años).`;
  }
  return null;
}

export function canContinueStep3(
  ageInput: string,
  acceptedPrivacy: boolean,
  isOver15: boolean,
): boolean {
  return isValidAge(ageInput) && acceptedPrivacy === true && isOver15 === true;
}

export function isValidEmail(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > EMAIL_MAX_LENGTH) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export function loadLocalOnboardingProfile(
  storage: StorageLike | undefined,
): OnboardingProfile | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(ONBOARDING_PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OnboardingProfile>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      parsed.completed !== true ||
      typeof parsed.name !== 'string' ||
      !isValidName(parsed.name) ||
      typeof parsed.age !== 'number' ||
      !Number.isInteger(parsed.age) ||
      parsed.age < MIN_AGE ||
      parsed.age > MAX_AGE ||
      parsed.acceptedPrivacy !== true ||
      parsed.isOver15 !== true
    ) {
      return null;
    }
    const provider = parsed.authProvider;
    const validProvider: AuthMethod =
      provider === 'google' ||
      provider === 'apple' ||
      provider === 'microsoft' ||
      provider === 'email'
        ? provider
        : 'email';

    const validPlan: DecraftPlanTier | undefined =
      parsed.selectedPlan === 'Free' ||
      parsed.selectedPlan === 'Studio' ||
      parsed.selectedPlan === 'Creative' ||
      parsed.selectedPlan === 'Agency'
        ? parsed.selectedPlan
        : undefined;

    return {
      uid: typeof parsed.uid === 'string' ? parsed.uid : undefined,
      name: sanitizeName(parsed.name),
      age: parsed.age,
      acceptedPrivacy: true,
      isOver15: true,
      authProvider: validProvider,
      email: typeof parsed.email === 'string' ? parsed.email.slice(0, EMAIL_MAX_LENGTH) : undefined,
      selectedPlan: validPlan,
      completed: true,
    };
  } catch {
    return null;
  }
}

export function persistLocalOnboardingProfile(
  storage: StorageLike | undefined,
  profile: OnboardingProfile,
): void {
  if (!storage) return;
  try {
    storage.setItem(ONBOARDING_PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage errors
  }
}

export function clearLocalOnboardingProfile(
  storage: StorageLike | undefined,
): void {
  if (!storage) return;
  try {
    storage.removeItem?.(ONBOARDING_PROFILE_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
