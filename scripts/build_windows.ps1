$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path $PSScriptRoot -Parent)
$version='1.0.2903.40'
$package='.cache/toolchain/webview2.zip'
$source='.cache/toolchain/webview2'
$target='runtime/desktop'
if (!(Test-Path -LiteralPath $package)) {
  $lower="https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg"
  New-Item -ItemType Directory -Path .cache/toolchain -Force | Out-Null
  Invoke-WebRequest -Uri $lower -OutFile $package
}
if ((Get-FileHash -LiteralPath $package).Hash -ne 'EF128016DD1E51C59178C827ED5B8AA3322C57AFA8675D930F8109505542AD74') { throw 'WebView2 checksum mismatch' }
if (!(Test-Path $source)) { Expand-Archive -LiteralPath $package -DestinationPath $source }
New-Item -ItemType Directory -Path $target -Force | Out-Null
$files=@('lib/net462/Microsoft.Web.WebView2.Core.dll','lib/net462/Microsoft.Web.WebView2.WinForms.dll','runtimes/win-x64/native/WebView2Loader.dll','LICENSE.txt','NOTICE.txt')
foreach ($file in $files) { Copy-Item -LiteralPath "$source/$file" -Destination $target -Force }
$compiler="$env:WINDIR/Microsoft.NET/Framework64/v4.0.30319/csc.exe"
$refs=(Resolve-Path $target).Path
& $compiler /nologo /codepage:65001 /optimize+ /target:winexe /platform:x64 /win32icon:windows\lady.ico '/out:太太助手.exe' /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.Web.Extensions.dll "/reference:$refs\Microsoft.Web.WebView2.Core.dll" "/reference:$refs\Microsoft.Web.WebView2.WinForms.dll" windows\LadyLex.cs
if ($LASTEXITCODE -ne 0) { throw 'C# compilation failed' }
Get-Item -LiteralPath '太太助手.exe' | Select-Object FullName,Length
