let
    Settings = Excel.CurrentWorkbook(){[Name="tblSettings"]}[Content],
    ExportRoot = Text.From(Settings{[Setting="ExportRoot"]}[Value])
in
    ExportRoot
