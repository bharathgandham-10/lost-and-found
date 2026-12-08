import { NextResponse, type NextRequest } from "next/server";
import { handleApiError, isStaffRole, requireAuth } from "@/lib/server/auth";
import { ApiError, getAdminStorage } from "@/lib/server/firebase-admin";

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const objectPath = req.nextUrl.searchParams.get("path")?.trim();

    if (!objectPath || !objectPath.startsWith("uploads/")) {
      throw new ApiError(400, "INVALID_PATH", "Invalid storage path.");
    }

    // Format: uploads/{lost|found}/{uid}/{fileName}
    const parts = objectPath.split("/");
    if (parts.length !== 4) {
      throw new ApiError(400, "INVALID_PATH", "Malformed storage object path.");
    }

    const [, reportType, ownerUid] = parts;
    if (
      reportType === "found" &&
      ownerUid !== user.uid &&
      !isStaffRole(user.role)
    ) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "Found item images are restricted to the finder and campus staff."
      );
    }

    const bucket = getAdminStorage().bucket();
    const gcsFile = bucket.file(objectPath);
    const [exists] = await gcsFile.exists();
    if (!exists) {
      throw new ApiError(404, "NOT_FOUND", "Image file not found.");
    }

    const [metadata] = await gcsFile.getMetadata();
    const [contents] = await gcsFile.download();

    return new NextResponse(new Uint8Array(contents), {
      status: 200,
      headers: {
        "Content-Type": metadata.contentType ?? "image/jpeg",
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
