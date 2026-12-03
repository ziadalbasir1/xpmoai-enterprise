# Running the synthetic-only workbook prototype

## What it does

This local tool reads the two approved demonstration Excel workbooks, leaves them unchanged, and creates review files in `data-engine/output/`. It does not connect to XPMOAI, Primavera P6, ERP, databases, Power BI, or the internet. It is not production-ready and its results are not approved for live reporting.

## Before you start

- Python 3 must be installed and available as `python` in Windows. Python 3.14.4 was available when this prototype was run.
- Keep the two supplied workbooks in `excel/reference/` with their current filenames.

## Simplest way

Double-click `Run_Synthetic_Prototype.cmd` in the `xpmoai-enterprise` folder. A command window shows the run summary and stays open when finished.

## PowerShell way

1. Open the `xpmoai-enterprise` folder in File Explorer.
2. Click the address bar, type `powershell`, then press Enter.
3. Copy and run:

   `python .\scripts\run_synthetic_prototype.py --project-root .`

## Results

Open `data-engine/output/readiness_report.md` first. The CSV files can be opened in Excel. `raw_workbook_rows.jsonl` is a preserved machine-readable copy of source rows; it is not intended for normal manual review. Running the tool again replaces only files in `data-engine/output/`.

The supply-chain workbook has formula values cached from an earlier Excel calculation. This tool does not recalculate them. Review the formula inventory and recalculate the workbook in Excel before relying on formula-driven values. All project IDs remain separated by source; the tool does not guess cross-workbook matches.

## Direct exported-file demo

To demonstrate the next intake step, double-click `Run_Exported_File_Demo.cmd` in the enterprise folder. It creates clearly synthetic CSV export examples from the approved portfolio demo workbook, then runs the separate CSV intake against those files. The intake reads the CSVs directly; it does not read the source workbooks.

The sample set includes P6 project snapshots, P6 monthly progress through periods ending on or before the sample data date, ERP actual-cost rows, ERP accounts-receivable invoice rows, commercial contract examples, and an explicit project-ID mapping file. All columns are based on the preliminary XPMOAI data dictionary. The demo P6/ERP headers are not verified vendor export headers. The ERP costs and contract values are illustrative only; mappings are proposed and pending owner review.

The input examples are in `sample-data/exported-files/`. Review `data-engine/exported-file-output/readiness_report.md` first. The run produces separate normalized CSVs, a source register, proposed field mapping, validation log, a project-level snapshot, and project-level validation checks. The snapshot keeps each source system’s financial fields and currency separate. It does not add values across source systems or convert currencies. It does not write to the original workbooks, use a database or live connector, start the app, or connect to a network. It replaces only the generated example files under `sample-data/exported-files/` and generated review outputs under `data-engine/exported-file-output/`.

Do not place real exports in the sample folder. Keep future sanitized P6/ERP/commercial files under their respective `source-files/` folders, and confirm actual headers and mappings before using them for live reporting.
