import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultDecraftSession } from './decraftEngine';
import {
  applyPlanToDecraftSession,
  formatPlanPrice,
  getPlanBillingLabel,
  getPlanDisplayName,
  getPlanMaxCredits,
  getPlanPrice,
  PRICING_PLANS,
} from './pricingLogic';

test('PRICING_PLANS defines all four tiers with Basic at 20 credits and Modo Agente on Creative', () => {
  assert.equal(PRICING_PLANS.length, 4);
  assert.deepEqual(
    PRICING_PLANS.map((p) => p.name),
    ['Básic', 'Studio', 'Creative', 'Agency'],
  );
  const basic = PRICING_PLANS.find((p) => p.id === 'basic');
  assert.equal(basic?.credits, 20);

  const creative = PRICING_PLANS.find((p) => p.id === 'creative');
  assert.equal(creative?.featured, true);
  assert.equal(creative?.badge, 'Modo Agente');
});

test('getPlanDisplayName and getPlanMaxCredits map every tier accurately', () => {
  assert.equal(getPlanDisplayName('Free'), 'Básic');
  assert.equal(getPlanDisplayName('Studio'), 'Studio');
  assert.equal(getPlanMaxCredits('Free'), 20);
  assert.equal(getPlanMaxCredits('Studio'), 400);
  assert.equal(getPlanMaxCredits('Creative'), 1200);
  assert.equal(getPlanMaxCredits('Agency'), 3500);
});

test('getPlanPrice and getPlanBillingLabel reflect monthly vs annual billing', () => {
  const studio = PRICING_PLANS.find((p) => p.id === 'studio')!;
  const basic = PRICING_PLANS.find((p) => p.id === 'basic')!;

  assert.equal(formatPlanPrice(getPlanPrice(studio, 'm')), '14.99');
  assert.equal(formatPlanPrice(getPlanPrice(studio, 'y')), '12.42');
  assert.equal(getPlanBillingLabel(studio, 'm'), 'Facturado cada mes');
  assert.equal(getPlanBillingLabel(studio, 'y'), 'Facturado $149 al año');

  assert.equal(formatPlanPrice(getPlanPrice(basic, 'y')), '0');
  assert.equal(getPlanBillingLabel(basic, 'y'), 'Sin tarjeta');
});

test('applyPlanToDecraftSession updates plan tier, credits, and limits', () => {
  const base = createDefaultDecraftSession();
  const basic = PRICING_PLANS.find((p) => p.id === 'basic')!;
  const updatedBasic = applyPlanToDecraftSession(base, basic);
  assert.equal(updatedBasic.plan, 'Free');
  assert.equal(updatedBasic.creditsRemaining, 20);

  const creative = PRICING_PLANS.find((p) => p.id === 'creative')!;
  const updatedCreative = applyPlanToDecraftSession(base, creative);
  assert.equal(updatedCreative.plan, 'Creative');
  assert.equal(updatedCreative.creditsRemaining, 1200);
  assert.ok(updatedCreative.planLimits.includes('Modo Agente'));
});
