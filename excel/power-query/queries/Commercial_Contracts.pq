let
    Source = Csv.Document(File.Contents(pExportRoot & "\commercial\commercial_contract_export.csv"), [Delimiter=",", Encoding=65001, QuoteStyle=QuoteStyle.Csv]),
    Headers = Table.PromoteHeaders(Source, [PromoteAllScalars=true]),
    Types = Table.TransformColumnTypes(Headers, {
        {"OriginalContractValue", type number}, {"ApprovedVariationValue", type number},
        {"RevisedContractValue", type number}, {"ContractStartDate", type date}, {"ContractFinishDate", type date}
    }, "en-US")
in
    Types
