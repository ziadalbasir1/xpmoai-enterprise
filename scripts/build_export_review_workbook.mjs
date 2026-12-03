import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const enterpriseRoot = process.env.XPMOAI_ENTERPRISE_ROOT ?? path.resolve(here, "..");
const require = createRequire(import.meta.url);
const artifactEntry = require.resolve("@oai/artifact-tool", { paths: [process.env.XPMOAI_ARTIFACT_NODE_MODULES] });
const { SpreadsheetFile, Workbook } = await import(pathToFileURL(artifactEntry).href);
const inputDir = path.join(enterpriseRoot, "data-engine", "exported-file-output");
const outputDir = path.join(enterpriseRoot, "outputs", "20261201-power-query-intake");
const outputPath = path.join(outputDir, "Synthetic_Export_Review_Package.xlsx");
const font = "Helvetica Neue";
const navy = "#233B50";
const lightBlue = "#DCE6EE";

const files = [
  ["Project Snapshot", "project_snapshot.csv", "ProjectSnapshot"],
  ["Project Checks", "project_validation.csv", "ProjectChecks"],
  ["Source Register", "source_register.csv", "SourceRegister"],
  ["Field Mapping", "field_mapping.csv", "FieldMapping"],
  ["Validation Log", "validation_log.csv", "ValidationLog"],
];
const numericFields = new Set([
  "Bytes", "RowCount", "ColumnCount", "P6ProjectRecordCount", "P6BAC", "P6PV", "P6EV", "P6ActualCost",
  "P6ProgressRecordCount", "LatestPeriodPV", "LatestPeriodEV", "LatestPeriodActualCostP6", "ERPCostTransactionCount",
  "ERPActualCostTotal", "InvoiceCount", "InvoiceNetTotal", "InvoiceCertifiedTotal", "InvoicePaidTotal",
  "InvoiceOutstandingTotal", "ContractCount", "OriginalContractValueTotal", "ApprovedVariationValueTotal",
  "RevisedContractValueTotal", "SourceGroupsPresent", "SourceRow",
]);

function excelColumn(index) {
  let value = index + 1;
  let label = "";
  while (value > 0) {
    const remainder = (value - 1) % 26;
    label = String.fromCharCode(65 + remainder) + label;
    value = Math.floor((value - 1) / 26);
  }
  return label;
}

