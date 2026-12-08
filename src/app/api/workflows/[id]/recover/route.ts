import { NextResponse, type NextRequest } from "next/server";
import { DetectiveOrchestrator } from "@/lib/server/ai/orchestrator";
import { handleApiError, isStaffRole, requireAuth } from "@/lib/server/auth";
import { ApiError, getAdminDb } from "@/lib/server/firebase-admin";
import { enforceRateLimit } from "@/lib/server/rate-limit";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth(req);
    const { id } = await context.params;
    enforceRateLimit({
      key: `workflow:recover:${user.uid}:${id}`,
      maxRequests: 5,
      windowMs: 300_000,
    });

    const wfSnap = await getAdminDb().collection("agentWorkflows").doc(id).get();
    if (!wfSnap.exists) {
      throw new ApiError(404, "WORKFLOW_NOT_FOUND", "Workflow not found.");
    }

    const wf = wfSnap.data() as Record<string, unknown>;
    if (wf.reporterId !== user.uid && !isStaffRole(user.role)) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "Only the report owner or campus staff can trigger workflow recovery."
      );
    }

    const result = await DetectiveOrchestrator.recoverFailedWorkflow(
      id,
      user.uid
    );
    return NextResponse.json({ recovered: true, workflow: result });
  } catch (error) {
    return handleApiError(error);
  }
}
