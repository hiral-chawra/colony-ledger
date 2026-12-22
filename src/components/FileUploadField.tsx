import { useEffect, useRef, useState } from "react";
import { Upload, X, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatFileSize, validateUploadFile } from "@/lib/fileUpload";
import { cn } from "@/lib/utils";

interface FileUploadFieldProps {
  label: string;
  accept?: string;
  hint?: string;
  maxSizeMb?: number;
  capture?: "user" | "environment";
  value: File | null;
  onChange: (file: File | null) => void;
  disabled?: boolean;
  className?: string;
}

export function FileUploadField({
  label,
  accept = "image/jpeg,image/png,image/webp,application/pdf",
  hint,
  maxSizeMb = 5,
  capture,
  value,
  onChange,
  disabled,
  className,
}: FileUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (!value || !value.type.startsWith("image/")) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(value);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [value]);

  const handleFile = (file: File | null) => {
    setError(null);
    if (!file) {
      onChange(null);
      return;
    }
    const validationError = validateUploadFile(file, {
      accept,
      maxBytes: maxSizeMb * 1024 * 1024,
    });
    if (validationError) {
      setError(validationError);
      return;
    }
    onChange(file);
  };

  return (
    <div className={cn("space-y-2", className)}>
      <label className="text-sm font-medium leading-none">{label}</label>
      <div
        onDragOver={(e) => {
          if (disabled) return;
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (!disabled) handleFile(e.dataTransfer.files?.[0] ?? null);
        }}
        className={cn(
          "flex flex-col items-center justify-center rounded-lg border border-dashed p-5 text-center transition hover:bg-muted/40",
          isDragging ? "border-primary bg-primary/5" : "border-border",
          disabled && "opacity-50 pointer-events-none",
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          capture={capture}
          className="hidden"
          disabled={disabled}
          onChange={(e) => {
            handleFile(e.target.files?.[0] ?? null);
            e.target.value = "";
          }}
        />

        {!value ? (
          <>
            <Upload className="mb-2 h-6 w-6 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              {hint ?? `Drag and drop a file here, or click to browse (max ${maxSizeMb} MB)`}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3"
              disabled={disabled}
              onClick={() => inputRef.current?.click()}
            >
              Choose File
            </Button>
          </>
        ) : (
          <div className="flex w-full items-center justify-between gap-3 rounded-md bg-muted/50 p-2 text-left">
            <div className="flex items-center gap-3 overflow-hidden">
              {previewUrl ? (
                <img src={previewUrl} alt="Preview" className="h-10 w-10 rounded object-cover" />
              ) : (
                <FileText className="h-8 w-8 shrink-0 text-muted-foreground" />
              )}
              <div className="truncate text-sm">
                <p className="truncate font-medium">{value.name}</p>
                <p className="text-xs text-muted-foreground">{formatFileSize(value.size)}</p>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={disabled}
              onClick={() => handleFile(null)}
              title="Remove file"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
