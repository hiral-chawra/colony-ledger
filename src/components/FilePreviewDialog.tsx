import { useEffect, useState } from "react";
import { Download, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { downloadStoredFile, resolveDownloadUrl, StorageBucket } from "@/lib/storage";

export interface PreviewableFile {
  fileName: string;
  subtitle?: string;
  summary?: string;
  storageProvider?: "supabase" | "local";
  bucket: StorageBucket;
  storagePath?: string;
  fileUrl?: string;
  mimeType?: string;
}

interface FilePreviewDialogProps {
  file: PreviewableFile | null;
  onClose: () => void;
}

export function FilePreviewDialog({ file, onClose }: FilePreviewDialogProps) {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    if (!file) {
      setResolvedUrl(null);
      return;
    }

    setLoading(true);
    resolveDownloadUrl({
      storageProvider: file.storageProvider,
      bucket: file.bucket,
      storagePath: file.storagePath,
      fileUrl: file.fileUrl,
    })
      .then((url) => {
        if (active) setResolvedUrl(url);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [file]);

  const isImage =
    file?.mimeType?.startsWith("image/") ||
    /\.(png|jpe?g|webp|gif)$/i.test(file?.fileName ?? "");
  const isPdf =
    file?.mimeType === "application/pdf" || /\.pdf$/i.test(file?.fileName ?? "");

  return (
    <Dialog open={file !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <div className="flex items-center gap-2 pr-6">
            <DialogTitle className="truncate">{file?.fileName}</DialogTitle>
            {file?.storageProvider && (
              <Badge variant="outline" className="text-[11px] flex-shrink-0">
                {file.storageProvider === "supabase" ? "Supabase Cloud" : "Local Storage"}
              </Badge>
            )}
          </div>
          {file?.subtitle && <DialogDescription>{file.subtitle}</DialogDescription>}
        </DialogHeader>

        {file && (
          <div className="space-y-4">
            {file.summary && (
              <div className="p-3 rounded-lg bg-muted/40 border border-border text-sm text-foreground">
                {file.summary}
              </div>
            )}

            {loading ? (
              <div className="py-12 text-center text-sm text-muted-foreground">
                Loading preview...
              </div>
            ) : resolvedUrl && isImage ? (
              <div className="rounded-lg border border-border bg-muted/20 p-2 flex justify-center">
                <img
                  src={resolvedUrl}
                  alt={file.fileName}
                  className="max-h-96 rounded object-contain"
                />
              </div>
            ) : resolvedUrl && isPdf ? (
              <iframe
                src={resolvedUrl}
                title={file.fileName}
                className="w-full h-96 rounded-lg border border-border"
              />
            ) : (
              <div className="py-10 text-center rounded-lg border border-dashed border-border space-y-2">
                <FileText className="w-8 h-8 text-muted-foreground mx-auto" />
                <p className="text-sm text-muted-foreground">
                  Inline preview is unavailable for this file type. Use download below.
                </p>
              </div>
            )}

            <Button
              className="w-full"
              onClick={() =>
                downloadStoredFile({
                  fileName: file.fileName,
                  storageProvider: file.storageProvider,
                  bucket: file.bucket,
                  storagePath: file.storagePath,
                  fileUrl: file.fileUrl,
                })
              }
            >
              <Download className="w-4 h-4 mr-2" />
              Download {file.fileName}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
