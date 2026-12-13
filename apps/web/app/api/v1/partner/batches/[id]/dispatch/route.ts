import { batchId, batchMutation } from "@/lib/batches/http";
import { dispatchBatch, dispatchBatchSchema } from "@/lib/batches/service";
export function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return batchMutation(request, "collection", dispatchBatchSchema, async (db, key) => dispatchBatch(db, await batchId(context), key));
}
