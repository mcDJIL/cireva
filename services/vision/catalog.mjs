/**
 * Catalog prompt builder shared by the service, the benchmark and tests.
 * CLIP text encoders are trained on natural language, so labels describe the
 * packaging instead of using the bare SKU. The SKU is appended to keep labels
 * unique when two demo products share a name/form/material combination.
 */
export function buildLabel(entry) {
  return `a photo of skincare packaging: ${entry.name}, ${entry.form}, ${entry.materialCategory} material, SKU ${entry.sku}`;
}

export function buildLabels(catalog) {
  return catalog.map((entry) => ({ id: entry.id, label: buildLabel(entry) }));
}
