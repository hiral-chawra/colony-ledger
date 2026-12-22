import { isSupabaseConfigured, supabase } from "./supabase";

export type ColonyBucket =
  | "expense-receipts"
  | "colony-documents"
  | "payment-proofs"
  | "complaint-media"
  | "visitor-media";

export interface UploadResult {
  bucket: ColonyBucket;
  path: string;
  fileName: string;
  mimeType: string;
  size: number;
  url: string;
  storageMode: "supabase" | "local";
}

const ALLOWED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
];

const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_DATA_URL_BYTES = 1.5 * 1024 * 1024; // Keep localStorage under browser ~5 MB cap

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function validateUploadFile(
  file: File,
  options?: { allowedTypes?: string[]; accept?: string; maxBytes?: number },
): string | null {
  const maxBytes = options?.maxBytes ?? MAX_SIZE_BYTES;
  if (file.size > maxBytes) {
    return `File is too large. Maximum size is ${(maxBytes / (1024 * 1024)).toFixed(0)} MB.`;
  }

  if (options?.accept) {
    const allowed = options.accept
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    if (allowed.length > 0) {
      const ext = `.${file.name.split(".").pop()?.toLowerCase() ?? ""}`;
      const mime = file.type.toLowerCase();
      const matches = allowed.some((rule) => {
        if (rule.startsWith(".")) return ext === rule;
        if (rule.endsWith("/*")) return mime.startsWith(rule.slice(0, -1));
        return mime === rule;
      });
      if (!matches) {
        return `Unsupported file type "${file.name}". Allowed: ${allowed.join(", ")}`;
      }
      return null;
    }
  }

  const allowed = options?.allowedTypes ?? ALLOWED_TYPES;
  if (!allowed.includes(file.type)) {
    return "Unsupported file type. Upload a JPG, PNG, WebP, or PDF.";
  }

  return null;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read file locally."));
    reader.readAsDataURL(file);
  });
}

async function createLocalFallbackResult(
  file: File,
  bucket: ColonyBucket,
  path: string,
): Promise<UploadResult> {
  const url =
    file.size <= MAX_DATA_URL_BYTES
      ? await readAsDataUrl(file)
      : URL.createObjectURL(file);

  return {
    bucket,
    path,
    fileName: file.name,
    mimeType: file.type || "application/octet-stream",
    size: file.size,
    url,
    storageMode: "local",
  };
}

export async function uploadToColonyBucket(params: {
  bucket: ColonyBucket;
  folder: string;
  file: File;
  useSupabase?: boolean;
  isPrivate?: boolean;
  allowedTypes?: string[];
  accept?: string;
  maxBytes?: number;
}): Promise<UploadResult> {
  const validationError = validateUploadFile(params.file, {
    allowedTypes: params.allowedTypes,
    accept: params.accept,
    maxBytes: params.maxBytes,
  });
  if (validationError) throw new Error(validationError);

  const ext = params.file.name.split(".").pop()?.toLowerCase() || "bin";
  const safeFolder = params.folder.replace(/[^a-zA-Z0-9._/-]+/g, "_");

  let shouldUseSupabase = isSupabaseConfigured ? params.useSupabase : false;
  let userIdPrefix = "";
  if (isSupabaseConfigured) {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (shouldUseSupabase === undefined) {
        shouldUseSupabase = Boolean(sessionData.session);
      }
      userIdPrefix = sessionData.session?.user?.id ?? "";
    } catch {
      if (shouldUseSupabase === undefined) shouldUseSupabase = false;
    }
  }

  // Prefix with userId when authenticated so Resident RLS policies on auth.uid() pass
  const safePath = userIdPrefix
    ? `${userIdPrefix}/${safeFolder}/${crypto.randomUUID()}.${ext}`
    : `${safeFolder}/${crypto.randomUUID()}.${ext}`;

  if (!shouldUseSupabase) {
    return createLocalFallbackResult(params.file, params.bucket, safePath);
  }

  try {
    const { error: uploadError } = await supabase.storage
      .from(params.bucket)
      .upload(safePath, params.file, {
        cacheControl: "3600",
        contentType: params.file.type || undefined,
        upsert: false,
      });

    if (uploadError) throw uploadError;

    let resolvedUrl = "";
    if (params.isPrivate ?? true) {
      const { data, error } = await supabase.storage
        .from(params.bucket)
        .createSignedUrl(safePath, 60 * 15);
      if (error) throw error;
      resolvedUrl = data.signedUrl;
    } else {
      const { data } = supabase.storage.from(params.bucket).getPublicUrl(safePath);
      resolvedUrl = data.publicUrl;
    }

    return {
      bucket: params.bucket,
      path: safePath,
      fileName: params.file.name,
      mimeType: params.file.type || "application/octet-stream",
      size: params.file.size,
      url: resolvedUrl,
      storageMode: "supabase",
    };
  } catch {
    if (params.useSupabase === true) {
      throw new Error("Supabase Storage upload failed.");
    }
    return createLocalFallbackResult(params.file, params.bucket, safePath);
  }
}
