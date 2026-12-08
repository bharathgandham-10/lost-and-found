import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { handleApiError, requireAuth } from "@/lib/server/auth";
import { ApiError, getAdminStorage } from "@/lib/server/firebase-admin";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import {
  MAX_IMAGE_BYTES,
  validateImageSignature,
} from "@/lib/server/validation";

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    enforceRateLimit({
      key: `storage:upload:${user.uid}`,
      maxRequests: 20,
      windowMs: 60_000,
    });
    const formData = await req.formData();

    const file = formData.get("file");
    const reportTypeRaw = formData.get("reportType");
    const reportType =
      reportTypeRaw === "lost" || reportTypeRaw === "found"
        ? reportTypeRaw
        : null;

    if (!reportType) {
      throw new ApiError(
        400,
        "INVALID_REPORT_TYPE",
        "reportType must be either 'lost' or 'found'."
      );
    }

    if (!(file instanceof File)) {
      throw new ApiError(400, "MISSING_FILE", "No image file was provided.");
    }

    if (file.size > MAX_IMAGE_BYTES) {
      throw new ApiError(
        413,
        "FILE_TOO_LARGE",
        "Image file size exceeds the 5 MB limit."
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const check = validateImageSignature(buffer, file.type);
    if (!check.valid) {
      throw new ApiError(
        415,
        "INVALID_IMAGE",
        check.reason ?? "Invalid image file."
      );
    }

    const ext = EXT_BY_MIME[file.type] ?? "jpg";
    const objectPath = `uploads/${reportType}/${user.uid}/${crypto.randomUUID()}.${ext}`;

    const bucket = getAdminStorage().bucket();
    const gcsFile = bucket.file(objectPath);

    await gcsFile.save(buffer, {
      resumable: false,
      metadata: {
        contentType: file.type,
        cacheControl: "private, max-age=3600",
        metadata: {
          uploadedBy: user.uid,
          reportType,
          uploadedAt: new Date().toISOString(),
        },
      },
    });

    const proxyUrl = `/api/uploads/file?path=${encodeURIComponent(objectPath)}`;

    return NextResponse.json(
      {
        path: objectPath,
        url: proxyUrl,
        contentType: file.type,
        size: buffer.byteLength,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
