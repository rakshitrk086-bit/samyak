const API_URL = "https://l0bt1ypaa0.execute-api.us-east-1.amazonaws.com/default/samyakgst";
const SUPPORTED_EXTENSIONS = ["xlsx", "csv", "pdf", "jpg", "jpeg", "png"];

const state = {
  file_2b: "",
  file_pr: "",
  localRows: {
    gst2a: [],
    pr: [],
  },
  result: {
    matched: [],
    missingInGst2a: [],
    missingInPr: [],
    mismatch: [],
    raw: null,
  },
};

const refs = {
  alertBox: document.getElementById("alertBox"),
  submitCompareBtn: document.getElementById("submitCompareBtn"),
  submitCompareSpinner: document.querySelector("#submitCompareBtn .btn-spinner"),
  submitCompareLabel: document.querySelector("#submitCompareBtn .btn-label"),
  resultSection: document.getElementById("resultSection"),
  downloadCsvBtn: document.getElementById("downloadCsvBtn"),
  gst2aInput: document.getElementById("gst2aInput"),
  prInput: document.getElementById("prInput"),
  uploadGst2aBtn: document.getElementById("uploadGst2aBtn"),
  uploadPrBtn: document.getElementById("uploadPrBtn"),
  fetchGst2aBtn: document.getElementById("fetchGst2aBtn"),
  fetchPrBtn: document.getElementById("fetchPrBtn"),
  gst2aFileName: document.getElementById("gst2aFileName"),
  prFileName: document.getElementById("prFileName"),
  gst2aPreview: document.getElementById("gst2aPreview"),
  prPreview: document.getElementById("prPreview"),
  gst2aFetchGstin: document.getElementById("gst2aFetchGstin"),
  gst2aFetchMonth: document.getElementById("gst2aFetchMonth"),
  gst2aFetchYear: document.getElementById("gst2aFetchYear"),
  gst2aFetchOtp: document.getElementById("gst2aFetchOtp"),
  prFetchGstin: document.getElementById("prFetchGstin"),
  prFetchMonth: document.getElementById("prFetchMonth"),
  prFetchYear: document.getElementById("prFetchYear"),
  prFetchOtp: document.getElementById("prFetchOtp"),
  matchedBody: document.getElementById("matchedBody"),
  missingGst2aBody: document.getElementById("missingGst2aBody"),
  missingPrBody: document.getElementById("missingPrBody"),
  mismatchBody: document.getElementById("mismatchBody"),
};

bindUpload({
  uploadButton: refs.uploadGst2aBtn,
  fileInput: refs.gst2aInput,
  fileNameEl: refs.gst2aFileName,
  previewEl: refs.gst2aPreview,
  storageKey: "file_2b",
  rowsKey: "gst2a",
  label: "GST 2A",
});

bindUpload({
  uploadButton: refs.uploadPrBtn,
  fileInput: refs.prInput,
  fileNameEl: refs.prFileName,
  previewEl: refs.prPreview,
  storageKey: "file_pr",
  rowsKey: "pr",
  label: "PR",
});

refs.submitCompareBtn.addEventListener("click", handleSubmitAndCompare);
refs.downloadCsvBtn.addEventListener("click", downloadReportCsv);
refs.fetchGst2aBtn.addEventListener("click", () => handleFetchSource("gst2a"));
refs.fetchPrBtn.addEventListener("click", () => handleFetchSource("pr"));

function bindUpload(config) {
  const { uploadButton, fileInput, fileNameEl, previewEl, storageKey, rowsKey, label } = config;

  uploadButton.addEventListener("click", () => {
    fileInput.value = "";
    fileInput.click();
  });

  fileInput.addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    if (!isSupportedFile(file.name)) {
      showAlert("Unsupported file type. Allowed: .xlsx, .csv, .pdf, .jpg, .png", "error");
      return;
    }

    try {
      const base64 = await fileToPureBase64(file);
      state[storageKey] = base64;
      state.localRows[rowsKey] = await parseComparableRows(file);
      fileNameEl.textContent = `Selected: ${file.name}`;
      renderPreview(previewEl, file);
      showAlert(`${label} uploaded and converted to Base64 successfully.`, "success");
    } catch (error) {
      showAlert(`Failed to process ${label} file: ${error.message}`, "error");
    }
  });
}

