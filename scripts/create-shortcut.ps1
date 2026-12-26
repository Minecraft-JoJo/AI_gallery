# 在桌面和项目根目录创建「AI 画廊 Launcher」快捷方式（指向 Electron 启动器）
# 用法：npm run shortcut  或  powershell -ExecutionPolicy Bypass -File scripts/create-shortcut.ps1
param([string]$Name = "AI 画廊 Launcher")

$root = Split-Path -Parent $PSScriptRoot
$electron = Join-Path $root "node_modules\electron\dist\electron.exe"
$entry = Join-Path $root "launcher\main.js"

if (-not (Test-Path $electron)) {
  Write-Error "未找到 Electron：$electron`n请先 npm install；若下载脚本被跳过，执行：node node_modules/electron/install.js"
  exit 1
}
if (-not (Test-Path $entry)) {
  Write-Error "未找到启动器入口：$entry"
  exit 1
}

$ws = New-Object -ComObject WScript.Shell

function New-LauncherShortcut([string]$linkPath) {
  $sc = $ws.CreateShortcut($linkPath)
  $sc.TargetPath = $electron
  $sc.Arguments = "`"$entry`""
  $sc.WorkingDirectory = $root
  $sc.IconLocation = "$electron,0"
  $sc.Description = "AI 画廊 Launcher：启动本地 Web 服务并用浏览器打开 AI 生成图片管理系统"
  $sc.Save()
}

$desktop = [Environment]::GetFolderPath("Desktop")
$desktopLnk = Join-Path $desktop ($Name + ".lnk")
New-LauncherShortcut $desktopLnk
Write-Output "桌面快捷方式：$desktopLnk"

$rootLnk = Join-Path $root ($Name + ".lnk")
New-LauncherShortcut $rootLnk
Write-Output "项目内快捷方式：$rootLnk"
