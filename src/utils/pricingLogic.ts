import type { DecraftPlanTier, DecraftSessionState } from './decraftEngine';

export type BillingCycle = 'm' | 'y';

export interface PricingFeature {
  text: string;
  included: boolean;
}

export interface PricingPlan {
  id: 'basic' | 'studio' | 'creative' | 'agency';
  name: string;
  tier: DecraftPlanTier;
  badge?: string;
  featured?: boolean;
  description: string;
  monthlyPrice: number;
  annualMonthlyPrice: number;
  priceUnitLabel: string;
  monthlyBillLabel: string;
  annualBillLabel: string;
  ctaLabel: string;
  credits: number;
  videosSummary: string;
  featuresLead?: string;
  features: PricingFeature[];
}

export const PRICING_PLANS: PricingPlan[] = [
  {
    id: 'basic',
    name: 'Básic',
    tier: 'Free',
    description: 'Para probar la app sin pagar.',
    monthlyPrice: 0,
    annualMonthlyPrice: 0,
    priceUnitLabel: 'gratis',
    monthlyBillLabel: 'Sin tarjeta',
    annualBillLabel: 'Sin tarjeta',
    ctaLabel: 'Empezar gratis',
    credits: 20,
    videosSummary: 'créditos al mes · 1 video',
    features: [
      { text: 'Exporta en 720p, 30 fps', included: true },
      { text: 'Videos de hasta 30 segundos', included: true },
      { text: 'Cortes de silencios y subtítulos', included: true },
      { text: '5 plantillas y 1 GB (7 días)', included: true },
      { text: 'Uso comercial permitido', included: true },
      { text: 'Con marca de agua', included: false },
      { text: 'Sin voz ni miniaturas', included: false },
    ],
  },
  {
    id: 'studio',
    name: 'Studio',
    tier: 'Studio',
    description: 'Para creadores y negocios que publican seguido.',
    monthlyPrice: 14.99,
    annualMonthlyPrice: 12.42,
    priceUnitLabel: '/mes',
    monthlyBillLabel: 'Facturado cada mes',
    annualBillLabel: 'Facturado $149 al año',
    ctaLabel: 'Elegir Studio',
    credits: 400,
    videosSummary: 'créditos al mes · unos 16 videos',
    featuresLead: 'Todo lo de Básic, y además:',
    features: [
      { text: '1080p, sin marca de agua', included: true },
      { text: 'Voz con IA y motion graphics', included: true },
      { text: 'Miniaturas y 3 formatos automáticos', included: true },
      { text: 'Clips desde un video largo', included: true },
      { text: 'Título y hashtags con IA', included: true },
      { text: '1 perfil de estilo y 1 kit de marca', included: true },
      { text: '50 plantillas y 20 GB', included: true },
      { text: 'Créditos acumulables y garantía de 7 días', included: true },
    ],
  },
  {
    id: 'creative',
    name: 'Creative',
    tier: 'Creative',
    badge: 'Modo Agente',
    featured: true,
    description:
      'Para quien edita todos los días y quiere que un agente trabaje por él.',
    monthlyPrice: 34.99,
    annualMonthlyPrice: 29.08,
    priceUnitLabel: '/mes',
    monthlyBillLabel: 'Facturado cada mes',
    annualBillLabel: 'Facturado $349 al año',
    ctaLabel: 'Elegir Creative',
    credits: 1200,
    videosSummary: 'créditos al mes · unos 48 videos',
    featuresLead: 'Todo lo de Studio, y además:',
    features: [
      { text: 'Modo Agente: un proyecto completo con una instrucción', included: true },
      { text: 'Funciona en la nube con la PC apagada', included: true },
      { text: 'Exporta en 2K, 30 fps', included: true },
      { text: 'Traducción y doblaje a 10 idiomas', included: true },
      { text: '3 perfiles de estilo y 3 kits de marca', included: true },
      { text: 'Todas las plantillas y 100 GB', included: true },
      { text: '3 ediciones a la vez', included: true },
      { text: '10% de descuento en paquetes extra', included: true },
    ],
  },
  {
    id: 'agency',
    name: 'Agency',
    tier: 'Agency',
    badge: 'Todo incluido',
    description: 'Para agencias y editores que no quieren límites.',
    monthlyPrice: 79.99,
    annualMonthlyPrice: 66.58,
    priceUnitLabel: '/mes',
    monthlyBillLabel: 'Facturado cada mes',
    annualBillLabel: 'Facturado $799 al año',
    ctaLabel: 'Elegir Agency',
    credits: 3500,
    videosSummary: 'créditos al mes · unos 140 videos',
    featuresLead: 'Todo lo de Creative, y además:',
    features: [
      { text: 'Exporta en 4K a 60 fps', included: true },
      { text: 'Modo Agente completo, 6 proyectos a la vez', included: true },
      { text: 'Video generado de alta calidad', included: true },
      { text: 'Doblaje a todos los idiomas', included: true },
      { text: '10 perfiles de estilo y 10 kits de marca', included: true },
      { text: 'Plantillas exclusivas y 500 GB', included: true },
      { text: 'Enlace de revisión para clientes', included: true },
      { text: '3 usuarios, prioridad máxima y acceso anticipado', included: true },
      { text: '15% en paquetes extra y chat directo', included: true },
    ],
  },
];

