let
    Source = Csv.Document(File.Contents(pExportRoot & "\erp\erp_ar_invoice_export.csv"), [Delimiter=",", Encoding=65001, QuoteStyle=QuoteStyle.Csv]),
    Headers = Table.PromoteHeaders(Source, [PromoteAllScalars=true]),
    Types = Table.TransformColumnTypes(Headers, {
        {"InvoiceDate", type date}, {"InvoiceNetAmount", type number}
    }, "en-US")
in
    Types
