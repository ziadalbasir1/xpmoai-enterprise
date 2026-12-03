let
    Source = Csv.Document(File.Contents(pExportRoot & "\p6\p6_project_export.csv"), [Delimiter=",", Encoding=65001, QuoteStyle=QuoteStyle.Csv]),
    Headers = Table.PromoteHeaders(Source, [PromoteAllScalars=true]),
    Types = Table.TransformColumnTypes(Headers, {
        {"DataDate", type date}, {"BAC", type number}, {"PV", type number},
        {"EV", type number}, {"ActualCostP6", type number}
    }, "en-US")
in
    Types
