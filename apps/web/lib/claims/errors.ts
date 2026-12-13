export const CLAIM_ERRORS = {
  AUTH_REQUIRED: [401, "Silakan masuk terlebih dahulu."],
  FORBIDDEN: [403, "Akun tidak memiliki akses untuk tindakan ini."],
  NOT_FOUND: [404, "Klaim atau titik pengumpulan tidak ditemukan."],
  VALIDATION_ERROR: [400, "Periksa kembali data yang dikirim."],
  INVALID_IMAGE: [400, "Gambar tidak dapat dibaca. Ambil ulang foto kemasan."],
  PAYLOAD_TOO_LARGE: [413, "Ukuran gambar maksimal 5 MB."],
  UNSUPPORTED_MEDIA: [415, "Gunakan gambar JPEG, PNG, atau WebP."],
  RATE_LIMITED: [429, "Terlalu banyak permintaan. Coba lagi nanti."],
  DUPLICATE_REQUEST: [409, "Permintaan ini sudah tercatat."],
  INVALID_STATE: [409, "Status klaim tidak mengizinkan tindakan ini."],
  VERSION_CONFLICT: [409, "Klaim telah berubah. Muat ulang status terbaru."],
  IDENTIFICATION_IN_PROGRESS: [409, "Identifikasi sedang berlangsung. Coba lagi sebentar."],
  INVALID_CANDIDATE: [400, "Pilih produk katalog yang masih memenuhi syarat."],
  RATE_UNAVAILABLE: [409, "Tarif program tidak tersedia untuk produk ini."],
  CLAIM_EXPIRED: [409, "Klaim telah kedaluwarsa. Mulai klaim baru."],
  TOKEN_EXPIRED: [409, "QR kedaluwarsa. Minta konsumen membuat QR pengganti."],
  TOKEN_REVOKED: [409, "QR telah diganti. Gunakan QR terbaru."],
  TOKEN_USED: [409, "QR sudah digunakan."],
  BUDGET_INSUFFICIENT: [409, "Alokasi program tidak mencukupi. Tidak ada penerimaan atau poin yang dicatat."],
  INSUFFICIENT_POINTS: [409, "Poin tidak cukup untuk penukaran ini."],
  IDEMPOTENCY_CONFLICT: [409, "Kunci permintaan sudah digunakan untuk data yang berbeda."],
  MATERIAL_MISMATCH: [409, "Kategori material tidak sesuai katalog. Tolak atau tinjau kemasan."],
  BATCH_CONFLICT: [409, "Item tidak dapat digabungkan atau sudah berada dalam batch."],
  MASS_CONSTRAINT: [400, "Periksa berat batch dan isi alasan untuk selisih massa."],
  REPORT_TOO_LARGE: [413, "Laporan terlalu besar. Persempit periode atau filter."],
  SERVICE_UNAVAILABLE: [503, "Layanan sementara tidak tersedia. Coba lagi nanti."],
} as const;

export type ClaimErrorCode = keyof typeof CLAIM_ERRORS;

export class ClaimError extends Error {
  readonly code: ClaimErrorCode;
  constructor(code: ClaimErrorCode) {
    super(code);
    this.name = "ClaimError";
    this.code = code;
  }
}

export function throwDatabaseError(error: { message: string }): never {
  const code = Object.keys(CLAIM_ERRORS).find((key) => error.message === key);
  // Never pass through database messages, details, paths, or user data.
  if (code && code in CLAIM_ERRORS) throw new ClaimError(code as ClaimErrorCode);
  throw new ClaimError("SERVICE_UNAVAILABLE");
}
