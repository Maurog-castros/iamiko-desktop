# IAmiko Desktop para Windows

Abre **Iniciar IAmiko.cmd** para reutilizar la compilación si el código y la
configuración siguen iguales. También puedes ejecutar `npm ci` una vez y
`npm run dev` para compilar y abrir Electron. Con la compilación lista,
`npm start` abre la app directamente.

- Configura la variable de usuario de Windows `IAMIKO_API_KEY` y abre una
  terminal nueva. El proceso principal llama a
  `https://ia.iamiko.cl/v1/chat/completions` con el modelo `auto-vscode`. No se
  carga el archivo .env.
- **IAmiko directo** mantiene la conversación en memoria.
- **Imágenes**: pega capturas con Ctrl + V, hasta cuatro por mensaje. En modo
  directo se envían a IAmiko. Con Harness, IAmiko las describe primero y DSH
  recibe esa descripción como texto. No se admiten en comandos como `/ps`.
- **DeepSeek Harness** requiere el repositorio vecino `..\DeepseekHarness` con
  `pnpm install` realizado. Para otra ubicación, define `IAMIKO_HARNESS_DIR`.
  Usa una versión de Node compatible con el package.json de DSH. El perfil
  headless arranca por turno en modo de solo lectura. Un adaptador temporal en
  127.0.0.1 traduce los mensajes de DSH y envía el contexto del sistema y la
  conversación a IAmiko. El proceso DSH recibe una clave temporal local. El
  modelo puede usar las herramientas de solo lectura read, glob y grep de DSH:
  si pides «revisa el repo C:\DEV\proyecto», lee la carpeta, resume lo
  encontrado y pregunta cómo avanzar. Estas lecturas no piden aprobación y
  alcanzan cualquier archivo que tu usuario de Windows pueda leer, con un
  máximo de 40 por turno. El contenido leído se envía a IAmiko y queda en la
  sesión de DSH. Las escrituras y PowerShell de DSH siguen desactivados. Los
  comandos locales se ejecutan desde Desktop, fuera del aislamiento de Harness.
- **Equipo local → Servidores MCP** inicia una consulta del perfil headless
  de Desktop y sus conectores configurados. Muestra el estado del gestor,
  nombres de servidores, estado de conexión y cantidad de herramientas.
  La consulta termina y cierra las conexiones. Usa **Actualizar** para repetirla.
  No incluye otras instancias de Harness, perfiles Web ni configuraciones de Codex.
- **Conectar Chrome** copia un código para Configuración → Desktop de la extensión actualizada. Con el panel abierto y DeepSeek Harness seleccionado, pide en lenguaje natural que inspeccione la pestaña o interactúe con ella. Las acciones requieren aprobación en Chrome. Consulta la [guía del puente](docs/browser-bridge.md).
- **Equipo local → Elegir carpeta** fija el directorio inicial de este chat.
  Requiere PowerShell 7 en Program Files. En ambos modos puedes usar:
  - `/listar` muestra los archivos. Puedes autorizar esta consulta en el chat
    hasta cambiar o desconectar la carpeta.
  - `/ps Get-Location` ejecuta el comando que escribas tras confirmarlo.
  - `/agente busca los cinco archivos más grandes` envía la petición a IAmiko
    para proponer un comando. Revisa el comando antes de aprobarlo.
  - PowerShell usa tus permisos de Windows y puede salir de la carpeta,
    escribir y usar la red. Evita ejecutar comandos que no entiendas.
    El límite es de 30 segundos y 12 000 caracteres de salida. Detener
    no revierte cambios. **Preparar salida para compartir** copia la salida
    al borrador para que puedas quitar información privada antes de enviarla.
