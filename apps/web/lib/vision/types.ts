export type MaterialCategory =
  | "GLASS"
  | "PET"
  | "HDPE"
  | "PP"
  | "PMMA"
  | "ALUMINIUM"
  | "MIXED"
  | "UNKNOWN";

export type VisionCatalogEntry = {
  id: string;
  sku: string;
  name: string;
  form: string;
  materialCategory: MaterialCategory;
};

export type VisionSource = "VISION_MODEL" | "MANUAL_REVIEW";
export type VisionDecision = "SUGGEST" | "REVIEW";

export type VisionCandidate = {
  productId: string;
  /** Relative model similarity, not a calibrated accuracy or probability. */
  score: number;
  confidence: null;
};

export type VisionResult = {
  source: VisionSource;
  decision: VisionDecision;
  modelVersion: string | null;
  candidates: VisionCandidate[];
  reasons: string[];
  latencyMs: number | null;
};

export type VisionIdentifyInput = {
  image: Uint8Array;
  catalog: VisionCatalogEntry[];
  timeoutMs?: number;
};

export type VisionProvider = {
  name: string;
  identify(input: VisionIdentifyInput): Promise<VisionResult>;
};
