import { batchListResponse, batchMutation } from "@/lib/batches/http";
import { createBatch, createBatchSchema } from "@/lib/batches/service";
export function GET(request: Request) { return batchListResponse(request, "partner"); }
export function POST(request: Request) { return batchMutation(request, "partner", createBatchSchema, (db, key, input) => createBatch(db, key, input)); }
