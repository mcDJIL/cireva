import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth/session";

export async function GET() {
  let viewer: Awaited<ReturnType<typeof getViewer>> = null;

  try {
    viewer = await getViewer();
  } catch {
    redirect("/auth/error");
  }

  redirect(viewer?.home ?? "/login");
}