async function handleFetchSource(kind) {
  const isGst = kind === "gst2a";
  const refsForKind = isGst
    ? {
        button: refs.fetchGst2aBtn,
        gstin: refs.gst2aFetchGstin,
        month: refs.gst2aFetchMonth,
        year: refs.gst2aFetchYear,
        otp: refs.gst2aFetchOtp,
        fileNameEl: refs.gst2aFileName,
        previewEl: refs.gst2aPreview,
        storageKey: "file_2b",
        label: "GST 2A",
      }
    : {
        button: refs.fetchPrBtn,
        gstin: refs.prFetchGstin,
        month: refs.prFetchMonth,
        year: refs.prFetchYear,
        otp: refs.prFetchOtp,
        fileNameEl: refs.prFileName,
        previewEl: refs.prPreview,
        storageKey: "file_pr",
        label: "PR",
      };

  const gstin = String(refsForKind.gstin.value || "")
    .trim()
    .toUpperCase();
  const month = String(refsForKind.month.value || "").trim();
  const year = String(refsForKind.year.value || "").trim();
  const otp = String(refsForKind.otp.value || "").trim();

  if (!gstin || !month || !year || !otp) {
    showAlert(`Enter GSTIN, Month, Year and OTP before fetching ${refsForKind.label}.`, "error");
    return;
  }
  if (!/^[A-Z0-9]{15}$/.test(gstin)) {
    showAlert(`Invalid GSTIN for ${refsForKind.label}. It must be 15 characters.`, "error");
    return;
  }
  if (!/^\d{6}$/.test(otp)) {
    showAlert(`Invalid OTP for ${refsForKind.label}. It must be 6 digits.`, "error");
    return;
  }

  refsForKind.button.classList.add("loading");
  refsForKind.button.textContent = "Loading...";
  try {
    await wait(2000);
    const sampleRows = buildSampleFetchRows(kind, gstin);
    const csv = rowsToCsv(sampleRows);
    state[refsForKind.storageKey] = textToBase64(csv);
    state.localRows[kind] = sampleRows.map((row) => ({ ...row }));
    refsForKind.fileNameEl.textContent = `Fetched: ${month}/${year} - ${gstin}`;
    refsForKind.previewEl.innerHTML = buildPreviewTable(sampleRows);
    showAlert(`${refsForKind.label} fetched and prepared successfully.`, "success");
  } finally {
    refsForKind.button.classList.remove("loading");
    refsForKind.button.textContent = isGst ? "↻ Fetch GST 2A" : "↻ Fetch PR";
  }
}

async function handleSubmitAndCompare() {
  if (!state.file_2b || !state.file_pr) {
    showAlert("Please upload both GST 2A and PR files before submit.", "error");
    return;
  }

  toggleCompareLoading(true);

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        file_2b: state.file_2b,
        file_pr: state.file_pr,
      }),
    });

    if (!response.ok) {
      throw new Error(`API request failed (${response.status})`);
    }

    const responseJson = await response.json();
    const normalized = normalizeApiResponse(responseJson);
    if (hasResultData(normalized)) {
      state.result = normalized;
    } else {
      state.result = buildLocalComparison();
      showAlert("API returned empty comparison groups, showing local comparison result.", "success");
    }
    refs.resultSection.classList.remove("hidden");
    renderResults(state.result);
    if (hasResultData(normalized)) {
      showAlert("Comparison successful. Results loaded.", "success");
    }
  } catch (error) {
    if (canLocalCompare()) {
      state.result = buildLocalComparison();
      refs.resultSection.classList.remove("hidden");
      renderResults(state.result);
      showAlert(`API failed (${error.message}). Showing local comparison result.`, "success");
    } else {
      showAlert(`API comparison failed: ${error.message}`, "error");
    }
  } finally {
    toggleCompareLoading(false);
  }
}

function normalizeApiResponse(payload) {
  let body = payload;
  if (typeof payload === "string") {
    body = tryParseJson(payload) ?? {};
  }

  if (body && typeof body.body === "string") {
    body = tryParseJson(body.body) ?? body;
  }

  const source = body?.data ?? body ?? {};
  const matched = toArray(
    firstDefinedArray(source, ["matched_records", "matched", "match", "matchedData", "matched_records_data"])
  );
  const missingInGst2a = toArray(
    firstDefinedArray(source, [
      "missing_in_gst_2a",
      "missing_in_gst2a",
      "missingInGst2a",
      "missing_in_2a",
      "missing_gst2a",
    ])
  );
  const missingInPr = toArray(
    firstDefinedArray(source, ["missing_in_pr", "missingInPr", "pr_missing", "missing_pr"])
  );
  const mismatch = toArray(
    firstDefinedArray(source, ["mismatch_data", "mismatch", "mismatched", "mismatches"])
  );

  // Fallback: if API returns a single array with status fields.
  if (!matched.length && !missingInGst2a.length && !missingInPr.length && !mismatch.length && Array.isArray(source)) {
    return bucketFromUnifiedArray(source, payload);
  }

  return {
    matched,
    missingInGst2a,
    missingInPr,
    mismatch,
    raw: payload,
  };
}

