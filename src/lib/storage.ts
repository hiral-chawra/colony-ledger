import { supabase } from "@/lib/supabase";

export type StorageBucket = "expense-receipts" | "colony-documents";

export interface StoredFileResult {
  fileName: string;
  sizeLabel: string;
  storageProvider: "supabase" | "local";
  bucket: StorageBucket;
  storagePath: string;
  fileUrl: string;
  mimeType: string;
  fallbackReason?: string;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read file locally."));
    reader.readAsDataURL(file);
  });
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "_");
}

/**
 * Uploads a file to Supabase Storage when authenticated and the bucket is available.
 * Falls back cleanly to a local Data URL (for files <= 2MB) or Object URL so local workflows keep working.
 */
export async function uploadColonyFile(
  file: File,
  bucket: StorageBucket,
  folderPrefix = "general",
): Promise<StoredFileResult> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error("File exceeds the 10 MB upload limit.");
  }

  const sizeLabel = formatFileSize(file.size);
  const safeName = sanitizeFileName(file.name);
  const storagePath = `${sanitizeFileName(folderPrefix)}/${Date.now()}-${safeName}`;

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData.session) {
      const { error: uploadError } = await supabase.storage
        .from(bucket)
        .upload(storagePath, file, {
          cacheControl: "3600",
          upsert: false,
          contentType: file.type || undefined,
        });

      if (!uploadError) {
        const { data: signedData } = await supabase.storage
          .from(bucket)
          .createSignedUrl(storagePath, 60 * 60 * 24 * 7);

        const { data: pubData } = supabase.storage.from(bucket).getPublicUrl(storagePath);
        const fileUrl = signedData?.signedUrl || pubData?.publicUrl || "";

        if (fileUrl) {
          return {
            fileName: file.name,
            sizeLabel,
            storageProvider: "supabase",
            bucket,
            storagePath,
            fileUrl,
            mimeType: file.type || "application/octet-stream",
          };
        }
      }
      throw new Error(uploadError?.message ?? "Supabase Storage upload failed.");
    }
    throw new Error("No active Supabase session.");
  } catch (err) {
    const localUrl = file.size <= 2 * 1024 * 1024 ? await readAsDataUrl(file) : URL.createObjectURL(file);
    return {
      fileName: file.name,
      sizeLabel,
      storageProvider: "local",
      bucket,
      storagePath,
      fileUrl: localUrl,
      mimeType: file.type || "application/octet-stream",
      fallbackReason: err instanceof Error ? err.message : "Stored locally",
    };
  }
}

export async function resolveDownloadUrl(opts: {
  storageProvider?: "supabase" | "local";
  bucket?: StorageBucket;
  storagePath?: string;
  fileUrl?: string;
}): Promise<string | null> {
  if (opts.storageProvider === "supabase" && opts.bucket && opts.storagePath) {
    const { data } = await supabase.storage
      .from(opts.bucket)
      .createSignedUrl(opts.storagePath, 60 * 60);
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
