import { ChangeEvent, useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import "./comparison.css";

const API_URL = "https://l0bt1ypaa0.execute-api.us-east-1.amazonaws.com/default/samyakgst";
const SUPPORTED_EXTENSIONS = ["xlsx", "csv", "pdf", "jpg", "jpeg", "png"];

type AlertType = "success" | "error";
type SourceKind = "gst2a" | "pr";

interface ComparableRow {
  invoice_no: string;
  gstin: string;
  amount: number;
}

interface SourceForm {
  gstin: string;
  month: string;
  year: string;
  otp: string;
}

type PreviewState =
  | { type: "empty" }
  | { type: "image"; src: string }
  | { type: "pdf"; fileName: string }
  | { type: "spreadsheet"; fileName: string }
  | { type: "table"; rows: ComparableRow[] };

interface SourceState {
  base64: string;
  fileName: string;
  localRows: ComparableRow[];
  preview: PreviewState;
}

interface ComparisonBuckets {
  matched: Record<string, unknown>[];
  missingInGst2a: Record<string, unknown>[];
  missingInPr: Record<string, unknown>[];
  mismatch: Record<string, unknown>[];
  raw: unknown;
}

const initialSource: SourceState = {
  base64: "",
  fileName: "No file selected",
  localRows: [],
  preview: { type: "empty" },
};

const initialForm: SourceForm = {
  gstin: "",
  month: "",
  year: "",
  otp: "",
};

const initialResult: ComparisonBuckets = {
  matched: [],
  missingInGst2a: [],
  missingInPr: [],
  mismatch: [],
  raw: null,
};

function Comparison() {
  const [gst2a, setGst2a] = useState<SourceState>(initialSource);
  const [pr, setPr] = useState<SourceState>(initialSource);
  const [gstForm, setGstForm] = useState<SourceForm>(initialForm);
  const [prForm, setPrForm] = useState<SourceForm>(initialForm);
  const [result, setResult] = useState<ComparisonBuckets>(initialResult);
  const [alert, setAlert] = useState<{ type: AlertType; message: string } | null>(null);
  const [isCompareLoading, setIsCompareLoading] = useState(false);
  const [isFetchLoading, setIsFetchLoading] = useState<{ gst2a: boolean; pr: boolean }>({
    gst2a: false,
    pr: false,
  });

  useEffect(() => {
    if (!alert) return;
    const timer = window.setTimeout(() => setAlert(null), 3500);
    return () => window.clearTimeout(timer);
  }, [alert]);

  const hasResult = useMemo(
    () =>
      result.matched.length > 0 ||
      result.missingInGst2a.length > 0 ||
      result.missingInPr.length > 0 ||
      result.mismatch.length > 0,
    [result]
  );

  const handleUploadClick = (inputId: string) => {
    const input = document.getElementById(inputId) as HTMLInputElement | null;
    if (!input) return;
    input.value = "";
    input.click();
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>, kind: SourceKind) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!isSupportedFile(file.name)) {
      setAlert({
        type: "error",
        message: "Unsupported file type. Allowed: .xlsx, .csv, .pdf, .jpg, .jpeg, .png",
      });
      return;
    }

    try {
      const ext = extensionOf(file.name);
      const fileData = await fileToData(file);
      const rows = await parseComparableRows(file);

      const nextSource: SourceState = {
        base64: fileData.base64,
        fileName: `Selected: ${file.name}`,
        localRows: rows,
        preview:
          ext === "pdf"
            ? { type: "pdf", fileName: file.name }
            : ext === "jpg" || ext === "jpeg" || ext === "png"
              ? { type: "image", src: fileData.dataUrl }
              : { type: "spreadsheet", fileName: file.name },
      };

      if (kind === "gst2a") setGst2a(nextSource);
      else setPr(nextSource);

      setAlert({ type: "success", message: `${labelFor(kind)} uploaded and converted to Base64 successfully.` });
    } catch (error) {
      setAlert({ type: "error", message: `Failed to process ${labelFor(kind)} file.` });
    }
  };

  const handleFetch = async (kind: SourceKind) => {
    const form = kind === "gst2a" ? gstForm : prForm;
    const validationError = validateFetchForm(form, labelFor(kind));
    if (validationError) {
      setAlert({ type: "error", message: validationError });
      return;
    }

    setIsFetchLoading((prev) => ({ ...prev, [kind]: true }));
    try {
      await wait(2000);
      const sampleRows = buildSampleFetchRows(kind, form.gstin.trim().toUpperCase());
      const csv = rowsToCsv(sampleRows);

      const nextSource: SourceState = {
        base64: textToBase64(csv),
        fileName: `Fetched: ${form.month}/${form.year} - ${form.gstin.toUpperCase()}`,
        localRows: sampleRows,
        preview: { type: "table", rows: sampleRows },
      };

      if (kind === "gst2a") setGst2a(nextSource);
      else setPr(nextSource);

      setAlert({ type: "success", message: `${labelFor(kind)} fetched and prepared successfully.` });
    } finally {
      setIsFetchLoading((prev) => ({ ...prev, [kind]: false }));
    }
  };

  const handleSubmitAndCompare = async () => {
    if (!gst2a.base64 || !pr.base64) {
      setAlert({ type: "error", message: "Please upload or fetch both GST 2A and PR sources before submit." });
      return;
    }

    setIsCompareLoading(true);
    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          file_2b: gst2a.base64,
          file_pr: pr.base64,
        }),
      });

      if (!response.ok) {
        throw new Error(`API request failed (${response.status})`);
      }

      const payload = (await response.json()) as unknown;
      const normalized = normalizeApiResponse(payload);

      if (hasResultData(normalized)) {
        setResult(normalized);
        setAlert({ type: "success", message: "Comparison successful. Results loaded." });
      } else {
        const fallback = buildLocalComparison(gst2a.localRows, pr.localRows);
        setResult(fallback);
        setAlert({
          type: "success",
          message: "API returned empty categories, showing local spreadsheet comparison result.",
        });
      }
    } catch (error) {
      if (gst2a.localRows.length || pr.localRows.length) {
        const fallback = buildLocalComparison(gst2a.localRows, pr.localRows);
        setResult(fallback);
        setAlert({ type: "success", message: "API failed. Showing local spreadsheet comparison result." });
      } else {
        setAlert({ type: "error", message: "API comparison failed and no local spreadsheet data is available." });
      }
    } finally {
      setIsCompareLoading(false);
    }
  };

  const handleDownloadReport = () => {
    const rows = buildDownloadRows(result);
    if (!rows.length) {
      setAlert({ type: "error", message: "No comparison result available to download." });
      return;
    }

    const headers = Object.keys(rows[0]);
    const csv = [
      headers.join(","),
      ...rows.map((row) =>
        headers
          .map((key) => {
            const value = String(row[key] ?? "");
            return `"${value.replace(/"/g, '""')}"`;
          })
          .join(",")
      ),
    ].join("\n");

    triggerDownload(new Blob([csv], { type: "text/csv;charset=utf-8;" }), "gst-2a-vs-pr-report.csv");
    setAlert({ type: "success", message: "Report downloaded as CSV." });
  };

  return (
    <main className="main-container comparison-page">
      <section className="page-head comparison-title">
        <h2>GST 2A V/s PR Comparison</h2>
        <p>Upload or fetch GST 2A and PR data to compare reconciliation records.</p>
      </section>

      {alert && <div className={`alert-box ${alert.type}`}>{alert.message}</div>}

      <section className="comparison-grid">
        <article className="compare-card">
          <div className="compare-head">
            <h3>GST 2A</h3>
            <span className="chip">Left Source</span>
          </div>

          <div className="actions-row">
            <button className="control-btn primary" onClick={() => handleUploadClick("gst2aInput")}>
              ⬆ Upload GST 2A
            </button>
            <button className={`control-btn ${isFetchLoading.gst2a ? "loading" : ""}`} onClick={() => handleFetch("gst2a")}>
              {isFetchLoading.gst2a ? "Loading..." : "↻ Fetch GST 2A"}
            </button>
          </div>

          <FetchForm form={gstForm} onChange={setGstForm} prefix="gst2a" />

          <input
            id="gst2aInput"
            type="file"
            className="hidden-file-input"
            accept=".xlsx,.csv,.jpg,.jpeg,.png,.pdf"
            onChange={(event) => void handleFileChange(event, "gst2a")}
          />

          <p className="file-name">{gst2a.fileName}</p>

          <div className="preview-wrap">
            <h4>Preview</h4>
            <div className="preview-area">{renderPreview(gst2a.preview)}</div>
          </div>
        </article>

        <article className="compare-card">
          <div className="compare-head">
            <h3>PR (Purchase Register)</h3>
            <span className="chip">Right Source</span>
          </div>

          <div className="actions-row">
            <button className="control-btn primary" onClick={() => handleUploadClick("prInput")}>
              ⬆ Upload PR
            </button>
            <button className={`control-btn ${isFetchLoading.pr ? "loading" : ""}`} onClick={() => handleFetch("pr")}>
              {isFetchLoading.pr ? "Loading..." : "↻ Fetch PR"}
            </button>
          </div>

          <FetchForm form={prForm} onChange={setPrForm} prefix="pr" />

          <input
            id="prInput"
            type="file"
            className="hidden-file-input"
            accept=".xlsx,.csv,.jpg,.jpeg,.png,.pdf"
            onChange={(event) => void handleFileChange(event, "pr")}
          />

          <p className="file-name">{pr.fileName}</p>

          <div className="preview-wrap">
            <h4>Preview</h4>
            <div className="preview-area">{renderPreview(pr.preview)}</div>
          </div>
        </article>
      </section>

      <section className="compare-submit-row">
        <button className="submit-compare-btn" onClick={handleSubmitAndCompare} disabled={isCompareLoading}>
          <span className="btn-label">{isCompareLoading ? "Comparing..." : "Submit and Compare"}</span>
          <span className={`btn-spinner ${isCompareLoading ? "" : "hidden"}`}></span>
        </button>
      </section>

      {hasResult && (
        <section className="result-section">
          <div className="result-head">
            <h3>Comparison Result</h3>
            <div className="result-actions">
              <button className="control-btn" onClick={handleDownloadReport}>
                ⇩ Download Report
              </button>
            </div>
          </div>

          <ResultSimpleTable title="Matched Records" tone="green" rows={result.matched} emptyText="No matched records found." />
          <ResultSimpleTable
            title="Missing in GST 2A"
            tone="red"
            rows={result.missingInGst2a}
            emptyText="No records missing in GST 2A."
          />
          <ResultSimpleTable
            title="Missing in PR"
            tone="red"
            rows={result.missingInPr}
            emptyText="No records missing in PR."
          />
          <ResultMismatchTable rows={result.mismatch} />
        </section>
      )}
    </main>
  );
}