function bucketFromUnifiedArray(items, rawPayload) {
  const buckets = {
    matched: [],
    missingInGst2a: [],
    missingInPr: [],
    mismatch: [],
    raw: rawPayload,
  };

  items.forEach((item) => {
    const status = normalizeKey(item.status || item.result || item.type);
    if (status.includes("match") && !status.includes("mis")) {
      buckets.matched.push(item);
    } else if (status.includes("mismatch")) {
      buckets.mismatch.push(item);
    } else if (status.includes("gst2a")) {
      buckets.missingInGst2a.push(item);
    } else if (status.includes("pr")) {
      buckets.missingInPr.push(item);
    }
  });

  return buckets;
}

function renderResults(result) {
  renderSimpleRows(refs.matchedBody, result.matched, "table-row-match");
  renderSimpleRows(refs.missingGst2aBody, result.missingInGst2a, "table-row-missing");
  renderSimpleRows(refs.missingPrBody, result.missingInPr, "table-row-missing");
  renderMismatchRows(refs.mismatchBody, result.mismatch, "table-row-mismatch");
}

function renderSimpleRows(targetBody, rows, rowClass) {
  if (!rows.length) {
    targetBody.innerHTML = `<tr><td colspan="3">No records found.</td></tr>`;
    return;
  }

  targetBody.innerHTML = rows
    .map((row) => {
      const invoiceNo = pickValue(row, ["invoice_no", "invoiceNo", "invoice", "bill_no"]);
      const gstin = pickValue(row, ["gstin", "gstin_no", "vendor_gstin"]);
      const amount = pickValue(row, ["amount", "invoice_amount", "taxable_value"]);

      return `
        <tr class="${rowClass}">
          <td>${escapeHtml(invoiceNo)}</td>
          <td>${escapeHtml(gstin)}</td>
          <td>${escapeHtml(formatAmount(amount))}</td>
        </tr>
      `;
    })
    .join("");
}

function renderMismatchRows(targetBody, rows, rowClass) {
  if (!rows.length) {
    targetBody.innerHTML = `<tr><td colspan="5">No mismatches found.</td></tr>`;
    return;
  }

  targetBody.innerHTML = rows
    .map((row) => {
      const invoiceNo = pickValue(row, ["invoice_no", "invoiceNo", "invoice", "bill_no"]);
      const gstinGst2a = pickValue(row, ["gstin_2b", "gstin_gst2a", "gstin2a", "gstin_left", "gstin"]);
      const gstinPr = pickValue(row, ["gstin_pr", "pr_gstin", "gstin_right", "gstin_purchase"]);
      const amountGst2a = pickValue(row, ["amount_2b", "amount_gst2a", "amount2a", "amount_left", "amount"]);
      const amountPr = pickValue(row, ["amount_pr", "pr_amount", "amount_right", "purchase_amount"]);

      return `
        <tr class="${rowClass}">
          <td>${escapeHtml(invoiceNo)}</td>
          <td>${escapeHtml(gstinGst2a)}</td>
          <td>${escapeHtml(gstinPr)}</td>
          <td>${escapeHtml(formatAmount(amountGst2a))}</td>
          <td>${escapeHtml(formatAmount(amountPr))}</td>
        </tr>
      `;
    })
    .join("");
}

