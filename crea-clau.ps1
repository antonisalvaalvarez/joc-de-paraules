# Crea la clau de signatura de l'app (una sola vegada) i la desa als secrets de GitHub.
# La clau es desa a Documents, fora del repositori. Fes-ne una còpia de seguretat.
$ErrorActionPreference = 'Stop'
$carpeta = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'clau-joc-de-paraules'
$clau = Join-Path $carpeta 'joc.p12'
$fitxerContrasenya = Join-Path $carpeta 'contrasenya.txt'

$repo = 'antonisalvaalvarez/joc-de-paraules'

# Troba un programa; si falta, l'instal·la amb winget.
function Troba($nom, $rutes, $paquet) {
    $cami = (Get-Command $nom -ErrorAction SilentlyContinue).Source
    if (-not $cami) { $cami = (Get-ChildItem $rutes -ErrorAction SilentlyContinue | Select-Object -First 1).FullName }
    if (-not $cami) {
        Write-Host "Instal·lant $paquet (accepta el que et demani)..."
        winget install --id $paquet -e --accept-source-agreements --accept-package-agreements | Out-Host
        $cami = (Get-ChildItem $rutes -ErrorAction SilentlyContinue | Select-Object -First 1).FullName
    }
    if (-not $cami) { Write-Host "No s'ha pogut instal·lar $paquet."; exit 1 }
    return $cami
}

$gh = Troba 'gh' 'C:\Program Files\GitHub CLI\gh.exe' 'GitHub.cli'

if (-not (Test-Path $clau)) {
    $keytool = Troba 'keytool' 'C:\Program Files\*\*\bin\keytool.exe' 'Microsoft.OpenJDK.17'
    New-Item -ItemType Directory -Force $carpeta | Out-Null
    $contrasenya = [guid]::NewGuid().ToString('N')
    & $keytool -genkeypair -storetype PKCS12 -keystore $clau -alias joc -keyalg RSA -keysize 2048 -validity 10000 -storepass $contrasenya -keypass $contrasenya -dname 'CN=Joc de paraules'
    if ($LASTEXITCODE -ne 0) { Write-Host 'No s''ha pogut crear la clau.'; exit 1 }
    Set-Content -Path $fitxerContrasenya -Value $contrasenya -NoNewline
}

# Inicia sessió a GitHub (s'obre el navegador) si encara no ho has fet.
$ErrorActionPreference = 'Continue'
& $gh auth status --hostname github.com *> $null
if ($LASTEXITCODE -ne 0) { & $gh auth login --hostname github.com --git-protocol https --web }

& $gh secret set ANDROID_KEYSTORE_BASE64 --repo $repo --body ([Convert]::ToBase64String([IO.File]::ReadAllBytes($clau)))
if ($LASTEXITCODE -ne 0) { Write-Host 'No s''ha pogut desar el primer secret.'; exit 1 }
& $gh secret set ANDROID_KEYSTORE_PASSWORD --repo $repo --body (Get-Content $fitxerContrasenya -Raw)
if ($LASTEXITCODE -ne 0) { Write-Host 'No s''ha pogut desar el segon secret.'; exit 1 }

Write-Host "Fet. Guarda una còpia de la carpeta $carpeta en un lloc segur."