export const PRICING_ENGINES = [
  {
    name: 'Montage',
    summary:
      'Entiende lo que pides y edita: cortes, silencios, subtítulos y el plan del Modo Agente.',
  },
  {
    name: 'Craft',
    summary:
      'Crea lo que no tienes: miniaturas, imágenes, motion graphics y video generado.',
  },
] as const;

export const PRICING_FACTS = [
  {
    title: 'Créditos acumulables',
    detail:
      'En los planes de pago, lo que no uses pasa al mes siguiente, hasta el doble de tu cuota.',
  },
  {
    title: 'Garantía de 7 días',
    detail:
      'Si no te convence un plan de pago y usaste menos del 10% de tus créditos, te devolvemos lo que pagaste.',
  },
  {
    title: 'Sube de plan sin perder',
    detail:
      'Si mejoras en tus primeros 30 días, se te descuenta lo ya pagado.',
  },
] as const;

const PLAN_LIMITS_BY_TIER: Record<DecraftPlanTier, string> = {
  Free: 'Incluye exportación hasta 720p (30 fps), videos de hasta 30 segundos, cortes de silencios, subtítulos y 5 plantillas.',
  Studio:
    'Incluye cortes, eliminación de silencios, subtítulos animados, traducción de subtítulos, títulos, extracción de clips, formatos (16:9, 9:16, 1:1), exportación hasta 1080p y creación de miniaturas e imágenes estándar.',
  Creative:
    'Incluye Modo Agente completo en la nube, exportación 2K, traducción y doblaje a 10 idiomas, 3 kits de marca, todas las plantillas y hasta 3 ediciones en paralelo.',
  Agency:
    'Incluye exportación 4K a 60 fps, Modo Agente completo con 6 proyectos simultáneos, video generado de alta calidad, doblaje a todos los idiomas y 500 GB.',
};

export function getPlanPrice(plan: PricingPlan, billing: BillingCycle): number {
  return billing === 'y' ? plan.annualMonthlyPrice : plan.monthlyPrice;
}

export function getPlanBillingLabel(
  plan: PricingPlan,
  billing: BillingCycle,
): string {
  return billing === 'y' ? plan.annualBillLabel : plan.monthlyBillLabel;
}

export function formatPlanPrice(price: number): string {
  if (price === 0) return '0';
  return price.toFixed(2);
}

export function getPlanDisplayName(tier: DecraftPlanTier): string {
  if (tier === 'Free') return 'Básic';
  return tier;
}

export function getPlanMaxCredits(tier: DecraftPlanTier): number {
  const matched = PRICING_PLANS.find((p) => p.tier === tier);
  return matched ? matched.credits : 20;
}

export function applyPlanToDecraftSession(
  current: DecraftSessionState,
  plan: PricingPlan,
): DecraftSessionState {
  return {
    ...current,
    plan: plan.tier,
    creditsRemaining: plan.credits,
    planLimits: PLAN_LIMITS_BY_TIER[plan.tier],
  };
}
