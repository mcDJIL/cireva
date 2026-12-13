import { batchListResponse } from "@/lib/batches/http";
export function GET(request: Request) { return batchListResponse(request, "processing"); }
