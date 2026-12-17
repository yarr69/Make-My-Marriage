import { v2 as cloudinary } from "cloudinary";
import { config } from "../config.js";

const configured = Boolean(config.CLOUDINARY_CLOUD_NAME && config.CLOUDINARY_API_KEY && config.CLOUDINARY_API_SECRET && config.CLOUDINARY_UPLOAD_PRESET);
if (configured) cloudinary.config({ cloud_name: config.CLOUDINARY_CLOUD_NAME, api_key: config.CLOUDINARY_API_KEY, api_secret: config.CLOUDINARY_API_SECRET, secure: true });

export function uploadAuthorization(weddingId: string, uploaderId: string) {
  if (!configured) throw new Error("Cloudinary is not configured");
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = `weddings/${weddingId}/pending`;
  const publicId = `${folder}/${uploaderId}-${timestamp}-${Math.random().toString(36).slice(2, 10)}`;
  const params = { timestamp, public_id: publicId, type: "authenticated", overwrite: false, upload_preset: config.CLOUDINARY_UPLOAD_PRESET! };
  const signature = cloudinary.utils.api_sign_request(params, config.CLOUDINARY_API_SECRET!);
  return { cloudName: config.CLOUDINARY_CLOUD_NAME, apiKey: config.CLOUDINARY_API_KEY, ...params, signature };
}

export async function verifyAsset(publicId: string, expectedFolder: string, uploaderId: string) {
  if (!configured || !publicId.startsWith(`${expectedFolder}/${uploaderId}-`)) throw new Error("Invalid uploaded asset");
  const asset = await cloudinary.api.resource(publicId, { type: "authenticated", resource_type: "image" });
  if (Number(asset.bytes) > 10 * 1024 * 1024 || !["jpg", "jpeg", "png", "webp", "heic"].includes(String(asset.format).toLowerCase())) {
    try { await destroyAsset(asset.public_id); } catch { /* Keep the validation error if cleanup is temporarily unavailable. */ }
    throw new Error("Only supported images up to 10 MB can be uploaded");
  }
  return { publicId: asset.public_id as string, format: asset.format as string };
}

export function approvedPhotoUrl(publicId: string) {
  if (!configured) throw new Error("Cloudinary is not configured");
  return cloudinary.url(publicId, { type: "authenticated", sign_url: true, secure: true });
}

export async function destroyAsset(publicId: string) {
  if (!configured) return;
  await cloudinary.uploader.destroy(publicId, { type: "authenticated", invalidate: true, resource_type: "image" });
}
