param(
    [string]$EnterpriseRoot = (Split-Path -Parent $PSScriptRoot)
)

$ErrorActionPreference = 'Stop'
$outputDirectory = Join-Path $EnterpriseRoot 'outputs\20261201-power-query-intake'
$sourceWorkbook = Join-Path $EnterpriseRoot 'outputs\20261201-power-query-intake\PowerQuery_Export_Intake_Starter.xlsx'
$outputWorkbook = Join-Path $outputDirectory 'PowerQuery_Export_Intake_Connected.xlsx'
$queryDirectory = Join-Path $EnterpriseRoot 'excel\power-query\queries'
$queryDefinitions = @(
    @{ Name = 'pExportRoot'; File = 'pExportRoot.pq'; Sheet = $null },
    @{ Name = 'P6_Projects'; File = 'P6_Projects.pq'; RelativePath = 'p6\p6_project_export.csv'; Sheet = 'P6 Projects' },
    @{ Name = 'P6_MonthlyProgress'; File = 'P6_MonthlyProgress.pq'; RelativePath = 'p6\p6_monthly_progress_export.csv'; Sheet = 'P6 Progress' },
    @{ Name = 'ERP_ActualCosts'; File = 'ERP_ActualCosts.pq'; RelativePath = 'erp\erp_actual_cost_export.csv'; Sheet = 'ERP Costs' },
    @{ Name = 'ERP_ARInvoices'; File = 'ERP_ARInvoices.pq'; RelativePath = 'erp\erp_ar_invoice_export.csv'; Sheet = 'ERP Invoices' },
    @{ Name = 'Commercial_Contracts'; File = 'Commercial_Contracts.pq'; RelativePath = 'commercial\commercial_contract_export.csv'; Sheet = 'Commercial Contracts' },
    @{ Name = 'Project_ID_Mapping'; File = 'Project_ID_Mapping.pq'; RelativePath = 'project_id_mapping.csv'; Sheet = 'Project ID Mapping' }
)

if (-not (Test-Path -LiteralPath $sourceWorkbook -PathType Leaf)) {
    throw "Starter workbook not found: $sourceWorkbook"
}
if (Test-Path -LiteralPath $outputWorkbook) {
    $stamp = Get-Date -Format 'yyyyMMdd_HHmmss'
    $outputWorkbook = Join-Path $outputDirectory "PowerQuery_Export_Intake_Connected_$stamp.xlsx"
    if (Test-Path -LiteralPath $outputWorkbook) {
        $outputWorkbook = Join-Path $outputDirectory "PowerQuery_Export_Intake_Connected_${stamp}_$([guid]::NewGuid().ToString('N').Substring(0, 6)).xlsx"
    }
}

