import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Crown, FileText, FolderOpen, Download, Eye, Upload, FolderPlus } from "lucide-react";
import PremiumModal from "@/components/PremiumModal";
import { AppHeader } from "@/components/AppHeader";
import { FileUploadField } from "@/components/FileUploadField";
import { FilePreviewDialog, PreviewableFile } from "@/components/FilePreviewDialog";
import { DocumentCategory, useColony, VaultDocument } from "@/context/ColonyContext";
import { downloadFile } from "@/lib/downloads";
import { downloadStoredFile, uploadColonyFile } from "@/lib/storage";
import { useToast } from "@/hooks/use-toast";

const DOCUMENT_CATEGORIES: DocumentCategory[] = [
  "AGM Minutes",
  "Bylaws",
  "Circular",
  "Audit Report",
  "Contract",
  "Other",
];

const DocumentVault = () => {
  const [showPremiumModal, setShowPremiumModal] = useState(false);
  const [showFolderDialog, setShowFolderDialog] = useState(false);
  const [showUploadDialog, setShowUploadDialog] = useState(false);
  const [previewFile, setPreviewFile] = useState<PreviewableFile | null>(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  const [newFolderName, setNewFolderName] = useState("");
  const [uploadFolderId, setUploadFolderId] = useState<string>("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [docName, setDocName] = useState("");
  const [docSize, setDocSize] = useState("1.2 MB");
  const [docCategory, setDocCategory] = useState<DocumentCategory>("Circular");
  const [docPublishDate, setDocPublishDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [docSummary, setDocSummary] = useState("");
  const [uploading, setUploading] = useState(false);

  const { toast } = useToast();
  const { isPremium, can, documentFolders, addDocumentFolder, addDocumentToFolder } = useColony();

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    addDocumentFolder(newFolderName.trim());
    toast({ title: "Folder Created", description: `Created "${newFolderName}" in Document Vault.` });
    setNewFolderName("");
    setShowFolderDialog(false);
  };

  const handleOpenUpload = () => {
    if (documentFolders.length === 0) {
      toast({ title: "Create a folder first", description: "Add a folder before uploading documents." });
      setShowFolderDialog(true);
      return;
    }
    setUploadFolderId(String(documentFolders[0].id));
    setShowUploadDialog(true);
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetFolder = documentFolders.find((f) => String(f.id) === uploadFolderId) ?? documentFolders[0];
    if (!targetFolder) return;

    setUploading(true);
    try {
      let storageMeta: Pick<VaultDocument, "storageProvider" | "storagePath" | "fileUrl" | "mimeType" | "sizeBytes"> = {};
      if (selectedFile) {
        const stored = await uploadColonyFile(selectedFile, "colony-documents", targetFolder.name);
        storageMeta = {
          storageProvider: stored.storageProvider,
          storagePath: stored.storagePath,
          fileUrl: stored.fileUrl,
          mimeType: stored.mimeType,
          sizeBytes: stored.sizeBytes,
        };
      }

      addDocumentToFolder(targetFolder.id, {
        name: docName.trim(),
        size: docSize,
        category: docCategory,
        publishDate: docPublishDate,
        summary: docSummary.trim() || "Uploaded colony document",
        ...storageMeta,
      });

      toast({
        title: "Document Uploaded",
        description: storageMeta.storageProvider === "supabase"
          ? `Saved ${docName} to Supabase Storage.`
          : `Saved ${docName} to Document Vault.`,
      });
      setSelectedFile(null);
      setDocName("");
      setDocSummary("");
      setShowUploadDialog(false);
    } catch (err) {
      toast({
        title: "Upload Failed",
        description: err instanceof Error ? err.message : "Could not upload document.",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleOpenPreview = (doc: VaultDocument) => {
    setPreviewFile({
      fileName: doc.name,
      subtitle: `${doc.category ?? "Document"} • ${doc.size} • Published ${doc.publishDate ?? doc.date} by ${doc.uploadedBy}`,
      summary: doc.summary,
      storageProvider: doc.storageProvider,
      bucket: "colony-documents",
      storagePath: doc.storagePath,
      fileUrl: doc.fileUrl,
      mimeType: doc.mimeType,
    });
  };

  const handleDownloadDoc = async (doc: VaultDocument) => {
    const downloaded = await downloadStoredFile({
      fileName: doc.name,
      storageProvider: doc.storageProvider,
      bucket: "colony-documents",
      storagePath: doc.storagePath,
      fileUrl: doc.fileUrl,
    });

    if (!downloaded) {
      downloadFile(
        `${doc.name.replace(/\.pdf$/i, "")}-summary.txt`,
        `Document: ${doc.name}\nUploaded: ${doc.date} by ${doc.uploadedBy}\nSize: ${doc.size}\n\nSummary:\n${doc.summary}\n`,
      );
    }
    toast({ title: "Document Downloaded", description: `Saved ${doc.name}` });
  };

  return (
    <div className="min-h-screen bg-background">
      <AppHeader
        title="Document Vault"
        subtitle="Bylaws, meeting minutes, vendor contracts, and financial audits"
        onUpgradeClick={() => setShowPremiumModal(true)}
        rightSlot={
          can("manage_community") && (
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => (isPremium ? setShowFolderDialog(true) : setShowPremiumModal(true))}
              >
                <FolderPlus className="w-4 h-4 mr-2" />
                New Folder
              </Button>
              <Button
                onClick={() => (isPremium ? handleOpenUpload() : setShowPremiumModal(true))}
              >
                <Upload className="w-4 h-4 mr-2" />
                Upload Document
              </Button>
            </div>
          )
        }
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {!isPremium && (
          <Alert className="mb-6 border-premium bg-premium/5">
            <Crown className="h-4 w-4 text-premium" />
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-foreground">
                <strong>Premium Feature:</strong> Activate Premium (₹500/month) to upload folders & PDFs to Supabase Storage.
              </span>
              <Button size="sm" className="bg-premium hover:bg-premium/90 text-premium-foreground" onClick={() => setShowPremiumModal(true)}>
                Upgrade Now
              </Button>
            </AlertDescription>
          </Alert>
        )}

        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-2xl font-bold">Document Folders</h2>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-44">
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {DOCUMENT_CATEGORIES.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              placeholder="Search documents..."
              className="w-64"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {documentFolders.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              No document folders created yet. Create a folder to organize colony documents.
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {documentFolders.map((folder) => {
              const docs = folder.documents.filter((d) => {
                const matchesSearch = !search.trim() || d.name.toLowerCase().includes(search.toLowerCase());
                const matchesCategory = categoryFilter === "all" || (d.category ?? "Other") === categoryFilter;
                return matchesSearch && matchesCategory;
              });
              return (
                <Card key={folder.id} className="hover:shadow-lg transition-all">
                  <CardHeader>
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center">
                        <FolderOpen className="w-6 h-6 text-primary" />
                      </div>
                      <div>
                        <CardTitle className="text-lg">{folder.name}</CardTitle>
                        <p className="text-sm text-muted-foreground">{folder.documents.length} documents</p>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {docs.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No matching documents in this folder.</p>
                      ) : (
                        docs.map((doc) => (
                          <div
                            key={doc.id}
                            className="flex items-center justify-between p-3 bg-background/50 rounded-lg border border-border"
                          >
                            <div className="flex items-center gap-3 flex-1 min-w-0">
                              <FileText className="w-5 h-5 text-destructive flex-shrink-0" />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                  <p className="font-medium text-sm truncate">{doc.name}</p>
                                  {doc.category && (
                                    <Badge variant="secondary" className="text-[10px]">
                                      {doc.category}
                                    </Badge>
                                  )}
                                  {doc.storageProvider && (
                                    <Badge variant="outline" className="text-[10px]">
                                      {doc.storageProvider === "supabase" ? "Cloud" : "Local"}
                                    </Badge>
                                  )}
                                </div>
                                <p className="text-xs text-muted-foreground">
                                  {doc.size} • {doc.publishDate ?? doc.date} • {doc.uploadedBy}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 p-0"
                                onClick={() => (isPremium ? handleOpenPreview(doc) : setShowPremiumModal(true))}
                                title="Preview"
                              >
                                <Eye className="w-4 h-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 p-0"
                                onClick={() => (isPremium ? handleDownloadDoc(doc) : setShowPremiumModal(true))}
                                title="Download"
                              >
                                <Download className="w-4 h-4" />
                              </Button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </main>

      <Dialog open={showFolderDialog} onOpenChange={setShowFolderDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Document Folder</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateFolder} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Folder Name</Label>
              <Input value={newFolderName} onChange={(e) => setNewFolderName(e.target.value)} required placeholder="e.g., Insurance Policies" />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowFolderDialog(false)}>Cancel</Button>
              <Button type="submit">Create Folder</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={showUploadDialog} onOpenChange={setShowUploadDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upload Colony Document</DialogTitle>
            <DialogDescription>Uploads to Supabase Storage (colony-documents bucket) with local fallback</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUploadDoc} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Target Folder</Label>
              <Select value={uploadFolderId} onValueChange={setUploadFolderId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {documentFolders.map((f) => (
                    <SelectItem key={f.id} value={String(f.id)}>{f.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <FileUploadField
              label="Document File"
              value={selectedFile}
              onChange={(file) => {
                setSelectedFile(file);
                if (file) {
                  setDocName(file.name);
                  setDocSize(`${Math.max(1, Math.round(file.size / 1024))} KB`);
                }
              }}
              accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.csv,.txt"
              hint="Drag and drop AGM minutes, bylaws, circulars, or audits (max 5 MB)"
              disabled={uploading}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Category Tag</Label>
                <Select value={docCategory} onValueChange={(v) => setDocCategory(v as DocumentCategory)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DOCUMENT_CATEGORIES.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Publish Date</Label>
                <Input
                  type="date"
                  value={docPublishDate}
                  onChange={(e) => setDocPublishDate(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Document Title / Filename</Label>
              <Input value={docName} onChange={(e) => setDocName(e.target.value)} required placeholder="e.g., Lift-AMC-2026.pdf" />
            </div>
            <div className="space-y-1.5">
              <Label>Summary</Label>
              <Textarea value={docSummary} onChange={(e) => setDocSummary(e.target.value)} placeholder="Brief summary of contents..." />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowUploadDialog(false)}>Cancel</Button>
              <Button type="submit" disabled={uploading}>{uploading ? "Uploading..." : "Upload"}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <FilePreviewDialog file={previewFile} onClose={() => setPreviewFile(null)} />

      <PremiumModal open={showPremiumModal} onOpenChange={setShowPremiumModal} />
    </div>
  );
};

export default DocumentVault;
