# Integración IAmiko Desktop ↔ IAmiko Browser Agent

## Arquitectura

Desktop (modo directo o Harness) → puente HTTP en 127.0.0.1:18791
→ panel lateral de Chrome → agente y herramientas existentes
→ resultado → Desktop → contexto de la próxima consulta.

El puente se inicia bajo demanda mediante un código aleatorio de 256 bits.
No utiliza la API key de Desktop, el token de la extensión ni un servidor externo
para el transporte entre aplicaciones. El agente de Chrome sí usa su proveedor
IAmiko habitual al ejecutar la tarea.

## Instalar el componente Chrome

El parche está preparado para el checkout de chromeExtensionIamiko v0.2.4.
Conserva la lógica del agente y agrega el puente al panel lateral, sin cambiar
el manifiesto (ya autoriza HTTP y HTTPS).

Desde PowerShell:

```powershell
git -C C:\DEV\chromeExtensionIamiko apply --check C:\DEV\iamiko-desktop\integrations\chrome-extension\desktop-bridge.patch
git -C C:\DEV\chromeExtensionIamiko apply C:\DEV\iamiko-desktop\integrations\chrome-extension\desktop-bridge.patch
```

Ejecuta la segunda línea solo si la primera termina con código 0. Si hay
conflictos, no fuerces el parche. En chrome://extensions, recarga IAmiko Browser
Agent y vuelve a abrir su panel. No publiques este parche como release sin
revisar sus pruebas y el flujo completo.

## Modo autónomo

También puedes cargar la copia ya preparada en out/chrome-agent mediante Cargar descomprimida en chrome://extensions. Usa una sola instancia y mantén abierto el panel lateral.

En Desktop selecciona DeepSeek Harness y pulsa Conectar Chrome. Pega el código en Configuración → Desktop del panel y pulsa Conectar Desktop. Cierra la configuración. El botón de Desktop renueva el código si vuelves a pulsarlo.

Escribe «Resume la pestaña actual» o «Busca el botón de ayuda y ábrelo». El modelo recibe siete herramientas nativas registradas mediante un plugin temporal de DSH. chrome_list_tabs enumera pestañas web de todas las ventanas normales con título, origen e identificador. Omite incógnito y páginas protegidas. chrome_select_tab fija el destino del turno sin cambiar el foco. chrome_inspect devuelve texto visible y controles. chrome_click, chrome_fill, chrome_navigate y chrome_scroll requieren aprobación individual en el panel. Los resultados pasan al modelo de Desktop y pueden quedar en el historial de DSH. Evita pestañas con secretos o información privada.

El adaptador aplica el mismo control de turno que la extensión 0.4.3 (goals.js y completion.js). Al comenzar, IAmiko divide la solicitud en objetivos verificables y el modelo los recibe en cada paso. No hay límite fijo de acciones. Tras tres lecturas idénticas el modelo recibe un aviso de falta de progreso y tras seis se desactivan las herramientas del turno. Después de un clic o de rellenar un campo, Desktop lee la página con chrome_observe, que no renumera los controles inspeccionados ni requiere aprobación. Solo se envían completas las tres últimas inspecciones. Antes de entregar la respuesta final, un auditor compara cada objetivo con las líneas observadas. Si falta evidencia el modelo dispone de un intento más. Si sigue sin evidencia, la respuesta indica qué objetivos quedaron pendientes. La verificación suma dos consultas a IAmiko por turno.

Las respuestas llegan por streaming. Un evento [DONE] o finish_reason termina la lectura y tras 25 segundos sin datos se corta la petición. Un rechazo desactiva las herramientas y el modelo debe terminar con lo observado. Si la extensión bloquea un segundo clic de borrado, el turno termina con un mensaje local sin consultar al modelo. Las acciones iniciadas pueden tener efectos incluso si cancelas. Requiere un proveedor compatible con tool_calls. chrome_observe requiere la versión actual de desktop-bridge.js. Con una copia anterior la lectura posterior falla y el modelo debe inspeccionar la página. El modo directo conserva la delegación manual mediante /browser. Para cerrar el puente usa /browser desconectar.

## Pruebas

npm test incluye una ejecución con el DSH vecino cuando está instalado. Para verificar el circuito con Chromium, prepara out/chrome-agent con los archivos de distribución de la extensión y el parche aplicado. Ejecuta python tests/chrome-e2e.py desde la raíz tras compilar Desktop. Requiere Playwright con Chromium instalado y el puerto 18791 libre. Usa un perfil temporal y un proveedor simulado.

Prueba multipestaña con python tests/chrome-tabs-e2e.py. IAMIKO_LIVE=1 utiliza la clave IAMIKO_API_KEY del proceso de Desktop y consume cuota. La extensión solo requiere el código temporal de emparejamiento para este modo.

## Video local

Con Python 3.14, ffmpeg y ffprobe en PATH, ejecuta una vez `python scripts/setup_video.py` desde la raíz. Los paquetes y el modelo quedan en out. Recarga la extensión y vuelve a vincular Desktop tras actualizar. Abre una publicación individual pública por plataforma y pide «Descarga y transcribe los videos de TikTok e Instagram». Desktop consulta las direcciones de las publicaciones abiertas en ventanas normales y ejecuta el proceso local sin entregar cookies ni claves al descargador. Usa C:\DEV\videos y conserva la caché de MP4, TXT y SRT en out/verified. El resultado automático puede contener errores. No sobrescribe archivos diferentes con el mismo nombre.