function downloadReportCsv() {
  const rows = buildDownloadRows();
  if (!rows.length) {
    showAlert("No comparison result available to download.", "error");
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
  showAlert("Report downloaded as CSV.", "success");
}

function buildDownloadRows() {
  const rows = [];

  state.result.matched.forEach((row) => {
    rows.push({
      Status: "Matched",
      "Invoice No": pickValue(row, ["invoice_no", "invoiceNo", "invoice", "bill_no"]),
      "GSTIN (GST 2A)": pickValue(row, ["gstin", "gstin_2b", "gstin_gst2a", "gstin2a"]),
      "GSTIN (PR)": pickValue(row, ["gstin", "gstin_pr", "pr_gstin", "gstin_purchase"]),
      "Amount (GST 2A)": formatAmount(pickValue(row, ["amount", "amount_2b", "amount_gst2a", "amount2a"])),
      "Amount (PR)": formatAmount(pickValue(row, ["amount", "amount_pr", "pr_amount", "purchase_amount"])),
    });
  });

  state.result.missingInGst2a.forEach((row) => {
    rows.push({
      Status: "Missing in GST 2A",
      "Invoice No": pickValue(row, ["invoice_no", "invoiceNo", "invoice", "bill_no"]),
      "GSTIN (GST 2A)": "-",
      "GSTIN (PR)": pickValue(row, ["gstin", "gstin_pr", "pr_gstin"]),
      "Amount (GST 2A)": "-",
      "Amount (PR)": formatAmount(pickValue(row, ["amount", "amount_pr", "pr_amount", "purchase_amount"])),
    });
  });

  state.result.missingInPr.forEach((row) => {
    rows.push({
      Status: "Missing in PR",
      "Invoice No": pickValue(row, ["invoice_no", "invoiceNo", "invoice", "bill_no"]),
      "GSTIN (GST 2A)": pickValue(row, ["gstin", "gstin_2b", "gstin_gst2a"]),
      "GSTIN (PR)": "-",
      "Amount (GST 2A)": formatAmount(pickValue(row, ["amount", "amount_2b", "amount_gst2a", "amount2a"])),
      "Amount (PR)": "-",
    });
  });

  state.result.mismatch.forEach((row) => {
    rows.push({
      Status: "Mismatch",
      "Invoice No": pickValue(row, ["invoice_no", "invoiceNo", "invoice", "bill_no"]),
      "GSTIN (GST 2A)": pickValue(row, ["gstin_2b", "gstin_gst2a", "gstin2a"]),
      "GSTIN (PR)": pickValue(row, ["gstin_pr", "pr_gstin", "gstin_purchase"]),
      "Amount (GST 2A)": formatAmount(pickValue(row, ["amount_2b", "amount_gst2a", "amount2a"])),
      "Amount (PR)": formatAmount(pickValue(row, ["amount_pr", "pr_amount", "purchase_amount"])),
    });
  });

  return rows;
}

function renderPreview(previewEl, file) {
  const ext = extensionOf(file.name);

  if (["jpg", "jpeg", "png"].includes(ext)) {
    const url = URL.createObjectURL(file);
    previewEl.innerHTML = `
      <div class="preview-thumb">
        <img src="${url}" alt="File preview" />
      </div>
    `;
    return;
  }

  if (ext === "pdf") {
    previewEl.innerHTML = `
      <div class="pdf-preview">
        <strong>PDF Ready</strong>
        <p>${escapeHtml(file.name)}</p>
        <small>This file will be sent to API as Base64.</small>
      </div>
    `;
    return;
  }

  previewEl.innerHTML = `
    <div class="pdf-preview">
      <strong>Spreadsheet Ready</strong>
      <p>${escapeHtml(file.name)}</p>
      <small>Excel/CSV file converted to Base64.</small>
    </div>
  `;
}

function fileToPureBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const splitIndex = dataUrl.indexOf(",");
      if (splitIndex === -1) {
        reject(new Error("Invalid file content"));
        return;
      }
      // Remove "data:...;base64," prefix and keep only pure base64.
      resolve(dataUrl.slice(splitIndex + 1));
    };
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

function toggleCompareLoading(isLoading) {
  refs.submitCompareBtn.disabled = isLoading;
  refs.submitCompareSpinner.classList.toggle("hidden", !isLoading);
  refs.submitCompareLabel.textContent = isLoading ? "Comparing..." : "Submit and Compare";
}

function showAlert(message, type) {
  refs.alertBox.className = `alert-box ${type}`;
  refs.alertBox.textContent = message;
  clearTimeout(showAlert.timeoutId);
  showAlert.timeoutId = setTimeout(() => {
    refs.alertBox.className = "alert-box";
    refs.alertBox.textContent = "";
  }, 3500);
}

function isSupportedFile(fileName) {
  return SUPPORTED_EXTENSIONS.includes(extensionOf(fileName));
}

function extensionOf(fileName) {
  return String(fileName).split(".").pop().toLowerCase();
}

function pickValue(obj, keys) {
  for (const key of keys) {
    if (obj && obj[key] != null && obj[key] !== "") return obj[key];
  }
  return "-";
}

function toArray(value) {
  return Array.isArray(value) ? value : [];
}

function hasResultData(result) {
  return Boolean(
    result &&
      (result.matched?.length ||
        result.missingInGst2a?.length ||
        result.missingInPr?.length ||
        result.mismatch?.length)
  );
}