$stagingWorkbook = Join-Path $outputDirectory ".PowerQuery_Export_Intake_Staging_$([guid]::NewGuid().ToString('N')).xlsx"
$excel = $null
$workbook = $null
$saved = $false
try {
    # Work from a private copy so an open starter workbook cannot be modified or block this setup.
    Copy-Item -LiteralPath $sourceWorkbook -Destination $stagingWorkbook -ErrorAction Stop
    $excel = New-Object -ComObject Excel.Application
    $excel.Visible = $false
    $excel.DisplayAlerts = $false
    $excel.AskToUpdateLinks = $false
    $workbook = $excel.Workbooks.Open($stagingWorkbook, 0, $false)

    $exportRoot = [string]$workbook.Worksheets.Item('Settings').Range('C6').Value2
    if ([string]::IsNullOrWhiteSpace($exportRoot) -or -not (Test-Path -LiteralPath $exportRoot -PathType Container)) {
        throw "The ExportRoot value in the Settings sheet does not point to an existing folder: $exportRoot"
    }
    # Keep the root query as a literal and give each data query one complete,
    # fixed file path. This avoids combining a workbook query/step with a file source.
    $mExportRoot = '"' + $exportRoot.Replace('"', '""') + '"'
    $queryCodeSheet = $workbook.Worksheets.Item('Query Code')
    $queryCodeRow = 6

    foreach ($definition in $queryDefinitions) {
        $mPath = Join-Path $queryDirectory $definition.File
        $formula = Get-Content -LiteralPath $mPath -Raw -Encoding UTF8
        if ($definition.Name -eq 'pExportRoot') {
            $formula = "let`r`n    ExportRoot = $mExportRoot`r`nin`r`n    ExportRoot"
        } else {
            $sourceFragment = 'pExportRoot & "\' + $definition.RelativePath + '"'
            $fullCsvPath = [System.IO.Path]::GetFullPath((Join-Path $exportRoot $definition.RelativePath))
            $mCsvPath = '"' + $fullCsvPath.Replace('"', '""') + '"'
            if (-not $formula.Contains($sourceFragment)) {
                throw "Could not find the expected CSV path expression in query $($definition.Name)."
            }
            $formula = $formula.Replace($sourceFragment, $mCsvPath)
            if ($formula.Contains('pExportRoot')) { throw "Query $($definition.Name) still references pExportRoot." }
        }
        $queryCodeSheet.Cells.Item($queryCodeRow, 4).Value2 = $formula.Trim()
        $queryCodeRow++
        $workbook.Queries.Add($definition.Name, $formula) | Out-Null

        if (-not $definition.Sheet) { continue }

        $connectionString = 'OLEDB;Provider=Microsoft.Mashup.OleDb.1;Data Source=$Workbook$;Location=' + $definition.Name + ';Extended Properties=""'
        $commandText = 'SELECT * FROM [' + $definition.Name + ']'
        $connection = $workbook.Connections.Add2(
            'Query - ' + $definition.Name,
            'Local CSV query for the synthetic exported-file demonstration.',
            $connectionString,
            $commandText,
            2,
            $false,
            $false
        )
        $sheet = $workbook.Worksheets.Add()
        $sheet.Name = $definition.Sheet
        $queryTable = $sheet.QueryTables.Add($connection, $sheet.Range('A1'), $commandText)
        $queryTable.Name = 'Table_' + ($definition.Name -replace '[^A-Za-z0-9_]', '')
        $queryTable.BackgroundQuery = $false
        $queryTable.RefreshOnFileOpen = $false
        $queryTable.RefreshStyle = 1
        $null = $queryTable.Refresh($false)
    }

    $excel.CalculateUntilAsyncQueriesDone()

    $start = $workbook.Worksheets.Item('START HERE')
    $start.Range('D6').Value2 = 'Choose Data > Refresh All to read the exported CSV files.'
    $start.Range('D7').Value2 = 'Queries are included in this workbook and use the exact names in Query Catalog.'
    $start.Range('D8').Value2 = 'Each source query loads to its own worksheet. The folder path was read from Settings when this connected workbook was created.'
    $start.Range('D9').Value2 = 'Replace the CSVs with files that keep the demo filenames and headings, then refresh.'
    $start.Range('D10').Value2 = 'Use the connected workbook only with the synthetic demo files until actual headers and mappings are approved.'
    $start.Range('B13').Value2 = 'The native Power Query connections are embedded and have been refreshed against the synthetic CSV exports. To change the source folder, update ExportRoot in the starter workbook and rebuild this connected copy. These files are examples, not live Primavera P6, ERP, or approved contract data.'

    $workbook.SaveAs($outputWorkbook, 51)
    $saved = $true
    $workbook.Close($true)
    $workbook = $null
    $excel.Quit()
    $excel = $null
    Write-Output "Created and refreshed: $outputWorkbook"
} finally {
    if ($workbook -ne $null) {
        try { $workbook.Close($false) } catch {}
    }
    if ($excel -ne $null) {
        try { $excel.Quit() } catch {}
    }
    if ($workbook -ne $null) { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($workbook) }
    if ($excel -ne $null) { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($excel) }
    [GC]::Collect()
    [GC]::WaitForPendingFinalizers()
    if (Test-Path -LiteralPath $stagingWorkbook) {
        try { Remove-Item -LiteralPath $stagingWorkbook -Force -ErrorAction Stop }
        catch { Write-Warning "Temporary setup copy could not be removed: $stagingWorkbook" }
    }
    if (-not $saved -and (Test-Path -LiteralPath $outputWorkbook)) {
        Write-Warning "An unverified partial output exists at $outputWorkbook. The starter workbook remains unchanged."
    }
}
