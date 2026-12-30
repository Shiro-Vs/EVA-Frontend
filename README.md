<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/LogoEVA_Foscuro.svg">
  <img src="assets/LogoEVA_Fclaro.svg" alt="EVA" width="150">
</picture>

# EVA

**Tus suscripciones compartidas y tus finanzas personales, en una sola app.**

[![CI](https://github.com/Shiro-Vs/EVA-Frontend/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Shiro-Vs/EVA-Frontend/actions/workflows/ci.yml)
![Expo](https://img.shields.io/badge/Expo-SDK%2054-000020?logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React%20Native-0.81-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Android](https://img.shields.io/badge/Android-APK-3DDC84?logo=android&logoColor=white)

[Sitio web](https://www.eva-app.lat) · [Empezar](#empezar) · [Publicar](#publicar) · [Manual de colores](docs/EVA-manual-colores.md)

</div>

<table>
  <tr>
    <th width="25%">Inicio</th>
    <th width="25%">Dinero</th>
    <th width="25%">Servicios</th>
    <th width="25%">Planificar</th>
  </tr>
  <tr>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/capturas/inicio-oscuro.webp"><img src="docs/capturas/inicio-claro.webp" alt="Inicio: saldo total, consejo del día y gasto del mes por categoría"></picture></td>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/capturas/dinero-oscuro.webp"><img src="docs/capturas/dinero-claro.webp" alt="Dinero: cuentas, tarjetas y movimientos"></picture></td>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/capturas/servicios-oscuro.webp"><img src="docs/capturas/servicios-claro.webp" alt="Servicios: suscripciones, plazas ocupadas y próximas renovaciones"></picture></td>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/capturas/plan-oscuro.webp"><img src="docs/capturas/plan-claro.webp" alt="Planificar: presupuestos con su avance"></picture></td>
  </tr>
</table>

<div align="center"><sub>Capturas con datos inventados. Cambian con el tema claro u oscuro de GitHub.</sub></div>

## Qué es

EVA es una app Android para llevar las cuentas de los servicios que compartes (Netflix, Spotify y similares) y tu dinero del día a día.

- **Te dice quién te debe**, cuánto y desde cuándo.
- **Reparte cada cuota** con prorrateo exacto cuando alguien entra o sale a mitad de ciclo.
- **Convierte un comprobante** de Yape o de tu banco en un movimiento listo para confirmar.

> **Regla de oro:** la app nunca calcula dinero. Solo muestra y envía; todas las cuentas las hace la API y la app les da formato (`S/ 20.00`).

## Lo que incluye

| | |
|---|---|
| **Servicios compartidos** | Plazas, cuotas por ciclo, cobros, cortesías, bajas, devoluciones y contacto directo por WhatsApp |
| **Dinero** | Cuentas y tarjetas personalizables, alertas de pago, préstamos personales y bancarios, y cuentas por cobrar |
| **Planificación** | Presupuestos, metas de ahorro y movimientos recurrentes |
| **Captura inteligente** | Foto, PDF o correo reenviado → propuesta que tú confirmas |
| **Categorías** | 28 colores, 64 íconos, orden manual y sugerencia por nombre, historial e IA (Gemini) |
| **Reportes y análisis** | Resumen diario, reporte mensual con gráfico, exportaciones, consejo del día y chat con IA |
| **A tu gusto** | 7 paletas en claro y oscuro, y módulos que puedes mostrar u ocultar |
| **Seguridad** | Bloqueo con PIN o huella, respaldos cifrados y modo consulta sin conexión |

## Cómo está armado

```mermaid
flowchart LR
  App["App (este repositorio)"] -->|HTTPS| API["API: Fastify"]
  App -->|inicio de sesión| Auth["Supabase Auth"]
  API --> DB[("PostgreSQL y archivos: Supabase")]
  API --> IA["Gemini"]
```

| Pieza | Tecnología |
|---|---|
| **App** | Expo SDK 54 · React Native 0.81 · expo-router · NativeWind |
| **API** | Fastify + PostgreSQL en Render · `https://api.eva-app.lat` |
| **Cuentas y datos** | Supabase: inicio de sesión (correo y Google), base y archivos |
| **Sitio web** | Next.js en Vercel · `https://www.eva-app.lat` |

## Empezar

Necesitas **Node 22** o superior.

```bash
npm install
cp .env.example .env     # y completa los valores de Supabase
npx expo start
```

| Comando | Qué hace |
|---|---|
| `npx expo start` | Servidor de desarrollo |
| `npx expo start --web` | La app en el navegador (sirve para revisar diseño) |
| `npm test` | Pruebas (Jest) |
| `npm run typecheck` | Comprueba los tipos |

**Para probar en el teléfono:** con Expo Go se ven pantallas y API. La hoja de cuentas de Google, las notificaciones, el PIN y la huella, y las actualizaciones por internet solo funcionan en el **APK**.

**Con la API en tu PC:** pon en `EXPO_PUBLIC_API_URL` la IP de tu computadora en la red WiFi (`http://192.168.1.X:3000/v1`). Desde el teléfono, `localhost` es el propio teléfono y la app saldrá «sin conexión».

### Variables de entorno

Todo lo que empieza con `EXPO_PUBLIC_` queda dentro de la app y cualquiera puede extraerlo. Por eso **aquí solo van valores públicos**; las claves de servicio y de IA viven únicamente en el servidor.

| Variable | Para qué |
|---|---|
| `EXPO_PUBLIC_API_URL` | Dirección de la API (`https://api.eva-app.lat/v1`) |
| `EXPO_PUBLIC_SUPABASE_URL` | Proyecto de Supabase (inicio de sesión) |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Clave «publishable» de Supabase (pública por diseño) |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | ID de cliente web de Google, para la hoja de cuentas del APK |

El APK y las actualizaciones toman estos valores de `eas.json`, no de tu `.env`.

## Publicar

| Quiero… | Hago… |
|---|---|
| Cambiar pantallas o lógica | `npm run publicar -- "qué cambió"` (canal `preview`) |
| Lo mismo en el canal de producción | `npm run publicar:produccion -- "qué cambió"` |
| Un APK instalable | `npx eas-cli build --platform android --profile preview` |
| Usar una librería nativa, cambiar permisos o subir de SDK | Subir `version` en `app.json` y compilar un APK nuevo |

Una actualización se descarga al abrir la app y se estrena al reiniciarla. Solo llega a quienes tienen la misma `version` de `app.json`. El comando se detiene si la dirección de la API es local, para no dejar a nadie sin conexión.

## Estructura

```
app/                 Rutas (expo-router): una carpeta o archivo por pantalla
src/
  api/               Cliente de la API, sesión, caché sin conexión, login
  components/        Componentes reutilizables (avisos, barras, hojas, formularios)
  constants/         Paletas, tipografía, categorías y entidades bancarias
  context/           Sesión, tema, módulos visibles y diálogos
  hooks/             Utilidades de pantallas
  logic/             Lógica de pantallas sin interfaz
  notifications/     Recordatorios locales y canal de Android
  screens/           Pantallas por módulo
  security/          Bloqueo con PIN y huella
  updates/           Aviso de «hay una versión nueva»
  utils/             Fechas, formato de dinero, íconos y textos
assets/              Ícono, pantalla de carga, logos y fuentes
docs/                Manual de colores y capturas
scripts/             Publicación y revisión de dependencias
```

## Diseño

- **Identidad:** Paleta 1 · Pizarra (azul de marca y acento ámbar) con tipografía Asap. Las otras seis son Violeta, Bosque, Espresso, Amatista, Malva y Glaciar.
- **Contraste comprobado:** las pruebas verifican cada paleta en claro y oscuro (WCAG y APCA).
- **Colores solo desde el tema:** se usan los de `useAppTheme()`; las reglas están en el [manual de colores](docs/EVA-manual-colores.md).
- **Movimiento discreto:** las animaciones son breves y las de barras y siluetas respetan «reducir movimiento».

## Calidad

En cada cambio, GitHub Actions comprueba tipos, dependencias, pruebas y compilación web. Los avisos conocidos de herramientas de Expo se documentan, con fecha de revisión, en [`.github/audit-exceptions.json`](.github/audit-exceptions.json).

La especificación del producto y la guía de operación viven junto a la API.

---

<div align="center">
<sub>Todos los derechos reservados © EVA. El código es visible, pero no se concede licencia de uso, copia ni distribución.</sub>
</div>
