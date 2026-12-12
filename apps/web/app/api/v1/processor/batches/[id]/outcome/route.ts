import { batchId, batchMutation } from "@/lib/batches/http";
import { recordOutcome, outcomeSchema } from "@/lib/batches/service";
export function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return batchMutation(request, "processor", outcomeSchema, async (db, key, input) => recordOutcome(db, await batchId(context), key, input));
}
