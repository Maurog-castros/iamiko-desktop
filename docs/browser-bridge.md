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

Escribe «Resume la pestaña actual» o «Busca el botón de ayuda y ábrelo». El modelo recibe cinco herramientas nativas registradas mediante un plugin temporal de DSH. chrome_inspect devuelve texto visible y controles. chrome_click, chrome_fill, chrome_navigate y chrome_scroll requieren aprobación individual en el panel. Los resultados pasan al modelo de Desktop y pueden quedar en el historial de DSH. Evita pestañas con secretos o información privada.

Cada turno admite hasta 12 acciones consecutivas en la misma pestaña. Después de un rechazo el modelo debe terminar con lo observado. Las acciones iniciadas pueden tener efectos incluso si cancelas. El modo conectado usa respuestas sin streaming y requiere un proveedor compatible con tool_calls. El modo directo conserva la delegación manual mediante /browser. Para cerrar el puente usa /browser desconectar.

## Pruebas

npm test incluye una ejecución con el DSH vecino cuando está instalado. Para verificar el circuito con Chromium, prepara out/chrome-agent con los archivos de distribución de la extensión y el parche aplicado. Ejecuta python tests/chrome-e2e.py desde la raíz tras compilar Desktop. Requiere Playwright con Chromium instalado y el puerto 18791 libre. Usa un perfil temporal y un proveedor simulado.
