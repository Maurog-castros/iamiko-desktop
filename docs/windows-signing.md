# Windows Code Signing para IAMIKO Desktop

## Requisitos

- Certificado de código digital (p.ej., DigiCert, Sectigo)
- Windows SDK instalado
- `signtool.exe` disponible en PATH

## Configuración del certificado

### 1. Obtener certificado

Comprar certificado de código digital de un CA reconocido:

- DigiCert Code Signing
- Sectigo Code Signing
- GlobalSign Code Signing

### 2. Configurar variables de entorno

Crear archivo `.env` en root:

```env
# Windows Signing
WIN_CERT_PATH=C:/path/to/certificate.pfx
WIN_CERT_PASSWORD=your_certificate_password
WIN_CERT_SUBJECT="CN=Your Company Name, O=Company, L=City, S=State, C=US"
```

### 3. Configurar electron-builder

Actualizar `electron-builder.yml`:

```yaml
win:
  signing: ${WIN_CERT_PATH}
  password: ${WIN_CERT_PASSWORD}
```

## Comandos de build

### Build con signing

```bash
# Build completo con signing
npm run make

# Solo pack (sin installer)
npm run pack

# Build para desarrollo
npm run build:win
```

## Verificación

### Verificar firma del ejecutable

```powershell
# Usar signtool
signtool verify /pa /v dist/IAMIKO-Desktop-Setup.exe

# Ver detalles de firma
signtool sign /tr http://timestamp.digicert.com /td sha256 /fd sha256 dist/IAMIKO-Desktop-Setup.exe
```

### Verificar en Windows Explorer

1. Click derecho en el .exe
2. Propiedades → Digital Signatures
3. Verificar que el certificado aparece correctamente

## Troubleshooting

### Error: "No signing certificate found"

- Verificar que el certificado está instalado en Windows Certificate Store
- Importar certificado: `certutil -importpfx certificate.pfx`

### Error: "Timestamp server not available"

- Usar timestamp server alternativo: `/tr http://timestamp.sectigo.com`
- O usar RFC 3161 timestamp

### Certificado expirado

- Renovar certificado con el CA
- Re-signar la aplicación

## Best Practices

1. **No commitear certificado**: Mantener `.pfx` en `.gitignore`
2. **Usar variables de entorno**: Nunca hardcodear passwords
3. **Timestamp siempre**: Incluir timestamp para validez post-expiración
4. **Backup certificado**: Guardar copia segura del certificado

## CI/CD Integration

Para GitHub Actions o Azure DevOps:

```yaml
- name: Import signing certificate
  run: |
    certutil -f -importpfx "${{ secrets.CERT_PFX_PATH }}"

- name: Build and sign
  run: |
    npm run make
```
