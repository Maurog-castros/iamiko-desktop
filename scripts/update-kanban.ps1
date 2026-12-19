# Script para documentar progreso en tablero Kanban
# URL: https://kanban.maurocastro.cl

$KANBAN_URL = "https://kanban.maurocastro.cl"
$API_KEY = $env:KANBAN_API_KEY
if (-not $API_KEY) {
    $envFile = Join-Path $PSScriptRoot '..\.env'
    if (Test-Path -LiteralPath $envFile) {
        foreach ($line in Get-Content -LiteralPath $envFile) {
            if ($line -match '^\s*(?:KANBAN_API_KEY|apikeykanban)\s*=\s*(.+)$') {
                $API_KEY = $Matches[1].Trim().Trim('"').Trim("'")
                break
            }
        }
    }
}
if (-not $API_KEY) { throw 'Configura KANBAN_API_KEY antes de actualizar el tablero.' }

# Función para agregar tarea al Kanban
function Add-KanbanTask {
    param(
        [string]$Title,
        [string]$Description,
        [string]$Status = "todo"
    )

    $body = @{
        title = $Title
        description = $Description
        status = $Status
    } | ConvertTo-Json

    $headers = @{
        "Authorization" = "Bearer $API_KEY"
        "Content-Type" = "application/json"
    }

    try {
        $response = Invoke-RestMethod -Uri "$KANBAN_URL/api/tasks" -Method POST -Body $body -Headers $headers
        Write-Host "✓ Tarea agregada: $($response.id)" -ForegroundColor Green
        return $response
    }
    catch {
        Write-Host "✗ Error al agregar tarea: $_" -ForegroundColor Red
        return $null
    }
}

# Función para actualizar estado de tarea
function Update-KanbanTaskStatus {
    param(
        [string]$TaskId,
        [string]$NewStatus
    )

    $body = @{
        status = $NewStatus
    } | ConvertTo-Json

    $headers = @{
        "Authorization" = "Bearer $API_KEY"
        "Content-Type" = "application/json"
    }

    try {
        $response = Invoke-RestMethod -Uri "$KANBAN_URL/api/tasks/$TaskId" -Method PUT -Body $body -Headers $headers
        Write-Host "✓ Tarea $TaskId actualizada a: $NewStatus" -ForegroundColor Green
        return $response
    }
    catch {
        Write-Host "✗ Error al actualizar tarea: $_" -ForegroundColor Red
        return $null
    }
}

# Función para agregar nota de progreso
function Add-KanbanNote {
    param(
        [string]$Title,
        [string]$Content,
        [string]$Phase
    )

    $body = @{
        title = $Title
        content = $Content
        phase = $Phase
        timestamp = (Get-Date -Format "yyyy-MM-dd HH:mm:ss")
    } | ConvertTo-Json

    $headers = @{
        "Authorization" = "Bearer $API_KEY"
        "Content-Type" = "application/json"
    }

    try {
        $response = Invoke-RestMethod -Uri "$KANBAN_URL/api/notes" -Method POST -Body $body -Headers $headers
        Write-Host "✓ Nota agregada: $($response.id)" -ForegroundColor Green
        return $response
    }
    catch {
        Write-Host "✗ Error al agregar nota: $_" -ForegroundColor Red
        return $null
    }
}

# Documentar inicio del proyecto
Write-Host "`n=== IAMIKO Desktop - Ingeniería Inversa Claude Code ===" -ForegroundColor Cyan
Write-Host "Fecha: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')" -ForegroundColor Yellow
Write-Host "Plataforma: Windows" -ForegroundColor Yellow
Write-Host ""

# Agregar tareas iniciales
$tasks = @(
    @{
        Title = "Setup inicial del proyecto IAMIKO Desktop"
        Description = "Crear estructura base de Electron + TypeScript + Vite para Windows"
        Status = "done"
    },
    @{
        Title = "Configurar Electron Main Process"
        Description = "Implementar window management e IPC handlers"
        Status = "done"
    },
    @{
        Title = "Crear UI básica del renderer"
        Description = "Implementar interfaz con terminal output y controles"
        Status = "done"
    },
    @{
        Title = "Configurar Electron Builder para Windows"
        Description = "Setup de NSIS installer y electron-builder.yml"
        Status = "done"
    },
    @{
        Title = "Documentación de Windows Code Signing"
        Description = "Crear guía completa de signing con certificados"
        Status = "done"
    },
    @{
        Title = "Instalar dependencias del proyecto"
        Description = "Ejecutar npm install para instalar todas las dependencias"
        Status = "todo"
    },
    @{
        Title = "Integrar Claude Code CLI"
        Description = "Investigar e integrar Claude Code en la app"
        Status = "todo"
    },
    @{
        Title = "Implementar terminal emulation"
        Description = "Crear componente de terminal interactiva"
        Status = "todo"
    },
    @{
        Title = "Configurar Windows Code Signing"
        Description = "Obtener certificado y configurar signing"
        Status = "todo"
    },
    @{
        Title = "Crear primera build de prueba"
        Description = "Generar build Windows y testear funcionalidad"
        Status = "todo"
    }
)

Write-Host "Agregando tareas al tablero Kanban..." -ForegroundColor Cyan

foreach ($task in $tasks) {
    Add-KanbanTask -Title $task.Title -Description $task.Description -Status $task.Status
}

# Agregar nota de progreso inicial
Add-KanbanNote -Title "Inicio Proyecto IAMIKO Desktop" -Content "
Proyecto iniciado para ingeniería inversa de Claude Code para Windows.

Estructura creada:
✓ Electron main process con TypeScript
✓ Preload script con context bridge
✓ Renderer UI con Vite
✓ Electron Builder configurado para NSIS
✓ Documentación de Windows signing

Próximos pasos:
- Instalar dependencias
- Investigar Claude Code API
- Implementar terminal emulation
- Configurar code signing

Plataforma: Windows
Stack: Electron + TypeScript + Vite
" -Phase "Setup"

Write-Host "`n=== Progreso documentado exitosamente ===" -ForegroundColor Green
Write-Host "Verifica el tablero en: $KANBAN_URL" -ForegroundColor Cyan
