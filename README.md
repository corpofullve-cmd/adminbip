# License Management System

Sistema de gestión de licencias construido con Node.js, Express, EJS, Tailwind CSS y SQLite.

## Requisitos

- Node.js 20+
- npm 10+

## Instalación

1. Copia `.env.example` a `.env`
2. Ajusta `SESSION_SECRET` y `API_AUTH_TOKEN`
3. Instala dependencias:
   - `npm install`
4. Compila estilos:
   - `npm run build:css`
5. Inicia en desarrollo:
   - `npm run dev`

## Acceso inicial

- Email: `admin@example.com`
- Password: `admin123456`

## Funcionalidades incluidas

- Login privado en `/`
- Dashboard con métricas
- CRUD básico de clientes
- Gestión de planes
- Gestión de licencias con suspensión/activación
- Facturación simple
- Endpoint `POST /api/verify`
- Persistencia local con SQLite en `storage/lms.sqlite`

## Despliegue en Render

- El proyecto incluye `render.yaml`
- Usa un disco persistente montado en `/var/data`
- En Render, la variable `DB_PATH` debe apuntar a `/var/data/lms.sqlite`
- El health check configurado es `/health`
- El build command es `npm install && npm run build:css`
- El start command es `npm start`

### Pasos rápidos

1. Sube este repositorio a GitHub.
2. En Render, crea un nuevo servicio tipo `Blueprint` o `Web Service`.
3. Si usas Blueprint, Render leerá `render.yaml` automáticamente.
4. Verifica que existan estas variables:
   - `SESSION_SECRET`
   - `API_AUTH_TOKEN`
   - `DB_PATH=/var/data/lms.sqlite`
5. Despliega el servicio.

## Endpoint API

`POST /api/verify`

Headers:

- `Content-Type: application/json`
- `X-Auth-Token: <API_AUTH_TOKEN>`

Body:

```json
{
  "license_key": "LMS-XXXX-XXXX",
  "domain": "demo.example.com"
}
```

Respuesta exitosa:

```json
{
  "authorized": true,
  "status": "active",
  "message": "License valid",
  "expires_at": "2026-12-31T00:00:00.000Z",
  "domain": "demo.example.com"
}
```
