let
    Source = Csv.Document(File.Contents(pExportRoot & "\p6\p6_monthly_progress_export.csv"), [Delimiter=",", Encoding=65001, QuoteStyle=QuoteStyle.Csv]),
    Headers = Table.PromoteHeaders(Source, [PromoteAllScalars=true]),
    Types = Table.TransformColumnTypes(Headers, {
        {"PeriodStartDate", type date}, {"PeriodEndDate", type date}, {"DataDate", type date},
        {"PlannedValue", type number}, {"EarnedValue", type number}, {"ActualCostP6", type number}
    }, "en-US")
in
    Types