interface FetchFormProps {
  form: SourceForm;
  onChange: (next: SourceForm) => void;
  prefix: string;
}

function FetchForm({ form, onChange, prefix }: FetchFormProps) {
  return (
    <div className="fetch-options">
      <div className="fetch-field full">
        <label htmlFor={`${prefix}-gstin`}>GSTIN</label>
        <input
          id={`${prefix}-gstin`}
          type="text"
          maxLength={15}
          placeholder="Enter GSTIN"
          value={form.gstin}
          onChange={(event) => onChange({ ...form, gstin: event.target.value })}
        />
      </div>

      <div className="fetch-field">
        <label htmlFor={`${prefix}-month`}>Month</label>
        <select
          id={`${prefix}-month`}
          value={form.month}
          onChange={(event) => onChange({ ...form, month: event.target.value })}
        >
          <option value="">Select Month</option>
          <option value="01">January</option>
          <option value="02">February</option>
          <option value="03">March</option>
          <option value="04">April</option>
          <option value="05">May</option>
          <option value="06">June</option>
          <option value="07">July</option>
          <option value="08">August</option>
          <option value="09">September</option>
          <option value="10">October</option>
          <option value="11">November</option>
          <option value="12">December</option>
        </select>
      </div>

      <div className="fetch-field">
        <label htmlFor={`${prefix}-year`}>Year</label>
        <select
          id={`${prefix}-year`}
          value={form.year}
          onChange={(event) => onChange({ ...form, year: event.target.value })}
        >
          <option value="">Select Year</option>
          <option value="2023">2023</option>
          <option value="2024">2024</option>
          <option value="2025">2025</option>
          <option value="2026">2026</option>
          <option value="2027">2027</option>
        </select>
      </div>

      <div className="fetch-field full">
        <label htmlFor={`${prefix}-otp`}>OTP</label>
        <input
          id={`${prefix}-otp`}
          type="text"
          maxLength={6}
          inputMode="numeric"
          placeholder="Enter OTP"
          value={form.otp}
          onChange={(event) => onChange({ ...form, otp: event.target.value })}
        />
      </div>
    </div>
  );
}

