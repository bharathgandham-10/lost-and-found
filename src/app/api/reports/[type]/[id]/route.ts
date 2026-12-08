import { NextResponse, type NextRequest } from "next/server";
import { handleApiError, isStaffRole, requireAuth } from "@/lib/server/auth";
import { ApiError, getAdminDb } from "@/lib/server/firebase-admin";
import { nowTimestamp, sanitizeReportForViewer } from "@/lib/server/security";
import { updateReportSchema } from "@/lib/server/validation";

function resolveCollection(type: string): "lostReports" | "foundReports" {
  if (type === "lost") return "lostReports";
  if (type === "found") return "foundReports";
  throw new ApiError(
    400,
    "INVALID_REPORT_TYPE",
    "Report type must be 'lost' or 'found'."
  );
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ type: string; id: string }> }
) {
  try {
    const user = await requireAuth(req);
    const { type, id } = await context.params;
    const collection = resolveCollection(type);

    const snap = await getAdminDb().collection(collection).doc(id).get();
    if (!snap.exists) {
      throw new ApiError(404, "REPORT_NOT_FOUND", "Report not found.");
    }

    const data = snap.data() as Record<string, unknown>;
    return NextResponse.json({
      report: sanitizeReportForViewer(
        data,
        type as "lost" | "found",
        user.uid,
        user.role
      ),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ type: string; id: string }> }
) {
  try {
    const user = await requireAuth(req);
    const { type, id } = await context.params;
    const collection = resolveCollection(type);

    const body = await req.json();
    const parsed = updateReportSchema.parse(body);

    const docRef = getAdminDb().collection(collection).doc(id);
    const snap = await docRef.get();
    if (!snap.exists) {
      throw new ApiError(404, "REPORT_NOT_FOUND", "Report not found.");
    }

    const existing = snap.data() as Record<string, unknown>;
    const isOwner = existing.reporterId === user.uid;
    const staff = isStaffRole(user.role);

    if (!isOwner && !staff) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "Only the report owner or campus staff can modify this report."
      );
    }

    if (parsed.status === "flagged" && !staff) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "Only campus staff can flag reports."
      );
    }

    if (existing.status === "recovered" && !staff) {
      throw new ApiError(
        409,
        "REPORT_CLOSED",
        "Recovered reports cannot be edited by non-staff users."
      );
    }

    if (existing.status === "flagged" && !staff) {
      throw new ApiError(
        403,
        "REPORT_FLAGGED",
        "Flagged reports are locked pending staff moderation."
      );
    }

    const now = nowTimestamp();
    const updates: Record<string, unknown> = { updatedAt: now };

    if (parsed.title !== undefined) updates.title = parsed.title;
    if (parsed.description !== undefined)
      updates.description = parsed.description;
    if (parsed.color !== undefined) updates.color = parsed.color;
    if (parsed.brand !== undefined) updates.brand = parsed.brand;
    if (parsed.location !== undefined) updates.location = parsed.location;

    if (parsed.status !== undefined) {
      updates.status = parsed.status;
      if (parsed.status === "flagged") {
        updates.suspiciousFlag = {
          flagged: true,
          reason:
            parsed.flagReason ??
            "Flagged by campus staff for integrity verification.",
          flaggedAt: now,
        };
      } else if (parsed.status === "open" && staff) {
        updates.suspiciousFlag = { flagged: false };
      }
    }

    await docRef.update(updates);
    const updatedSnap = await docRef.get();

    return NextResponse.json({
      report: sanitizeReportForViewer(
        updatedSnap.data() as Record<string, unknown>,
        type as "lost" | "found",
        user.uid,
        user.role
      ),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ type: string; id: string }> }
) {
  try {
    const user = await requireAuth(req);
    const { type, id } = await context.params;
    const collection = resolveCollection(type);

    const docRef = getAdminDb().collection(collection).doc(id);
    const snap = await docRef.get();
    if (!snap.exists) {
      throw new ApiError(404, "REPORT_NOT_FOUND", "Report not found.");
    }

    const existing = snap.data() as Record<string, unknown>;
    const isOwner = existing.reporterId === user.uid;
    const isAdmin = user.role === "admin";

    if (!isOwner && !isAdmin) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "Only the report owner or an administrator can delete this report."
      );
    }

    if (existing.status === "recovered" && !isAdmin) {
      throw new ApiError(
        409,
        "CANNOT_DELETE_RECOVERED",
        "Recovered reports are retained for audit history and cannot be deleted."
      );
    }

    await docRef.delete();
    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    return handleApiError(error);
  }
}
