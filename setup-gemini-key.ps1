$ErrorActionPreference = "Stop"
$target = Join-Path $PSScriptRoot ".env.local"

if (Test-Path -LiteralPath $target) {
  Write-Output "Ya existe la configuración local. No se modificó."
  exit 0
}

$secureKey = Read-Host "Pega tu clave de Gemini (la entrada no se mostrará)" -AsSecureString
$pointer = [IntPtr]::Zero
$plainKey = $null
$bytes = $null
$saveFailed = $false

try {
  $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
  $plainKey = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
  if ([string]::IsNullOrWhiteSpace($plainKey) -or $plainKey.Contains([char]10) -or $plainKey.Contains([char]13)) {
    throw "La clave no es válida."
  }

  $bytes = [System.Text.UTF8Encoding]::new($false).GetBytes("GEMINI_API_KEY=" + $plainKey + [Environment]::NewLine)
  $stream = [System.IO.File]::Open($target, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)
  try { $stream.Write($bytes, 0, $bytes.Length) }
  finally { $stream.Dispose() }

  $acl = Get-Acl -LiteralPath $target
  $acl.SetAccessRuleProtection($true, $false)
  $user = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
  $rule = [System.Security.AccessControl.FileSystemAccessRule]::new(
    $user,
    [System.Security.AccessControl.FileSystemRights]::FullControl,
    [System.Security.AccessControl.AccessControlType]::Allow
  )
  $acl.SetAccessRule($rule)
  Set-Acl -LiteralPath $target -AclObject $acl
  Write-Output "Clave guardada en un archivo local protegido. Reinicia WinnerLab para conectarlo."
}
catch {
  if (Test-Path -LiteralPath $target) { Remove-Item -LiteralPath $target -Force -ErrorAction SilentlyContinue }
  Write-Output "No se pudo guardar la clave. El archivo local temporal fue eliminado."
  $saveFailed = $true
}
finally {
  if ($pointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
  if ($secureKey) { $secureKey.Dispose() }
  if ($bytes) { [Array]::Clear($bytes, 0, $bytes.Length) }
  $plainKey = $null
  $bytes = $null
}
if ($saveFailed) { exit 1 }