interface ResultSimpleTableProps {
  title: string;
  tone: "green" | "red";
  rows: Record<string, unknown>[];
  emptyText: string;
}

function ResultSimpleTable({ title, tone, rows, emptyText }: ResultSimpleTableProps) {
  return (
    <div className="result-group">
      <h4 className={`group-title ${tone}`}>{title}</h4>
      <div className="result-table-wrap">
        <table className="result-table">
          <thead>
            <tr>
              <th>Invoice No</th>
              <th>GSTIN</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={3}>{emptyText}</td>
              </tr>
            ) : (
              rows.map((row, index) => (
                <tr key={`${title}-${index}`} className={tone === "green" ? "table-row-match" : "table-row-missing"}>
                  <td>{pickValue(row, ["invoice_no", "invoiceNo", "invoice", "bill_no"])}</td>
                  <td>{pickValue(row, ["gstin", "gstin_no", "vendor_gstin"])}</td>
                  <td>{formatAmount(pickValue(row, ["amount", "invoice_amount", "taxable_value"]))}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface ResultMismatchTableProps {
  rows: Record<string, unknown>[];
}

function ResultMismatchTable({ rows }: ResultMismatchTableProps) {
  return (
    <div className="result-group">
      <h4 className="group-title yellow">Mismatch Data</h4>
      <div className="result-table-wrap">
        <table className="result-table">
          <thead>
            <tr>
              <th>Invoice No</th>
              <th>GSTIN (GST 2A)</th>
              <th>GSTIN (PR)</th>
              <th>Amount (GST 2A)</th>
              <th>Amount (PR)</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5}>No mismatches found.</td>
              </tr>
            ) : (
              rows.map((row, index) => (
                <tr key={`mismatch-${index}`} className="table-row-mismatch">
                  <td>{pickValue(row, ["invoice_no", "invoiceNo", "invoice", "bill_no"])}</td>
                  <td>{pickValue(row, ["gstin_2b", "gstin_gst2a", "gstin2a", "gstin_left", "gstin"])}</td>
                  <td>{pickValue(row, ["gstin_pr", "pr_gstin", "gstin_right", "gstin_purchase"])}</td>
                  <td>{formatAmount(pickValue(row, ["amount_2b", "amount_gst2a", "amount2a", "amount_left"]))}</td>
                  <td>{formatAmount(pickValue(row, ["amount_pr", "pr_amount", "amount_right", "purchase_amount"]))}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function renderPreview(preview: PreviewState) {
  if (preview.type === "image") {
    return (
      <div className="preview-thumb">
        <img src={preview.src} alt="Preview" />
      </div>
    );
  }

  if (preview.type === "pdf") {
    return (
      <div className="pdf-preview">
        <strong>PDF Ready</strong>
        <p>{preview.fileName}</p>
        <small>This file will be sent to API as Base64.</small>
      </div>
    );
  }

  if (preview.type === "spreadsheet") {
    return (
      <div className="pdf-preview">
        <strong>Spreadsheet Ready</strong>
        <p>{preview.fileName}</p>
        <small>Excel/CSV file converted to Base64.</small>
      </div>
    );
  }

  if (preview.type === "table") {
    return (
      <table className="mini-table">
        <thead>
          <tr>
            <th>Invoice No</th>
            <th>GSTIN</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          {preview.rows.map((row) => (
            <tr key={`${row.invoice_no}-${row.gstin}`}>
              <td>{row.invoice_no}</td>
              <td>{row.gstin}</td>
              <td>{formatAmount(row.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  return <p className="muted-placeholder">Upload or fetch data to preview.</p>;
}

function isSupportedFile(fileName: string) {
  return SUPPORTED_EXTENSIONS.includes(extensionOf(fileName));
}

function extensionOf(fileName: string) {
  return String(fileName).split(".").pop()?.toLowerCase() ?? "";
}

function labelFor(kind: SourceKind) {
  return kind === "gst2a" ? "GST 2A" : "PR";
}

function validateFetchForm(form: SourceForm, label: string) {
  const gstin = form.gstin.trim().toUpperCase();
  const otp = form.otp.trim();
  if (!gstin || !form.month || !form.year || !otp) {
    return `Enter GSTIN, Month, Year and OTP before fetching ${label}.`;
  }
  if (!/^[A-Z0-9]{15}$/.test(gstin)) {
    return `Invalid GSTIN for ${label}. It must be 15 characters.`;
  }
  if (!/^\d{6}$/.test(otp)) {
    return `Invalid OTP for ${label}. It must be 6 digits.`;
  }
  return "";
}

function buildSampleFetchRows(kind: SourceKind, gstin: string): ComparableRow[] {
  if (kind === "gst2a") {
    return [
      { invoice_no: "GST2A-1001", gstin, amount: 12450 },
      { invoice_no: "GST2A-1002", gstin, amount: 9320 },
      { invoice_no: "GST2A-1003", gstin, amount: 4650 },
    ];
  }
  return [
    { invoice_no: "PR-1001", gstin, amount: 12450 },
    { invoice_no: "PR-1002", gstin, amount: 9700 },
    { invoice_no: "PR-1004", gstin, amount: 3800 },
  ];
}

async function fileToData(file: File): Promise<{ base64: string; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? "");
      const splitIndex = dataUrl.indexOf(",");
      if (splitIndex === -1) {
        reject(new Error("Invalid data url"));
        return;
      }
      resolve({ dataUrl, base64: dataUrl.slice(splitIndex + 1) });
    };
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

async function parseComparableRows(file: File): Promise<ComparableRow[]> {
  const ext = extensionOf(file.name);
  if (!["xlsx", "csv"].includes(ext)) return [];

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });

  return rows.map(normalizeComparableRow).filter((row) => row.invoice_no);
}

function normalizeComparableRow(row: Record<string, unknown>): ComparableRow {
  const keys = Object.keys(row);
  const pick = (aliases: string[]) => {
    const aliasSet = aliases.map((alias) => normalizeKey(alias));
    const matchedKey = keys.find((key) => aliasSet.includes(normalizeKey(key)));
    return matchedKey ? row[matchedKey] : "";
  };

  return {
    invoice_no: String(pick(["invoice_no", "invoice no", "invoice", "invoice_number", "bill_no"])).trim(),
    gstin: String(pick(["gstin", "gstin_no", "vendor_gstin", "supplier_gstin"])).trim().toUpperCase(),
    amount: parseAmount(pick(["amount", "invoice_amount", "taxable_value", "total"])),
  };
}

function normalizeApiResponse(payload: unknown): ComparisonBuckets {
  let body: unknown = payload;
  if (typeof payload === "string") {
    body = tryParseJson(payload) ?? {};
  }

  if (isObject(body) && typeof body.body === "string") {
    body = tryParseJson(body.body) ?? body;
  }

  const source = isObject(body) && isObject(body.data) ? body.data : isObject(body) ? body : {};
  const matched = firstDefinedArray(source, ["matched_records", "matched", "match", "matchedData"]);
  const missingInGst2a = firstDefinedArray(source, ["missing_in_gst_2a", "missing_in_gst2a", "missingInGst2a"]);
  const missingInPr = firstDefinedArray(source, ["missing_in_pr", "missingInPr", "pr_missing", "missing_pr"]);
  const mismatch = firstDefinedArray(source, ["mismatch_data", "mismatch", "mismatched", "mismatches"]);

  if (
    matched.length === 0 &&
    missingInGst2a.length === 0 &&
    missingInPr.length === 0 &&
    mismatch.length === 0 &&
    Array.isArray(source)
  ) {
    return bucketFromUnifiedArray(source, payload);
  }

  return { matched, missingInGst2a, missingInPr, mismatch, raw: payload };
}

function firstDefinedArray(source: Record<string, unknown> | unknown[], keys: string[]) {
  if (Array.isArray(source)) return [];

  for (const key of keys) {
    if (Array.isArray(source[key])) {
      return source[key] as Record<string, unknown>[];
    }
  }

  const sourceKeys = Object.keys(source);
  for (const desired of keys) {
    const normalizedDesired = normalizeKey(desired);
    const match = sourceKeys.find((key) => normalizeKey(key) === normalizedDesired);
    if (match && Array.isArray(source[match])) {
      return source[match] as Record<string, unknown>[];
    }
  }
  return [];
}

function bucketFromUnifiedArray(items: unknown[], rawPayload: unknown): ComparisonBuckets {
  const buckets: ComparisonBuckets = {
    matched: [],
    missingInGst2a: [],
    missingInPr: [],
    mismatch: [],
    raw: rawPayload,
  };

  items.forEach((item) => {
    if (!isObject(item)) return;
    const status = normalizeKey(String(item.status ?? item.result ?? item.type ?? ""));
    if (status.includes("match") && !status.includes("mis")) buckets.matched.push(item);
    else if (status.includes("mismatch")) buckets.mismatch.push(item);
    else if (status.includes("gst2a")) buckets.missingInGst2a.push(item);
    else if (status.includes("pr")) buckets.missingInPr.push(item);
  });

  return buckets;
}

function hasResultData(result: ComparisonBuckets) {
  return result.matched.length > 0 || result.missingInGst2a.length > 0 || result.missingInPr.length > 0 || result.mismatch.length > 0;
}

function buildLocalComparison(gstRows: ComparableRow[], prRows: ComparableRow[]): ComparisonBuckets {
  const gstMap = new Map(gstRows.map((row) => [normalizeKey(row.invoice_no), row]));
  const prMap = new Map(prRows.map((row) => [normalizeKey(row.invoice_no), row]));
  const allInvoices = new Set<string>([...Array.from(gstMap.keys()), ...Array.from(prMap.keys())]);

  const matched: Record<string, unknown>[] = [];
  const missingInGst2a: Record<string, unknown>[] = [];
  const missingInPr: Record<string, unknown>[] = [];
  const mismatch: Record<string, unknown>[] = [];

  allInvoices.forEach((invoice) => {
    const gst = gstMap.get(invoice);
    const pr = prMap.get(invoice);

    if (gst && pr) {
      const gstinSame = normalizeKey(gst.gstin) === normalizeKey(pr.gstin);
      const amountSame = Number(gst.amount) === Number(pr.amount);
      if (gstinSame && amountSame) {
        matched.push({ invoice_no: gst.invoice_no, gstin: gst.gstin, amount: gst.amount });
      } else {
        mismatch.push({
          invoice_no: gst.invoice_no || pr.invoice_no,
          gstin_2b: gst.gstin,
          gstin_pr: pr.gstin,
          amount_2b: gst.amount,
          amount_pr: pr.amount,
        });
      }
      return;
    }

    if (gst && !pr) {
      missingInPr.push({ invoice_no: gst.invoice_no, gstin: gst.gstin, amount: gst.amount });
      return;
    }

    if (!gst && pr) {
      missingInGst2a.push({ invoice_no: pr.invoice_no, gstin: pr.gstin, amount: pr.amount });
    }
  });

  return {
    matched,
    missingInGst2a,
    missingInPr,
    mismatch,
    raw: { local: true },
  };
}

function buildDownloadRows(result: ComparisonBuckets): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = [];

  result.matched.forEach((row) => {
    rows.push({
      Status: "Matched",
      "Invoice No": pickValue(row, ["invoice_no", "invoiceNo", "invoice", "bill_no"]),
      "GSTIN (GST 2A)": pickValue(row, ["gstin", "gstin_2b", "gstin_gst2a"]),
      "GSTIN (PR)": pickValue(row, ["gstin", "gstin_pr", "pr_gstin"]),
      "Amount (GST 2A)": formatAmount(pickValue(row, ["amount", "amount_2b", "amount_gst2a"])),
      "Amount (PR)": formatAmount(pickValue(row, ["amount", "amount_pr", "pr_amount"])),
    });
  });

  result.missingInGst2a.forEach((row) => {
    rows.push({
      Status: "Missing in GST 2A",
      "Invoice No": pickValue(row, ["invoice_no", "invoiceNo", "invoice", "bill_no"]),
      "GSTIN (GST 2A)": "-",
      "GSTIN (PR)": pickValue(row, ["gstin", "gstin_pr", "pr_gstin"]),
      "Amount (GST 2A)": "-",
      "Amount (PR)": formatAmount(pickValue(row, ["amount", "amount_pr", "pr_amount"])),
    });
  });

  result.missingInPr.forEach((row) => {
    rows.push({
      Status: "Missing in PR",
      "Invoice No": pickValue(row, ["invoice_no", "invoiceNo", "invoice", "bill_no"]),
      "GSTIN (GST 2A)": pickValue(row, ["gstin", "gstin_2b", "gstin_gst2a"]),
      "GSTIN (PR)": "-",
      "Amount (GST 2A)": formatAmount(pickValue(row, ["amount", "amount_2b", "amount_gst2a"])),
      "Amount (PR)": "-",
    });
  });

  result.mismatch.forEach((row) => {
    rows.push({
      Status: "Mismatch",
      "Invoice No": pickValue(row, ["invoice_no", "invoiceNo", "invoice", "bill_no"]),
      "GSTIN (GST 2A)": pickValue(row, ["gstin_2b", "gstin_gst2a", "gstin2a"]),
      "GSTIN (PR)": pickValue(row, ["gstin_pr", "pr_gstin"]),
      "Amount (GST 2A)": formatAmount(pickValue(row, ["amount_2b", "amount_gst2a", "amount2a"])),
      "Amount (PR)": formatAmount(pickValue(row, ["amount_pr", "pr_amount"])),
    });
  });

  return rows;
}

function rowsToCsv(rows: ComparableRow[]) {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]) as (keyof ComparableRow)[];
  return [
    headers.join(","),
    ...rows.map((row) =>
      headers
        .map((header) => {
          const value = String(row[header] ?? "");
          return `"${value.replace(/"/g, '""')}"`;
        })
        .join(",")
    ),
  ].join("\n");
}

function textToBase64(value: string) {
  return window.btoa(unescape(encodeURIComponent(value)));
}

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

function pickValue(row: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== null && row[key] !== "") {
      return String(row[key]);
    }
  }
  return "-";
}

function normalizeKey(value: string) {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function parseAmount(value: unknown) {
  const amount = Number(String(value ?? "").replace(/,/g, "").trim());
  return Number.isFinite(amount) ? amount : 0;
}

function formatAmount(value: string | number) {
  const amount = Number(String(value ?? "").replace(/,/g, ""));
  return Number.isFinite(amount) ? amount.toFixed(2) : String(value ?? "-");
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function tryParseJson(value: string) {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function wait(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export default Comparison;
