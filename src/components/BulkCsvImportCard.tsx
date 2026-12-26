import { useState } from "react";
import { Download, FileSpreadsheet, CheckCircle2, AlertCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FileUploadField } from "@/components/FileUploadField";
import { parseCsvRows } from "@/lib/csv";
import { downloadCsv } from "@/lib/downloads";
import { Resident, useColony } from "@/context/ColonyContext";
import { useToast } from "@/hooks/use-toast";

type CsvMode = "residents" | "invoices";

interface BulkCsvImportCardProps {
  mode: CsvMode;
  title?: string;
  description?: string;
  onImported?: () => void;
}

type ParsedInvoiceRow = {
  flatNo: string;
  month: string;
  amount: number;
  dueDate?: string;
  status?: "paid" | "pending" | "overdue";
};

export function BulkCsvImportCard({ mode, title, description, onImported }: BulkCsvImportCardProps) {
  const { toast } = useToast();
  const { importResidents, importInvoices } = useColony();
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [residentRows, setResidentRows] = useState<Omit<Resident, "id">[]>([]);
  const [invoiceRows, setInvoiceRows] = useState<ParsedInvoiceRow[]>([]);
  const [skippedCount, setSkippedCount] = useState(0);

  const handleFileSelected = async (file: File | null) => {
    setCsvFile(file);
    setResidentRows([]);
    setInvoiceRows([]);
    setSkippedCount(0);
    if (!file) return;

    const text = await file.text();
    const rows = parseCsvRows(text);
    if (rows.length === 0) return;

    const firstCell = rows[0][0]?.toLowerCase() ?? "";
    const startIdx = firstCell.includes("flat") ? 1 : 0;
    let skipped = 0;

    if (mode === "residents") {
      const parsed: Omit<Resident, "id">[] = [];
      for (let i = startIdx; i < rows.length; i++) {
        const cols = rows[i];
        if (!cols[0] || !cols[1]) {
          skipped++;
          continue;
        }
        const flat = cols[0].toUpperCase();
        parsed.push({
          flatNo: flat,
          block: flat.split("-")[0] || "A",
          name: cols[1],
          phone: cols[2] || "+91 98000 00000",
          email: cols[3] || `${flat.toLowerCase()}@colony.local`,
          residentType: cols[4]?.toLowerCase() === "tenant" ? "tenant" : "owner",
          status:
            cols[5]?.toLowerCase() === "paid"
              ? "paid"
              : cols[5]?.toLowerCase() === "overdue"
              ? "overdue"
              : "pending",
          areaSqFt: Number(cols[6]) || 1200,
          isPremium: false,
        });
      }
      setResidentRows(parsed);
      setSkippedCount(skipped);
    } else {
      const parsed: ParsedInvoiceRow[] = [];
      for (let i = startIdx; i < rows.length; i++) {
        const cols = rows[i];
        const amount = Number(cols[2]);
        if (!cols[0] || !cols[1] || !Number.isFinite(amount) || amount <= 0) {
          skipped++;
          continue;
        }
        const st = cols[4]?.toLowerCase();
        parsed.push({
          flatNo: cols[0].toUpperCase(),
          month: cols[1],
          amount,
          dueDate: cols[3] || undefined,
          status: st === "paid" ? "paid" : st === "overdue" ? "overdue" : "pending",
        });
      }
      setInvoiceRows(parsed);
      setSkippedCount(skipped);
    }
  };

  const validCount = mode === "residents" ? residentRows.length : invoiceRows.length;

  const handleConfirmImport = () => {
    if (validCount === 0) return;
    if (mode === "residents") {
      importResidents(residentRows);
      toast({
        title: "Residents Imported",
        description: `Added ${residentRows.length} residents from ${csvFile?.name}.`,
      });
    } else {
      const created = importInvoices(invoiceRows);
      toast({
        title: created > 0 ? "Invoices Imported" : "No New Invoices Created",
        description:
          created > 0
            ? `Created ${created} maintenance invoices from ${csvFile?.name}.`
            : "All rows matched existing flat + month invoices.",
      });
    }
    setCsvFile(null);
    setResidentRows([]);
    setInvoiceRows([]);
    setSkippedCount(0);
    onImported?.();
  };

  const handleDownloadSample = () => {
    if (mode === "residents") {
      downloadCsv(
        "sample-residents-import.csv",
        ["FlatNo", "Name", "Phone", "Email", "Type", "Status", "AreaSqFt"],
        [
          ["A-101", "Aarav Sharma", "+91 98111 22334", "aarav@colony.local", "owner", "pending", "1250"],
          ["B-204", "Meera Nair", "+91 98222 33445", "meera@colony.local", "tenant", "paid", "1100"],
        ],
      );
    } else {
      downloadCsv(
        "sample-invoices-import.csv",
        ["FlatNo", "Month", "Amount", "DueDate", "Status"],
        [
          ["A-101", "February 2026", "3500", "2026-02-10", "pending"],
          ["B-204", "February 2026", "3200", "2026-02-10", "pending"],
        ],
      );
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-wrap flex-row items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-primary" />
            <CardTitle className="text-lg">
              {title ?? (mode === "residents" ? "Bulk Resident CSV Import" : "Bulk Maintenance Invoice CSV Import")}
            </CardTitle>
          </div>
          <CardDescription className="mt-1">
            {description ??
              (mode === "residents"
                ? "Parse and preview resident rows in your browser before saving to the directory"
                : "Parse and preview monthly maintenance bills in your browser before generating invoices")}
          </CardDescription>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={handleDownloadSample}>
          <Download className="w-4 h-4 mr-1.5" />
          Sample CSV
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <FileUploadField
          label={mode === "residents" ? "Residents CSV File" : "Monthly Invoices CSV File"}
          value={csvFile}
          onChange={handleFileSelected}
          accept=".csv"
          hint={
            mode === "residents"
              ? "Columns: FlatNo, Name, Phone, Email, Type, Status, AreaSqFt (max 5 MB)"
              : "Columns: FlatNo, Month, Amount, DueDate (optional), Status (optional) (max 5 MB)"
          }
        />

        {csvFile && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="bg-success/10 text-success border-success/20">
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                  {validCount} valid rows ready
                </Badge>
                {skippedCount > 0 && (
                  <Badge variant="outline" className="text-destructive border-destructive/30">
                    <AlertCircle className="w-3.5 h-3.5 mr-1" />
                    {skippedCount} invalid rows skipped
                  </Badge>
                )}
              </div>
              <Button type="button" size="sm" disabled={validCount === 0} onClick={handleConfirmImport}>
                Import {validCount} {mode === "residents" ? "Residents" : "Invoices"}
              </Button>
            </div>

            {validCount > 0 && (
              <div className="rounded-lg border border-border overflow-hidden">
                <Table>
                  <TableHeader>
                    {mode === "residents" ? (
                      <TableRow>
                        <TableHead>Flat</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Phone</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Sq.Ft</TableHead>
                      </TableRow>
                    ) : (
                      <TableRow>
                        <TableHead>Flat</TableHead>
                        <TableHead>Month</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Due Date</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    )}
                  </TableHeader>
                  <TableBody>
                    {mode === "residents"
                      ? residentRows.slice(0, 5).map((r, idx) => (
                          <TableRow key={idx}>
                            <TableCell className="font-medium">{r.flatNo}</TableCell>
                            <TableCell>{r.name}</TableCell>
                            <TableCell className="text-xs text-muted-foreground">{r.phone}</TableCell>
                            <TableCell className="capitalize">{r.residentType}</TableCell>
                            <TableCell>{r.areaSqFt}</TableCell>
                          </TableRow>
                        ))
                      : invoiceRows.slice(0, 5).map((inv, idx) => (
                          <TableRow key={idx}>
                            <TableCell className="font-medium">{inv.flatNo}</TableCell>
                            <TableCell>{inv.month}</TableCell>
                            <TableCell>₹{inv.amount.toLocaleString()}</TableCell>
                            <TableCell className="text-xs text-muted-foreground">{inv.dueDate ?? "Default due day"}</TableCell>
                            <TableCell className="uppercase text-xs">{inv.status}</TableCell>
                          </TableRow>
                        ))}
                  </TableBody>
                </Table>
                {validCount > 5 && (
                  <p className="text-xs text-muted-foreground px-3 py-2 bg-muted/30 border-t border-border">
                    Showing first 5 of {validCount} parsed rows.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
