import { batchId, batchMutation } from "@/lib/batches/http";
import { receiveBatch, receiveBatchSchema } from "@/lib/batches/service";
export function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return batchMutation(request, "processor", receiveBatchSchema, async (db, key, input) => receiveBatch(db, await batchId(context), key, input));
}
