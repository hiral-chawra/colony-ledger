import {
  ColonyBucket,
  formatFileSize,
  uploadToColonyBucket,
  validateUploadFile,
} from "@/lib/fileUpload";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

export type StorageBucket = ColonyBucket;

export interface StoredFileResult {
  fileName: string;
  sizeLabel: string;
  sizeBytes: number;
  storageProvider: "supabase" | "local";
  bucket: StorageBucket;
  storagePath: string;
  fileUrl: string;
  mimeType: string;
  fallbackReason?: string;
}

export type StoredAttachment = StoredFileResult;

export { formatFileSize, validateUploadFile };

/**
 * Uploads a file via the shared fileUpload helper (Supabase Storage when authenticated,
 * with automatic local fallback so demo & offline workflows continue working).
 */
export async function uploadColonyFile(
  file: File,
  bucket: StorageBucket,
  folderPrefix = "general",
): Promise<StoredFileResult> {
  const result = await uploadToColonyBucket({
    bucket,
    folder: folderPrefix,
    file,
    accept: ".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.csv,.txt",
  });

  return {
    fileName: result.fileName,
    sizeLabel: formatFileSize(result.size),
    sizeBytes: result.size,
    storageProvider: result.storageMode,
    bucket: result.bucket,
    storagePath: result.path,
    fileUrl: result.url,
    mimeType: result.mimeType,
  };
}

export async function resolveDownloadUrl(opts: {
  storageProvider?: "supabase" | "local";
  bucket?: StorageBucket;
  storagePath?: string;
  fileUrl?: string;
}): Promise<string | null> {
  if (isSupabaseConfigured && opts.storageProvider === "supabase" && opts.bucket && opts.storagePath) {
    const { data } = await supabase.storage
      .from(opts.bucket)
      .createSignedUrl(opts.storagePath, 60 * 15);
    if (data?.signedUrl) return data.signedUrl;
  }
  return opts.fileUrl ?? null;
}

export async function downloadStoredFile(opts: {
  fileName: string;
  storageProvider?: "supabase" | "local";
  bucket?: StorageBucket;
  storagePath?: string;
  fileUrl?: string;
}): Promise<boolean> {
  const url = await resolveDownloadUrl(opts);
  if (!url) return false;

  const link = document.createElement("a");
  link.href = url;
  link.download = opts.fileName;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}
