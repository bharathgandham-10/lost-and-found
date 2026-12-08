import { NextResponse, type NextRequest } from "next/server";
import { handleApiError, isStaffRole, requireAuth } from "@/lib/server/auth";
import { ApiError, getAdminDb } from "@/lib/server/firebase-admin";
import { timestampToIso } from "@/lib/server/security";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth(req);
    const { id } = await context.params;
    const db = getAdminDb();

    const wfSnap = await db.collection("agentWorkflows").doc(id).get();
    if (!wfSnap.exists) {
      throw new ApiError(404, "WORKFLOW_NOT_FOUND", "Workflow not found.");
    }

    const wf = wfSnap.data() as Record<string, unknown>;
    const staff = isStaffRole(user.role);
    if (wf.reporterId !== user.uid && !staff) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "Not authorized to inspect this workflow."
      );
    }

    let auditLogs: Array<Record<string, unknown>> = [];
    if (staff) {
      const logSnap = await db
        .collection("agentAuditLogs")
        .where("workflowId", "==", id)
        .orderBy("createdAt", "asc")
        .limit(100)
        .get();

      auditLogs = logSnap.docs.map((d) => {
        const entry = d.data();
        return {
          ...entry,
          createdAt: timestampToIso(entry.createdAt),
        };
      });
    }

    return NextResponse.json({
      workflow: {
        ...wf,
        createdAt: timestampToIso(wf.createdAt),
        updatedAt: timestampToIso(wf.updatedAt),
      },
      auditLogs,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