function canLocalCompare() {
  return state.localRows.gst2a.length > 0 || state.localRows.pr.length > 0;
}

function buildLocalComparison() {
  const gstRows = state.localRows.gst2a;
  const prRows = state.localRows.pr;

  const gstMap = new Map(gstRows.map((row) => [normalizeKey(row.invoice_no), row]));
  const prMap = new Map(prRows.map((row) => [normalizeKey(row.invoice_no), row]));
  const allKeys = new Set([...gstMap.keys(), ...prMap.keys()]);

  const matched = [];
  const missingInGst2a = [];
  const missingInPr = [];
  const mismatch = [];

  allKeys.forEach((key) => {
    const gst = gstMap.get(key);
    const pr = prMap.get(key);

    if (gst && pr) {
      const gstinSame = normalizeKey(gst.gstin) === normalizeKey(pr.gstin);
      const amountSame = Number(gst.amount) === Number(pr.amount);
      if (gstinSame && amountSame) {
        matched.push({
          invoice_no: gst.invoice_no,
          gstin: gst.gstin,
          amount: gst.amount,
        });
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
      missingInPr.push({
        invoice_no: gst.invoice_no,
        gstin: gst.gstin,
        amount: gst.amount,
      });
      return;
    }

    if (!gst && pr) {
      missingInGst2a.push({
        invoice_no: pr.invoice_no,
        gstin: pr.gstin,
        amount: pr.amount,
      });
    }
  });

  return {
    matched,
    missingInGst2a,
    missingInPr,
    mismatch,
    raw: {
      local: true,
      source: "spreadsheet-local-comparison",
    },
  };
}

function firstDefinedArray(source, keys) {
  for (const key of keys) {
    if (Array.isArray(source?.[key])) return source[key];
  }

  const normalizedSourceKeys = Object.keys(source || {});
  for (const desiredKey of keys) {
    const compactDesired = normalizeKey(desiredKey);
    const match = normalizedSourceKeys.find((k) => normalizeKey(k) === compactDesired);
    if (match && Array.isArray(source[match])) return source[match];
  }

  return [];
}

function buildSampleFetchRows(kind, gstin) {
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

async function parseComparableRows(file) {
  const ext = extensionOf(file.name);
  if (!["xlsx", "csv"].includes(ext)) return [];
  if (typeof XLSX === "undefined") return [];

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });

  return rows
    .map(normalizeComparableRow)
    .filter((row) => row.invoice_no && row.invoice_no !== "-");
}

function normalizeComparableRow(row) {
  const keys = Object.keys(row || {});
  const pick = (aliases) => {
    const aliasSet = aliases.map((a) => normalizeKey(a));
    const matchedKey = keys.find((k) => aliasSet.includes(normalizeKey(k)));
    return matchedKey ? row[matchedKey] : "";
  };

  const invoiceNo = pick(["invoice_no", "invoice no", "invoice", "invoice_number", "bill_no", "bill number"]);
  const gstin = pick(["gstin", "gstin_no", "vendor_gstin", "supplier_gstin"]);
  const amount = pick(["amount", "invoice_amount", "taxable_value", "taxable amount", "total"]);

  return {
    invoice_no: String(invoiceNo ?? "").trim(),
    gstin: String(gstin ?? "").trim().toUpperCase(),
    amount: parseAmount(amount),
  };
}

function rowsToCsv(rows) {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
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

function textToBase64(text) {
  return btoa(unescape(encodeURIComponent(text)));
}

function buildPreviewTable(rows) {
  if (!rows.length) {
    return '<p class="muted-placeholder">No rows available.</p>';
  }
  const cells = rows
    .map(
      (row) => `
      <tr>
        <td>${escapeHtml(row.invoice_no)}</td>
        <td>${escapeHtml(row.gstin)}</td>
        <td>${escapeHtml(formatAmount(row.amount))}</td>
      </tr>
    `
    )
    .join("");

  return `
    <table class="mini-table">
      <thead>
        <tr>
          <th>Invoice No</th>
          <th>GSTIN</th>
          <th>Amount</th>
        </tr>
      </thead>
      <tbody>${cells}</tbody>
    </table>
  `;
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function tryParseJson(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function normalizeKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function formatAmount(value) {
  const n = Number(String(value).replace(/,/g, ""));
  return Number.isFinite(n) ? n.toFixed(2) : String(value ?? "-");
}

function parseAmount(value) {
  const n = Number(String(value ?? "").replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : 0;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function triggerDownload(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
