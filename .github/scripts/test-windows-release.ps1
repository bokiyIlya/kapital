$ErrorActionPreference = 'Stop'
$runtimePath = "${env:ProgramFiles(x86)}\Microsoft\EdgeWebView\Application"
if (!(Test-Path $runtimePath)) {
  $installer = Join-Path $env:RUNNER_TEMP 'WebView2Setup.exe'
  Invoke-WebRequest 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -OutFile $installer -UseBasicParsing
  $install = Start-Process $installer -ArgumentList '/silent','/install' -PassThru -Wait
  if ($install.ExitCode -ne 0) { throw "WebView2 install failed: $($install.ExitCode)" }
}
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$app = Start-Process (Resolve-Path Kapital.exe).Path -PassThru
function Find-AppControl([string]$name) {
  $condition = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::NameProperty, $name)
  $deadline = (Get-Date).AddSeconds(50)
  do {
    $app.Refresh()
    if ($app.HasExited) { throw "Application exited: $($app.ExitCode)" }
    if ($app.MainWindowHandle -ne [IntPtr]::Zero) {
      $window = [System.Windows.Automation.AutomationElement]::FromHandle($app.MainWindowHandle)
      $element = $window.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $condition)
      if ($element) { return $element }
    }
    Start-Sleep -Milliseconds 400
  } while ((Get-Date) -lt $deadline)
  if ($window) {
    $visibleNames = $window.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition) | ForEach-Object { $_.Current.Name } | Where-Object { $_ } | Select-Object -First 35
    Write-Host "Window: $($window.Current.Name). Controls: $($visibleNames -join ', ')"
  }
  throw "Control did not appear: $name"
}
try {
  $settings = Find-AppControl 'Настройки'
  $settings.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
  $check = Find-AppControl 'Проверить обновление'
  $check.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
  $null = Find-AppControl "Установлена актуальная версия $env:KAPITAL_VERSION."
} finally {
  if (!$app.HasExited) { $app.CloseMainWindow() | Out-Null }
}
