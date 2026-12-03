let
    Source = Csv.Document(File.Contents(pExportRoot & "\erp\erp_actual_cost_export.csv"), [Delimiter=",", Encoding=65001, QuoteStyle=QuoteStyle.Csv]),
    Headers = Table.PromoteHeaders(Source, [PromoteAllScalars=true]),
    Types = Table.TransformColumnTypes(Headers, {
        {"TransactionDate", type date}, {"PostingDate", type date}, {"ActualCostAmount", type number}
    }, "en-US")
in
    Types
