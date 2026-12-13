import { batchListResponse, batchMutation } from "@/lib/batches/http";
import { createBatch, createBatchSchema } from "@/lib/batches/service";
export function GET(request: Request) { return batchListResponse(request, "collection"); }
export function POST(request: Request) { return batchMutation(request, "collection", createBatchSchema, (db, key, input) => createBatch(db, key, input)); }
