$ErrorActionPreference = 'Stop'
$taskDirectory = 'D:\Projects\Jungle\outputs\project-documentation'
$documentPath = Join-Path $taskDirectory 'VOW_Project_Status_and_Rebuild_Guide.docx'
$pdfPath = Join-Path $taskDirectory 'rendered\VOW_Project_Status_and_Rebuild_Guide.pdf'
New-Item -ItemType Directory -Path (Join-Path $taskDirectory 'rendered') -Force | Out-Null
$wordApplication = $null
$wordDocument = $null
try {
    $wordApplication = New-Object -ComObject Word.Application
    $wordApplication.Visible = $false
    $wordApplication.DisplayAlerts = 0
    $wordDocument = $wordApplication.Documents.Open($documentPath, $false, $false)
    foreach ($contentsTable in $wordDocument.TablesOfContents) { $contentsTable.Update() }
    $wordDocument.Fields.Update() | Out-Null
    $wordDocument.Repaginate()
    $pageCount = $wordDocument.ComputeStatistics(2)
    $wordDocument.Save()
    $wordDocument.ExportAsFixedFormat($pdfPath, 17)
    [PSCustomObject]@{Document=$documentPath;Pdf=$pdfPath;Pages=$pageCount} | ConvertTo-Json
} finally {
    if ($wordDocument) { $wordDocument.Close(0) }
    if ($wordApplication) { $wordApplication.Quit() }
}