function convertCell(header, raw) {
  if (raw === null || raw === undefined || raw === "") return null;
  const value = String(raw);
  if (numericFields.has(header)) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  if (header.endsWith("Date") && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const parsed = new Date(`${value}T00:00:00Z`);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  if (/^[=+@]/.test(value)) return `'${value}`;
  return value;
}

async function readCsvMatrix(filename) {
  const text = (await fs.readFile(path.join(inputDir, filename), "utf8")).replace(/^\uFEFF/, "");
  const sourceWorkbook = await Workbook.fromCSV(text, { sheetName: "CSV" });
  const used = sourceWorkbook.worksheets.getItemAt(0).getUsedRange();
  const matrix = used?.values ?? [];
  if (!matrix.length) return [];
  const headers = matrix[0].map(value => String(value ?? ""));
  return [headers, ...matrix.slice(1).map(row => row.map((value, index) => convertCell(headers[index], value)))];
}

const datasets = new Map();
for (const [sheetName, filename, tableName] of files) {
  datasets.set(sheetName, { filename, tableName, matrix: await readCsvMatrix(filename) });
}

const snapshot = datasets.get("Project Snapshot").matrix;
const checks = datasets.get("Project Checks").matrix;
const log = datasets.get("Validation Log").matrix;
const reviewRows = checks.slice(1);
const projectCount = snapshot.length ? snapshot.length - 1 : 0;
const reviewRequired = reviewRows.filter(row => row[3] === "REVIEW_REQUIRED").length;
const checkErrors = reviewRows.filter(row => row[2] === "ERROR").length;
const mappingPending = reviewRows.filter(row => row[1] === "PROJECT_MAPPING_APPROVAL" && row[3] === "REVIEW_REQUIRED").length;
const progressAlignmentPending = reviewRows.filter(row => row[1] === "P6_SNAPSHOT_PROGRESS_ALIGNMENT" && row[3] === "REVIEW_REQUIRED").length;
const sourceWarnings = log.slice(1).filter(row => row[0] === "WARNING").length;
const sourceErrors = log.slice(1).filter(row => row[0] === "ERROR").length;

const workbook = Workbook.create();
const start = workbook.worksheets.add("START HERE");
for (const sheet of [start]) {
  sheet.showGridLines = false;
  sheet.getRange("A1:H24").format.font = { name: font, size: 10, color: "#202124" };
  sheet.getRange("A1:H24").format.verticalAlignment = "center";
}

function setTitle(sheet, text, tabName, lastColumn) {
  sheet.getRange("B2").values = [[text]];
  sheet.getRange(`B2:${lastColumn}2`).format.borders = { bottom: { style: "thin", color: "#336B87" } };
  sheet.getRange("B2").format.font = { name: font, size: 14, bold: true, color: navy };
  sheet.getRange("B3").values = [[tabName]];
  sheet.getRange("B3").format.font = { name: font, size: 9, italic: true, color: "#666666" };
  sheet.getRange("A:A").format.columnWidth = 2.83203125;
}

setTitle(start, "Synthetic export review", "START HERE", "E");
start.getRange("B5:E5").values = [["Measure", "Result", "Interpretation", "Review status"]];
start.getRange("B5:E5").format = { fill: navy, font: { name: font, size: 10, bold: true, color: "#FFFFFF" }, horizontalAlignment: "center", wrapText: true };
start.getRange("B6:E12").values = [
  ["Project snapshot rows", projectCount, "Distinct canonical project IDs", "Synthetic demo"],
  ["Project validation checks", reviewRows.length, "8 checks per mapped project", "Synthetic demo"],
  ["Checks requiring review", reviewRequired, "Pending mapping approvals and P6 alignment", "Owner review required"],
  ["Pending mapping approvals", mappingPending, "P6, ERP and commercial mapping approval", "Owner review required"],
  ["P6 snapshot/progress alignment", progressAlignmentPending, "Different cutoffs or non-matching values", "Owner review required"],
  ["Project check errors", checkErrors, "Hard project-level check errors", "No errors in this run"],
  ["Source-level warnings / errors", `${sourceWarnings} / ${sourceErrors}`, "See Validation Log for details", "Synthetic-only run"],
];
start.getRange("B6:E12").format.borders = { preset: "outside", style: "thin", color: "#D9D9D9" };
start.getRange("B6:E12").format.wrapText = true;
start.getRange("C6:C11").format.font = { name: font, size: 10, bold: true, color: navy };
start.getRange("B:B").format.columnWidth = 34;
start.getRange("C:C").format.columnWidth = 18;
start.getRange("D:D").format.columnWidth = 54;
start.getRange("E:E").format.columnWidth = 28;
start.getRange("B6:E12").format.rowHeight = 26;
start.getRange("B14:E14").merge();
start.getRange("B14").values = [["All rows in this workbook come from synthetic demo exports. It is not approved for live reporting or production."]];
start.getRange("B14:E14").format = { fill: "#FFF2CC", wrapText: true, verticalAlignment: "center" };
start.getRange("B14:E14").format.rowHeight = 32;
start.getRange("B16:E19").merge(true);
start.getRange("B16:B19").values = [
  ["Review Project Snapshot for side-by-side values and source-row provenance."],
  ["Review Project Checks for mapping status, currency, data date and amount completeness."],
  ["The 30 P6 snapshot/progress review flags are caused by different cutoffs in the synthetic files. They are not treated as reconciled."],
  ["Financial values stay separated by source and currency. The workbook does not convert currency or combine amounts across systems."],
];
start.getRange("B16:E19").format.wrapText = true;
start.getRange("B16:E19").format.rowHeight = 32;
start.freezePanes.freezeRows(5);

for (const [sheetName, { matrix, tableName }] of datasets) {
  const sheet = workbook.worksheets.add(sheetName);
  sheet.showGridLines = false;
  const headers = matrix[0] ?? [];
  const lastColumn = excelColumn(headers.length);
  setTitle(sheet, sheetName, sheetName, lastColumn);
  const block = matrix.length ? matrix : [["No rows"]];
  const endRow = 4 + block.length;
  sheet.getRange(`B5:${excelColumn(headers.length)}${endRow}`).values = block;
  const table = sheet.tables.add(`B5:${excelColumn(headers.length)}${endRow}`, true, tableName);
  table.showFilterButton = true;
  sheet.getRange(`B5:${excelColumn(headers.length)}5`).format = {
    fill: navy,
    font: { name: font, size: 10, bold: true, color: "#FFFFFF" },
    horizontalAlignment: "center",
    wrapText: true,
  };
  sheet.getRange(`B6:${excelColumn(headers.length)}${endRow}`).format.font = { name: font, size: 10, color: "#202124" };
  sheet.getRange(`B5:${excelColumn(headers.length)}${endRow}`).format.verticalAlignment = "center";
  sheet.getRange(`B5:${excelColumn(headers.length)}${endRow}`).format.wrapText = false;
  sheet.getRange(`B5:${excelColumn(headers.length)}5`).format.rowHeight = 28;
  sheet.getRange(`B6:${excelColumn(headers.length)}${endRow}`).format.rowHeight = 18;
  headers.forEach((header, index) => {
    const col = excelColumn(index + 1);
    const width = /Provenance|Evidence|Message|Note|Columns/.test(header) ? 55 : /ProjectName|SourceFile|Filename|CandidateCanonicalField/.test(header) ? 32 : /Status|Currency|RuleCode|Severity|SourceSystem/.test(header) ? 23 : 18;
    sheet.getRange(`${col}:${col}`).format.columnWidth = width;
    if (/Provenance|Evidence|Message|Note|Columns/.test(header)) {
      sheet.getRange(`${col}6:${col}${endRow}`).format.wrapText = true;
    }
    if (numericFields.has(header)) {
      const range = sheet.getRange(`${col}6:${col}${endRow}`);
      range.format.numberFormat = /Count|RowCount|ColumnCount|Bytes|SourceRow|GroupsPresent/.test(header) ? "#,##0" : "#,##0.00;[Red](#,##0.00);-";
      range.format.horizontalAlignment = "right";
    }
    if (header.endsWith("Date")) sheet.getRange(`${col}6:${col}${endRow}`).format.numberFormat = "yyyy-mm-dd";
  });
  sheet.getRange(`B6:${excelColumn(headers.length)}${endRow}`).format.autofitRows();
  sheet.freezePanes.freezeRows(5);
}

workbook.recalculate();
await fs.mkdir(outputDir, { recursive: true });
const xlsx = await SpreadsheetFile.exportXlsx(workbook);
await xlsx.save(outputPath);
const preview = await workbook.render({ sheetName: "START HERE", autoCrop: "all", scale: 1, format: "png" });
await fs.writeFile(path.join(outputDir, "Synthetic_Export_Review_Package_preview.png"), new Uint8Array(await preview.arrayBuffer()));
console.log(JSON.stringify({ outputPath, projectCount, checks: reviewRows.length, reviewRequired, mappingPending, progressAlignmentPending }));