- **C:\DEV** adjunta una consulta local del primer nivel en ambos modos. Se
  activa al escribir una solicitud de proyectos que mencione esa ruta y puedes
  desactivarlo antes de enviar. El botón también prepara una consulta si el
  mensaje está vacío. El informe incluye nombres de carpetas, rama, cantidad de
  entradas Git pendientes, referencia local de seguimiento, fecha e
  identificador del último commit. No incluye contenido de archivos, nombres de
  archivos ni mensajes de commit. Los datos adjuntos forman parte del contexto
  del chat y de la sesión de Harness. Para empezar sin esos datos abre un chat
  nuevo.
- El informe desplegable distingue errores de acceso, carpetas sin Git y
  repositorios sin commits. Omite enlaces de primer nivel y cambios internos de
  submódulos. No consulta remotos. Una carpeta nueva sin seguimiento puede
  contar como una sola entrada.
- **Nuevo chat** abre una conversación independiente en el modo actual. Puedes
  buscar por título, recuperar el contexto y volver a tus borradores durante la
  sesión. La X quita un chat de la lista y descarta su borrador. Las sesiones de
  Harness quedan en la carpeta dsh de los datos de usuario de Electron. La
  interfaz no recupera sesiones tras reiniciar. Detener interrumpe el cliente
  local y no garantiza que el servidor haya dejado de procesar la petición.
- Usa Ctrl + N para iniciar un chat, Ctrl + K para buscar, Ctrl + L para
  escribir y Esc para detener. Las respuestas aparecen por fragmentos y admiten
  Markdown al terminar. El botón Copiar conserva el formato original.
- `npm test` compila el proceso principal y ejecuta pruebas locales. En
  PowerShell, `$env:IAMIKO_LIVE='1'` habilita pruebas reales que consumen cuota
  de IAmiko.

Esta versión se prueba desde el código fuente. Las instrucciones anteriores
sobre Claude Code y empaquetado se conservan abajo como referencia histórica.

---

## IAMIKO Desktop - Windows Build

Aplicación de escritorio basada en Claude Code para Windows

## 📋 Descripción

IAMIKO Desktop es una aplicación de escritorio que integra Claude Code,
permitiendo ejecutar comandos de IA directamente desde la interfaz de Windows.
Este proyecto es el resultado de una ingeniería inversa documentada para crear
un cliente desktop nativo.

## 🎯 Objetivos

- [x] Crear estructura base de Electron + TypeScript
- [x] Implementar UI básica con terminal output
- [x] Configurar Windows code signing
- [ ] Integrar Claude Code CLI
- [ ] Implementar terminal emulation completa
- [ ] Crear installer Windows distributable

## 🛠️ Stack Tecnológico

- **Electron** v28.x - Framework de escritorio
- **TypeScript** v5.x - Tipación estática
- **Vite** v5.x - Build tool y dev server
- **Node.js** >= 18.x - Runtime backend
- **Electron Builder** - Empaquetado para Windows

## 📦 Requisitos

- Node.js >= 18.x
- npm o pnpm
- Windows SDK (para code signing opcional)
- Certificado de código digital (para release distribuido)

## 🚀 Quick Start

### Instalación

```bash
# Ejecutar setup automático
powershell -ExecutionPolicy Bypass -File setup.ps1

# O manual:
npm install
```

### Desarrollo

```bash
# Iniciar modo desarrollo
npm run dev

# O usar make:
make dev
```

### Build

```bash
# Build completo
npm run build

# Build para Windows con installer
npm run make

# Solo pack (sin installer)
npm run pack
```

## 📁 Estructura del Proyecto

```text
iamiko-desktop/
├── src/
│   ├── main/              # Electron main process
│   │   └── main.ts       # Entry point
│   ├── preload/           # Preload scripts (context bridge)
│   │   └── preload.ts
│   └── renderer/          # UI (Vite + TypeScript)
│       ├── index.html
│       ├── main.ts
│       └── style.css
├── resources/             # Recursos de la app (iconos, certificados)
├── dist/                  # Build outputs
├── docs/                  # Documentación
│   ├── REVERSE_ENGINEERING.md
│   └── windows-signing.md
├── scripts/               # Scripts de automatización
│   └── update-kanban.ps1
├── package.json
├── tsconfig.json
├── vite.config.ts
├── electron-builder.yml
├── Makefile
├── setup.ps1
└── .env.example
```

