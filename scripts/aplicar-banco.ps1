# Aplica as migrações do banco e a configuração de login num ambiente (teste ou oficial).
# Uso: powershell -File scripts/aplicar-banco.ps1 -Ambiente teste [-SoBanco]
# A senha do banco é lida de .segredos/supabase-senhas.txt (nunca vai para o GitHub).
param(
  [Parameter(Mandatory)][ValidateSet('teste', 'oficial')][string]$Ambiente,
  [switch]$SoBanco
)
$ErrorActionPreference = 'Continue'
$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$refs = @{ teste = 'tkmzwaydxgcopntaoopr'; oficial = 'myzfetphasonyisqmado' }
$sites = @{ teste = 'https://marinioro.github.io/marini-oro/teste/'; oficial = 'https://marinioro.github.io/marini-oro/' }
$ref = $refs[$Ambiente]
$linha = Get-Content "$root\.segredos\supabase-senhas.txt" | Where-Object { $_ -like "marini-$Ambiente = *" }
$env:SUPABASE_DB_PASSWORD = ($linha -split ' = ', 2)[1]
$env:SITE_URL = $sites[$Ambiente]

npx -y supabase@latest link --project-ref $ref --yes
if ($LASTEXITCODE) { throw 'Falhou ao ligar ao projeto (ele está pausado?)' }
npx -y supabase@latest db push --remote=$ref --yes
if ($LASTEXITCODE) { throw 'Falhou ao aplicar as migrações' }
if (-not $SoBanco) {
  npx -y supabase@latest config push --remote=$ref --yes
  if ($LASTEXITCODE) { throw 'Falhou ao enviar a configuração' }
}
