export const DEMO_RATE = {
  gramsPerBottle: 42,
  pointsPerBottle: 40,
  rupiahPerPoint: 25,
  label: "Tarif demo v1 · 40 poin per 42 g · alokasi simulasi Rp25/poin",
} as const;

export type EstimateInput = {
  bottles: number;
  material: "pet" | "glass";
  condition: "clean" | "damaged";
};

const GRAMS_BY_MATERIAL: Record<EstimateInput["material"], number> = { pet: 42, glass: 110 };
const CONDITION_FACTOR: Record<EstimateInput["condition"], number> = { clean: 1, damaged: 0.85 };

export function estimateImpact({ bottles, material, condition }: EstimateInput) {
  const unitGrams = Math.round(GRAMS_BY_MATERIAL[material] * CONDITION_FACTOR[condition]);
  const totalGrams = unitGrams * bottles;
  const points = Math.floor(totalGrams / DEMO_RATE.gramsPerBottle) * DEMO_RATE.pointsPerBottle;
  const rupiah = points * DEMO_RATE.rupiahPerPoint;
  return { unitGrams, totalGrams, points, rupiah };
}
