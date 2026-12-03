import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const enterpriseRoot = process.env.XPMOAI_ENTERPRISE_ROOT ?? path.resolve(here, "..");
const require = createRequire(import.meta.url);
const artifactEntry = require.resolve("@oai/artifact-tool", {
  paths: [process.env.XPMOAI_ARTIFACT_NODE_MODULES],
});
const { SpreadsheetFile, Workbook } = await import(pathToFileURL(artifactEntry).href);
const queryDir = path.join(enterpriseRoot, "excel", "power-query", "queries");
const outputDir = path.join(enterpriseRoot, "outputs", "20261201-power-query-intake");
const outputPath = path.join(outputDir, "PowerQuery_Export_Intake_Starter.xlsx");
const font = "Helvetica Neue";
const navy = "#233B50";
const blue = "#336B87";

const queryFiles = [
  ["pExportRoot", "Reads the folder path from the Settings table.", "pExportRoot.pq"],
  ["P6_Projects", "Project-level P6 export rows.", "P6_Projects.pq"],
  ["P6_MonthlyProgress", "Monthly P6 progress and earned-value rows.", "P6_MonthlyProgress.pq"],
  ["ERP_ActualCosts", "ERP actual cost transaction rows.", "ERP_ActualCosts.pq"],
  ["ERP_ARInvoices", "ERP accounts-receivable invoice rows.", "ERP_ARInvoices.pq"],
  ["Commercial_Contracts", "Commercial contract and variation rows.", "Commercial_Contracts.pq"],
  ["Project_ID_Mapping", "Project identity mapping rows, pending owner approval.", "Project_ID_Mapping.pq"],
];

const workbook = Workbook.create();
const start = workbook.worksheets.add("START HERE");
const settings = workbook.worksheets.add("Settings");
const catalog = workbook.worksheets.add("Query Catalog");
const code = workbook.worksheets.add("Query Code");
const notes = workbook.worksheets.add("Source Notes");

for (const sheet of [start, settings, catalog, code, notes]) {
  sheet.showGridLines = false;
  sheet.getRange("A1:K60").format.font = { name: font, size: 10, color: "#202124" };
  sheet.getRange("A1:K60").format.verticalAlignment = "center";
}

function title(sheet, titleText, tabName, endCol) {
  sheet.getRange("B2").values = [[titleText]];
  sheet.getRange(`B2:${endCol}2`).format.borders = {
    bottom: { style: "thin", color: blue },
  };
  sheet.getRange("B2").format.font = { name: font, size: 14, bold: true, color: navy };
  sheet.getRange("B3").values = [[tabName]];
  sheet.getRange("B3").format.font = { name: font, size: 9, italic: true, color: "#666666" };
  sheet.getRange("A:A").format.columnWidth = 2.83203125;
}

function section(sheet, range, text) {
  sheet.getRange(range.split(":")[0]).values = [[text]];
  sheet.getRange(range).format = {
    fill: navy,
    font: { name: font, size: 10, bold: true, color: "#FFFFFF" },
  };
}

title(start, "Power Query export folder intake", "START HERE", "H");
start.getRange("B5:H5").merge();
start.getRange("B5").values = [["One-time setup for local CSV refresh"]];
start.getRange("B5:H5").format = { fill: "#DCE6EE", font: { name: font, size: 11, bold: true, color: navy } };
start.getRange("B6:H10").values = [
  ["1", "Set the export folder", "In Settings, keep the ExportRoot row pointing to this project’s exported-files folder.", "", "", "", ""],
  ["2", "Create the queries", "In Excel, select Data > Get Data > From Other Sources > Blank Query. Open Advanced Editor and paste the matching code from Query Code.", "", "", "", ""],
  ["3", "Use the exact query names", "Create pExportRoot first. Then create the other six queries using the names in Query Catalog.", "", "", "", ""],
  ["4", "Load each table", "For each data query, select Close & Load To, then load it as a table on a new worksheet. Keep pExportRoot as connection only.", "", "", "", ""],
  ["5", "Refresh after replacing files", "Replace the CSVs with files that use the same names and columns, then choose Data > Refresh All.", "", "", "", ""],
];
start.getRange("B6:H10").format.wrapText = true;
start.getRange("B6:B10").format = { font: { name: font, size: 10, bold: true, color: navy }, horizontalAlignment: "center" };
start.getRange("C6:C10").format.font = { name: font, size: 10, bold: true, color: navy };
start.getRange("D6:H10").merge(true);
start.getRange("B6:H10").format.rowHeight = 35;
section(start, "B12:H12", "Demo status");
start.getRange("B13:H15").merge();
start.getRange("B13").values = [["The included CSVs are synthetic examples. This workbook stores Power Query code and setup guidance, but the queries are not embedded or connected yet. The one-time Excel query setup above is required before Refresh All can read the folder. Live exports, native source headers, and approved project-ID mappings are not available in this demo."]];
start.getRange("B13:H15").format = { wrapText: true, verticalAlignment: "top", fill: "#FFF2CC" };
start.getRange("B17:H18").merge(true);
start.getRange("B17").values = [["Keep the current output in the project’s sample-data/exported-files folder. The existing Run_Exported_File_Demo.cmd remains available for the direct local CSV intake without Excel setup."]];
start.getRange("B17:H18").format = { wrapText: true, verticalAlignment: "top" };
start.getRange("B:B").format.columnWidth = 5;
start.getRange("C:C").format.columnWidth = 25;
start.getRange("D:H").format.columnWidth = 18;
start.freezePanes.freezeRows(5);

