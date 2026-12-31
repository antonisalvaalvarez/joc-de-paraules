# Crea la clau de signatura de l'app (una sola vegada) i t'ajuda a posar-la a GitHub.
# La clau es desa a Documents, fora del repositori. Fes-ne una còpia de seguretat.
$ErrorActionPreference = 'Stop'
$carpeta = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'clau-joc-de-paraules'
$clau = Join-Path $carpeta 'joc.p12'
$fitxerContrasenya = Join-Path $carpeta 'contrasenya.txt'

if (-not (Test-Path $clau)) {
    $keytool = (Get-Command keytool -ErrorAction SilentlyContinue).Source
    if (-not $keytool) {
        $keytool = (Get-ChildItem 'C:\Program Files\*\*\bin\keytool.exe' -ErrorAction SilentlyContinue | Select-Object -First 1).FullName
    }
    if (-not $keytool) {
        Write-Host 'Falta Java. Executa:  winget install Microsoft.OpenJDK.17  i torna-ho a provar.'
        exit 1
    }
    New-Item -ItemType Directory -Force $carpeta | Out-Null
    $contrasenya = [guid]::NewGuid().ToString('N')
    & $keytool -genkeypair -storetype PKCS12 -keystore $clau -alias joc -keyalg RSA -keysize 2048 -validity 10000 -storepass $contrasenya -keypass $contrasenya -dname 'CN=Joc de paraules'
    if ($LASTEXITCODE -ne 0) { Write-Host 'No s''ha pogut crear la clau.'; exit 1 }
    Set-Content -Path $fitxerContrasenya -Value $contrasenya -NoNewline
}

Write-Host 'A GitHub: repositori > Settings > Secrets and variables > Actions > New repository secret'
Set-Clipboard -Value ([Convert]::ToBase64String([IO.File]::ReadAllBytes($clau)))
Read-Host 'Nom: ANDROID_KEYSTORE_BASE64. El valor ja es al porta-retalls (Ctrl+V). Desa i prem Enter'
Set-Clipboard -Value (Get-Content $fitxerContrasenya -Raw)
Read-Host 'Nom: ANDROID_KEYSTORE_PASSWORD. El valor ja es al porta-retalls (Ctrl+V). Desa i prem Enter'
Set-Clipboard -Value ' '
Write-Host "Fet. Guarda una copia de la carpeta $carpeta en un lloc segur."
