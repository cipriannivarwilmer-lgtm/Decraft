import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canContinueStep2,
  canContinueStep3,
  getAgeValidationMessage,
  isValidAge,
  isValidEmail,
  loadLocalOnboardingProfile,
  persistLocalOnboardingProfile,
  sanitizeName,
  type OnboardingProfile,
} from './onboardingLogic';

test('step 2 button stays unlit/disabled when name is empty or whitespace and lights up when filled', () => {
  assert.equal(canContinueStep2(''), false);
  assert.equal(canContinueStep2('   '), false);
  assert.equal(canContinueStep2('A'), true);
  assert.equal(canContinueStep2('  Sofía Martínez  '), true);
});

test('sanitizeName trims and caps name length to blueprint max', () => {
  const long = 'x'.repeat(120);
  assert.equal(sanitizeName(`  ${long}  `).length, 80);
});

test('step 3 requires age >= 15 and both privacy and over-15 checkboxes', () => {
  assert.equal(isValidAge('14'), false);
  assert.equal(isValidAge('15'), true);
  assert.equal(isValidAge('24'), true);
  assert.equal(isValidAge('121'), false);
  assert.equal(isValidAge('abc'), false);

  assert.equal(canContinueStep3('24', false, true), false);
  assert.equal(canContinueStep3('24', true, false), false);
  assert.equal(canContinueStep3('14', true, true), false);
  assert.equal(canContinueStep3('', true, true), false);
  assert.equal(canContinueStep3('15', true, true), true);
  assert.equal(canContinueStep3('28', true, true), true);
});

test('getAgeValidationMessage returns clear Spanish guidance only when needed', () => {
  assert.equal(getAgeValidationMessage(''), null);
  assert.equal(getAgeValidationMessage('21'), null);
  assert.ok(getAgeValidationMessage('12')?.includes('15'));
  assert.ok(getAgeValidationMessage('12x')?.includes('números'));
});

test('isValidEmail validates basic email format', () => {
  assert.equal(isValidEmail(''), false);
  assert.equal(isValidEmail('usuario@'), false);
  assert.equal(isValidEmail('hola@decraft.ai'), true);
});

test('local onboarding profile persists and rejects tampered/underage payloads', () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };

  const valid: OnboardingProfile = {
    name: 'Sofía',
    age: 22,
    acceptedPrivacy: true,
    isOver15: true,
    authProvider: 'google',
    email: 'sofia@example.com',
    completed: true,
  };
  persistLocalOnboardingProfile(mockStorage, valid);
  const loaded = loadLocalOnboardingProfile(mockStorage);
  assert.equal(loaded?.name, 'Sofía');
  assert.equal(loaded?.age, 22);

  mockStorage.setItem(
    'decraft_onboarding_profile_v1',
    JSON.stringify({ ...valid, age: 12 }),
  );
  assert.equal(loadLocalOnboardingProfile(mockStorage), null);
});