title(settings, "Power Query settings", "Settings", "D");
settings.getRange("B5:C6").values = [
  ["Setting", "Value"],
  ["ExportRoot", path.join(enterpriseRoot, "sample-data", "exported-files")],
];
settings.getRange("B5:C6").format.borders = { preset: "outside", style: "thin", color: "#D9D9D9" };
settings.getRange("B5:C5").format = { fill: navy, font: { name: font, size: 10, bold: true, color: "#FFFFFF" }, horizontalAlignment: "center" };
settings.getRange("B6").format.font = { name: font, size: 10, bold: true };
settings.getRange("C6").format.fill = "#FFF2CC";
settings.getRange("B:B").format.columnWidth = 18;
settings.getRange("C:C").format.columnWidth = 92;
settings.getRange("B5:C6").format.rowHeight = 20;
settings.tables.add("B5:C6", true, "tblSettings");
settings.freezePanes.freezeRows(5);

title(catalog, "Power Query catalog", "Query Catalog", "E");
catalog.getRange("B5:E12").values = [
  ["Query name", "Purpose", "Code file", "Load choice"],
  ...queryFiles.map(([name, purpose, file]) => [name, purpose, `excel/power-query/queries/${file}`, name === "pExportRoot" ? "Connection only" : "Table on new worksheet"]),
];
catalog.getRange("B5:E12").format.borders = { preset: "outside", style: "thin", color: "#D9D9D9" };
catalog.getRange("B5:E5").format = { fill: navy, font: { name: font, size: 10, bold: true, color: "#FFFFFF" }, horizontalAlignment: "center", wrapText: true };
catalog.getRange("B6:E12").format.wrapText = true;
catalog.getRange("B:B").format.columnWidth = 27;
catalog.getRange("C:C").format.columnWidth = 48;
catalog.getRange("D:D").format.columnWidth = 58;
catalog.getRange("E:E").format.columnWidth = 34;
catalog.getRange("B6:E12").format.rowHeight = 32;
catalog.tables.add("B5:E12", true, "tblQueryCatalog");
catalog.freezePanes.freezeRows(5);

title(code, "Power Query code", "Query Code", "D");
code.getRange("B5:D5").values = [["Query name", "Purpose", "M code for Advanced Editor"]];
code.getRange("B5:D5").format = { fill: navy, font: { name: font, size: 10, bold: true, color: "#FFFFFF" }, horizontalAlignment: "center", wrapText: true };
let row = 6;
for (const [name, purpose, file] of queryFiles) {
  const query = await fs.readFile(path.join(queryDir, file), "utf8");
  const lines = query.trimEnd().split("\n").length;
  code.getRange(`B${row}:D${row}`).values = [[name, purpose, query.trimEnd()]];
  code.getRange(`B${row}:D${row}`).format.wrapText = true;
  code.getRange(`B${row}:B${row}`).format.font = { name: font, size: 10, bold: true, color: navy };
  code.getRange(`D${row}:D${row}`).format.font = { name: font, size: 10, color: "#202124" };
  code.getRange(`B${row}:D${row}`).format.verticalAlignment = "top";
  code.getRange(`B${row}:D${row}`).format.rowHeight = Math.max(54, lines * 15);
  row++;
}
code.getRange("B:B").format.columnWidth = 27;
code.getRange("C:C").format.columnWidth = 44;
code.getRange("D:D").format.columnWidth = 110;
code.freezePanes.freezeRows(5);

title(notes, "Source and mapping notes", "Source Notes", "E");
notes.getRange("B5:D10").values = [
  ["Area", "Current state", "What this means"],
  ["P6 exports", "Synthetic examples", "Headers match the demo intake fields. They are not verified Primavera P6 export layouts."],
  ["ERP exports", "Synthetic examples", "Cost and invoice values are illustrative. They are not actual costs or receivables."],
  ["Commercial data", "Synthetic examples", "Contract amounts and terms are examples only."],
  ["Project identity", "Proposed mappings", "Mapping rows are not owner approved. Confirm each source ID against an authorized project list before using live data."],
  ["Folder refresh", "CSV by file name", "Replace each input while keeping the expected file name and column headings. Change the ExportRoot setting if the folder moves."],
];
notes.getRange("B5:D10").format.borders = { preset: "outside", style: "thin", color: "#D9D9D9" };
notes.getRange("B5:D5").format = { fill: navy, font: { name: font, size: 10, bold: true, color: "#FFFFFF" }, horizontalAlignment: "center", wrapText: true };
notes.getRange("B6:D10").format.wrapText = true;
notes.getRange("B:B").format.columnWidth = 25;
notes.getRange("C:C").format.columnWidth = 28;
notes.getRange("D:D").format.columnWidth = 88;
notes.getRange("B6:D10").format.rowHeight = 34;
notes.freezePanes.freezeRows(5);

workbook.recalculate();
await fs.mkdir(outputDir, { recursive: true });
const xlsx = await SpreadsheetFile.exportXlsx(workbook);
await xlsx.save(outputPath);
const preview = await workbook.render({ sheetName: "START HERE", autoCrop: "all", scale: 1, format: "png" });
await fs.writeFile(path.join(outputDir, "PowerQuery_Export_Intake_Starter_preview.png"), new Uint8Array(await preview.arrayBuffer()));
console.log(JSON.stringify({ outputPath, sheets: ["START HERE", "Settings", "Query Catalog", "Query Code", "Source Notes"], queryCount: queryFiles.length }));