## 🎨 UI Features

- **Terminal Output**: Consola interactiva para ver resultados
- **Command Input**: Campo de texto para ejecutar comandos
- **Quick Actions**: Botones de acceso rápido (help, status, version)
- **Status Indicator**: Estado de conexión con Claude Code
- **Dark Theme**: Interfaz moderna estilo VS Code

## 🔧 Configuración

### Variables de Ambiente

Crear archivo `.env` en root:

```env
# Claude Code API (opcional)
CLAUDE_API_KEY=your_api_key_here

# Windows Code Signing (opcional)
WIN_CERT_PATH=C:/path/to/certificate.pfx
WIN_CERT_PASSWORD=your_password

# IAMIKO/DeepSeek API
DEEPSEEK_API_KEY=your_key_here
```

### Windows Code Signing

Ver [docs/windows-signing.md](docs/windows-signing.md) para detalles completos.

## 📝 Documentación

- [Reverse Engineering Log](docs/REVERSE_ENGINEERING.md) - Progreso de
  ingeniería inversa
- [Windows Signing Guide](docs/windows-signing.md) - Configuración de certificados
- [Architecture Docs](docs/) - Documentación técnica completa

## 🔄 Tablero Kanban

El progreso del proyecto se documenta en el tablero Kanban:

- **URL**: <https://kanban.maurocastro.cl>
- **Script**: `scripts/update-kanban.ps1`

Para actualizar el tablero:

```powershell
.\scripts\update-kanban.ps1
```

## 🧪 Testing

```bash
# Ejecutar tests
npm run test

# Coverage
npm run test:coverage
```

## 📦 Distribución

### Build para Windows

```bash
# Crear installer NSIS
npm run make

# Output: dist/IAMIKO-Desktop-Setup-{version}.exe
```

### Code Signing

```bash
# Sign executable (requiere certificado)
signtool sign /f certificate.pfx /p password /tr http://timestamp.digicert.com dist/*.exe
```

## 🛠️ Comandos Makefile

```bash
make help        # Ver todos los comandos
make install     # Instalar dependencias
make dev         # Modo desarrollo
make build       # Build completo
make make        # Crear installer Windows
make clean       # Limpiar outputs
```

## 📋 Roadmap

### Fase 1: Setup (✅ Completado)

- [x] Estructura base Electron + TypeScript
- [x] UI básica con Vite
- [x] Electron Builder configurado
- [x] Documentación inicial

### Fase 2: Core Integration (🔄 En Progreso)

- [ ] Investigar Claude Code API
- [ ] Implementar IPC handlers completos
- [ ] Integrar Claude Code subprocess
- [ ] Terminal emulation

### Fase 3: Windows Specifics

- [ ] Obtener código de signing
- [ ] Configurar auto-updater
- [ ] Optimizar performance
- [ ] Crear installer personalizado

### Fase 4: Testing & Release

- [ ] Unit tests
- [ ] E2E tests
- [ ] Code signing
- [ ] Primera release pública

## 🤝 Contributing

1. Fork el proyecto
2. Crea una rama (`git checkout -b feature/amazing`)
3. Commit tus cambios (`git commit -m 'Add amazing feature'`)
4. Push a la rama (`git push origin feature/amazing`)
5. Abre un Pull Request

## 📄 Licencia

MIT License - ver [LICENSE](LICENSE) para detalles

## 📞 Soporte

- **Issues**: GitHub Issues
- **Email**: <soporte@iamiko.cl>
- **Web**: <https://iamiko.cl>

---
**Nota**: Este proyecto es el resultado de ingeniería inversa de Claude Code
para crear una aplicación desktop nativa para Windows.

**Estado actual**: Setup inicial completado ✅ | Próximo paso: Integrar Claude
Code CLI
