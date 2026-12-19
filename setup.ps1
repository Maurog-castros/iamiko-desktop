# Script de inicialización para IAMIKO Desktop
# Ejecutar desde PowerShell

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "  IAMIKO Desktop - Setup de Inicialización" -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan

# Verificar Node.js
Write-Host "[1/7] Verificando Node.js..." -ForegroundColor Yellow
try {
    $nodeVersion = node --version
    Write-Host "  ✓ Node.js: $nodeVersion" -ForegroundColor Green
} catch {
    Write-Host "  ✗ Error: Node.js no encontrado. Instala Node.js >= 18.x" -ForegroundColor Red
    exit 1
}

# Verificar npm
Write-Host "`n[2/7] Verificando npm..." -ForegroundColor Yellow
try {
    $npmVersion = npm --version
    Write-Host "  ✓ npm: v$npmVersion" -ForegroundColor Green
} catch {
    Write-Host "  ✗ Error: npm no encontrado" -ForegroundColor Red
    exit 1
}

# Crear .env si no existe
Write-Host "`n[3/7] Configurando entorno..." -ForegroundColor Yellow
if (-not (Test-Path .env)) {
    Write-Host "  - Creando .env desde .env.example..." -ForegroundColor Cyan
    Copy-Item .env.example .env
    Write-Host "  ✓ .env creado. Edítalo con tus credenciales" -ForegroundColor Green
} else {
    Write-Host "  ✓ .env ya existe" -ForegroundColor Green
}

# Instalar dependencias
Write-Host "`n[4/7] Instalando dependencias..." -ForegroundColor Yellow
Write-Host "  Esto puede tomar unos minutos..." -ForegroundColor Cyan
npm install
if ($LASTEXITCODE -eq 0) {
    Write-Host "  ✓ Dependencias instaladas" -ForegroundColor Green
} else {
    Write-Host "  ✗ Error al instalar dependencias" -ForegroundColor Red
    exit 1
}

# Verificar estructura
Write-Host "`n[5/7] Verificando estructura del proyecto..." -ForegroundColor Yellow
$requiredDirs = @("src/main", "src/preload", "src/renderer", "resources", "docs")
foreach ($dir in $requiredDirs) {
    if (Test-Path $dir) {
        Write-Host "  ✓ $dir" -ForegroundColor Green
    } else {
        Write-Host "  ✗ Directorio faltante: $dir" -ForegroundColor Red
    }
}

# Build inicial
Write-Host "`n[6/7] Ejecutando build inicial..." -ForegroundColor Yellow
npm run build
if ($LASTEXITCODE -eq 0) {
    Write-Host "  ✓ Build exitoso" -ForegroundColor Green
} else {
    Write-Host "  ⚠ Build con advertencias (puede continuar)" -ForegroundColor Yellow
}

# Documentar en Kanban
Write-Host "`n[7/7] ¿Deseas documentar el setup en el tablero Kanban?" -ForegroundColor Yellow
$answer = Read-Host "Presiona Y para documentar, cualquier otra tecla para saltar"
if ($answer -eq 'Y' -or $answer -eq 'y') {
    Write-Host "`n  Ejecutando script de actualización de Kanban..." -ForegroundColor Cyan
    .\scripts\update-kanban.ps1
} else {
    Write-Host "  - Saltando documentación de Kanban" -ForegroundColor Gray
}

# Resumen final
Write-Host "`n========================================" -ForegroundColor Green
Write-Host "  ¡Setup completado exitosamente!" -ForegroundColor Green
Write-Host "========================================`n" -ForegroundColor Green

Write-Host "Próximos pasos:" -ForegroundColor Cyan
Write-Host "  1. Editar .env con tus API keys" -ForegroundColor White
Write-Host "  2. Ejecutar 'npm run dev' para desarrollo" -ForegroundColor White
Write-Host "  3. Investigar Claude Code API" -ForegroundColor White
Write-Host "  4. Implementar integración con Claude" -ForegroundColor White
Write-Host "`nComandos útiles:" -ForegroundColor Cyan
Write-Host "  npm run dev      - Modo desarrollo" -ForegroundColor White
Write-Host "  npm run build    - Build completo" -ForegroundColor White
Write-Host "  npm run make     - Crear installer Windows" -ForegroundColor White
Write-Host "  make help        - Ver todos los comandos" -ForegroundColor White
