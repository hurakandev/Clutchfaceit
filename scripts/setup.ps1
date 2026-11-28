$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

Write-Host 'CLUTCH.GG v2.0 - установка локального окружения' -ForegroundColor Cyan

# --- Node.js
$nodeVersionText = (& node --version).TrimStart('v')
if (-not $nodeVersionText) { throw 'Требуется Node.js 22.12+.' }
$nodeVersion = [version]$nodeVersionText
if ($nodeVersion.Major -lt 22) {
  throw "Обнаружен Node.js $nodeVersionText. Установите Node.js 22 LTS (22.12+)."
}
Write-Host "Node.js $nodeVersionText" -ForegroundColor Green

# --- .env
if (-not (Test-Path '.env')) {
  Copy-Item '.env.example' '.env'
  Write-Host 'Создан .env из .env.example — это локальные значения, смените их перед проду.' -ForegroundColor Yellow
}

# --- npm зависимости и Prisma
Write-Host 'Устанавливаю npm-зависимости...' -ForegroundColor Cyan
cmd /c "npm install"

Write-Host 'Генерирую Prisma-клиент...' -ForegroundColor Cyan
cmd /c "npm run prisma:generate"

# --- Python-бот
$python = $null
foreach ($candidate in @('python', 'python3', 'py')) {
  if (Get-Command $candidate -ErrorAction SilentlyContinue) { $python = $candidate; break }
}
if ($python) {
  Write-Host "Ставлю зависимости бота ($python)...`n" -ForegroundColor Cyan
  & $python -m pip install --disable-pip-version-check -r bot/requirements.txt
} else {
  Write-Host 'Python не найден: бот работать не будет. API использует встроенный long polling.' -ForegroundColor Yellow
}

# --- Инфраструктура (необязательно)
if (Get-Command docker -ErrorAction SilentlyContinue) {
  Write-Host 'Поднимаю инфраструктуру (MySQL 8.4 + audit + Redis + MinIO + ClamAV)...' -ForegroundColor Cyan
  cmd /c "docker compose -f compose.infra.yml up -d"
  Write-Host 'MinIO: http://localhost:9001 (создайте bucket clutch-files).' -ForegroundColor Yellow
  Write-Host 'Примените миграции: npm run db:migrate (для перехода на MySQL: DB_DRIVER=mysql).' -ForegroundColor Yellow
} else {
  Write-Host 'Docker не найден: работаем на JSON-хранилище (DB_DRIVER=json).' -ForegroundColor Yellow
}

Write-Host ''
Write-Host 'Готово.' -ForegroundColor Green
Write-Host 'Запуск всего:      npm run dev:all' -ForegroundColor Green
Write-Host 'Только API:        npm run dev:api' -ForegroundColor Green
Write-Host 'Только бот:        npm run bot' -ForegroundColor Green
Write-Host 'Тесты:             npm test' -ForegroundColor Green
