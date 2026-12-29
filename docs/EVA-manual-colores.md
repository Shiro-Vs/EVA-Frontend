# EVA — Manual del sistema de color

Guía de referencia para aplicar los tokens de color de forma consistente en toda la app (pantallas, componentes `EVA*`, pestañas y estados de UI). Válido para `ThemeContext` en modo claro y oscuro.

> **v3 — Sistema multi-paleta (7 paletas en OKLCH, claro y oscuro).** Actualizado al código vigente en [`src/constants/Colors.ts`](../src/constants/Colors.ts). Todos los contrastes se verifican automáticamente con WCAG 2.x y APCA en [`src/constants/__tests__/colors.test.ts`](../src/constants/__tests__/colors.test.ts).

---

## 1. Arquitectura en 3 capas

El sistema de color separa **neutros**, **marca/secciones** y **semánticos** para que las 7 paletas compartan exactamente la misma interfaz (`ThemeColors`) y ninguna pantalla dependa de colores fijos:

1. **Neutros:** `background`, `card`, `elevated`, `border`, `borderStrong`, `text`, `textSecondary`, `muted`. El modo claro se deriva de la misma rampa de matiz que el modo oscuro con claridad invertida.
2. **Marca, FAB y secciones:** `primary` / `tint`, `primarySurface`, `onPrimary`, `onPrimaryTint`, `onPrimaryMuted`, `fab`, `onFab`, `accent`, `onAccent`, `accentStrong`, `chart` (4 categorías + neutro de «Otros») y `sections.{home,money,services,people,plan,more}` (`ink` + `tint`) con igual claridad y croma en OKLCH (solo cambia el matiz por sección).
3. **Semánticos y alertas:** `income` / `incomeStrong`, `expense` / `expenseStrong`, `warning` / `warningStrong`, superficies de acción (`dangerSurface`, `successSurface`, `warningSurface`, `onWarning`) y el mapa `alert.{success,error,warning,info}` (`bg`, `border`, `icon`).

**Regla general:** `income`/`expense`/`warning` base se usan en íconos, chips y rellenos pequeños (≥ 3:1). Las variantes `Strong` se usan cuando el color va en **texto o montos** (≥ 4.5:1): en modo claro son más oscuros que la base y en modo oscuro son más claros.

---

## 2. Paleta 1 · Pizarra (identidad por defecto)

Es la identidad principal de EVA (usada también en `EVA-Web`, el ícono del APK y la pantalla de carga): rampa de grises azulados con azul de marca y acento ámbar.

| Token | Rol | Claro (`slateLight`) | Oscuro (`slateDark`) |
|---|---|---|---|
| `text` | Texto principal | `#06141B` | `#E6E9E8` |
| `textSecondary` | Texto secundario | `#4A5C6A` | `#AEBBC6` |
| `muted` | Texto apagado / placeholders | `#5A6A7E` | `#9BA8AB` |
| `background` | Fondo base (nivel 0) | `#F7F9F9` | `#06141B` |
| `card` | Tarjetas, filas, tab bar (nivel 1) | `#ECEFEF` | `#11212D` |
| `elevated` | Modales, bottom sheets, menús (nivel 2) | `#FFFFFF` | `#253745` |
| `border` | Bordes decorativos y separadores | `#CCD0CF` | `#364958` |
| `borderStrong` | Bordes funcionales (inputs, foco) | `#6F8190` | `#6C8191` |
| `primary` / `tint` | Acento de marca (links, íconos, selección) | `#0369B2` | `#68BCFB` |
| `primarySurface` | Relleno de marca (botones, tarjetas) | `#1A6FB5` | `#14568C` |
| `onPrimary` | Texto/ícono sobre `primarySurface` | `#FFFFFF` | `#FFFFFF` |
| `onPrimaryTint` | Texto/ícono sobre `primary` | `#FFFFFF` | `#06121B` |
| `onPrimaryMuted` | Texto secundario sólido sobre `primarySurface` | `#EAF3FB` | `#DCEBF7` |
| `fab` / `onFab` | Botón flotante `+` y su ícono | `#0369B2` / `#FFFFFF` | `#68BCFB` / `#06121B` |
| `accent` / `accentStrong` | Acento cálido (relleno / texto) | `#E8A317` / `#A64A02` | `#FBBF24` / `#FBBF24` |
| `income` / `incomeStrong` | Ingresos (ícono / texto) | `#34963A` / `#047029` | `#5FCB6E` / `#7BD98A` |
| `expense` / `expenseStrong` | Gastos (ícono / texto) | `#CC1E32` / `#B91D2A` | `#FF7E87` / `#FF979D` |
| `warning` / `warningStrong` | Advertencias (ícono / texto) | `#BA7403` / `#A64A02` | `#FBBF24` / `#FBBF24` |
| `dangerSurface` | Botón destructivo | `#B91D2A` | `#C42D40` |
| `successSurface` | Superficie de confirmación | `#047029` | `#1F7A3A` |
| `warningSurface` / `onWarning` | Superficie de advertencia y texto encima | `#A64A02` / `#FFFFFF` | `#FBBF24` / `#06141B` |

### Colores por sección (`sections` en Pizarra)

Usados en la pestaña activa de `EVATabBar` y acentos suaves de encabezado (nunca en bloques gigantes):

| Sección | Claro (`ink` / `tint`) | Oscuro (`ink` / `tint`) |
|---|---|---|
| `home` (Inicio) | `#0465AF` / `#E1EEFA` | `#7EBDFD` / `#192F46` |
| `money` (Dinero) | `#02736E` / `#D9F3F0` | `#3ED0C8` / `#033633` |
| `services` (Servicios) | `#9B3B6E` / `#F8E6EF` | `#F197C2` / `#412331` |
| `people` (Personas / Préstamos) | `#6A4FA9` / `#ECE8F8` | `#BDA8FC` / `#302844` |
| `plan` (Plan) | `#716402` / `#F0EDD6` | `#C9B957` / `#342E0D` |
| `more` (Más) | `#576574` / `#E3E8EB` | `#A9B9CA` / `#2A2E33` |

---

## 3. Las 7 paletas disponibles (`Más → Apariencia`)

Todas las paletas se construyen ajustando claridad en **OKLCH** (conservando matiz y croma) y tienen pruebas automáticas de contraste para ambos modos:

| # | ID | Nombre | Descripción | Fondo (C / O) | `primary` (C / O) | `primarySurface` (C / O) | `fab` (C / O) | `accent` (C / O) |
|---|---|---|---|---|---|---|---|---|
| 1 | `slate` | **Pizarra** *(defecto)* | Grises azulados con azul de marca | `#F7F9F9` / `#06141B` | `#0369B2` / `#68BCFB` | `#1A6FB5` / `#14568C` | `#0369B2` / `#68BCFB` | `#E8A317` / `#FBBF24` |
| 2 | `violet` | **Violeta** | Violeta vivo con acento naranja | `#FAF8FD` / `#160D23` | `#8134C8` / `#CBA6FD` | `#8134C8` / `#8134C8` | `#F69D3E` / `#F69D3E` | `#F69D3E` / `#F69D3E` |
| 3 | `forest` | **Bosque** | Verde pino con acento mostaza | `#F6FAF7` / `#0B150F` | `#0E5E44` / `#7DCEAB` | `#0E5E44` / `#1B674C` | `#0E5E44` / `#7DCEAB` | `#DFB956` / `#DFB956` |
| 4 | `espresso` | **Espresso** | Café tostado con acento miel | `#FDF8F4` / `#18110B` | `#89461F` / `#ECAF80` | `#89461F` / `#89461F` | `#89461F` / `#ECAF80` | `#E8B45E` / `#E8B45E` |
| 5 | `amethyst` | **Amatista** | Índigo nocturno con acento rosa | `#F8F9FE` / `#101122` | `#4943B6` / `#ACAFFD` | `#4943B6` / `#4943B6` | `#4943B6` / `#ACAFFD` | `#EFA2CD` / `#EFA2CD` |
| 6 | `mauve` | **Malva** | Ciruela con acento melocotón | `#FCF8FA` / `#181015` | `#863B6D` / `#ECA9D2` | `#863B6D` / `#863B6D` | `#863B6D` / `#ECA9D2` | `#F5B896` / `#F5B896` |
| 7 | `glacier` | **Glaciar** | Agua glaciar con acento coral | `#F4FBFB` / `#071517` | `#0A6D79` / `#78D5E0` | `#0A6D79` / `#0A6D79` | `#0A6D79` / `#78D5E0` | `#FCACA8` / `#FCACA8` |

**Receta de las paletas 2 a 7:** neutros del mismo matiz que la marca, marca con croma suficiente para que los botones no parezcan deshabilitados, un acento de otro matiz y colores de sección derivados solo de la marca y del acento.

> **Sincronización con la web:** `EVA-Web/src/app/globals.css` usa **Paleta 1 · Pizarra** adaptada a sus propias superficies (en oscuro cambian la tarjeta y algunos textos). Si cambia la paleta por defecto aquí, actualizar también `globals.css`.

---

## 4. Escala de superficies y contraste sobre marca

### Tres niveles de superficie
En modo claro la jerarquía puede apoyarse en sombras sutiles; en modo oscuro las sombras son casi invisibles y la jerarquía se construye **subiendo la luminosidad**:

| Nivel | Token | Cuándo se usa |
|---|---|---|
| 0 | `background` | Fondo base de pantalla |
| 1 | `card` | Tarjetas de resumen, barra inferior, contenedores |
| 2 | `elevated` | Modales, bottom sheets, menús desplegables, brillo de skeletons |

### `primary` vs `primarySurface`
- **`primary`**: acento sobre fondo (`background`/`card`) — links, íconos activos, spinners. En oscuro es claro para contrastar contra el fondo.
- **`primarySurface`**: relleno sólido de botones o tarjetas destacadas con texto `onPrimary` encima. En oscuro es más profundo para sostener el texto blanco.
- **No uses blanco translúcido** (`text-white/70`, `rgba(255,255,255,0.6)`) sobre `primarySurface`: degrada el contraste por debajo de AA. Para jerarquía sobre superficie de marca, usa `onPrimaryMuted` y varía tamaño/peso tipográfico.

---

## 5. Alertas semánticas (`alert.*`)

Cada alerta semántica usa 4 piezas: fondo translúcido (`alert.<tipo>.bg`), borde (`alert.<tipo>.border`), ícono (`alert.<tipo>.icon`) y texto principal (`text`). Tipos disponibles en todas las paletas: `success`, `error`, `warning` e `info`.

---

## 6. Reglas de uso por componente

- **Datos financieros:** ingresos con `incomeStrong` (texto) / `income` (ícono); gastos con `expenseStrong` / `expense`. **Regla de daltonismo:** nunca distinguir un monto solo por color — acompañar siempre con signo (`+` / `-`) o ícono direccional.
- **Categorías y entidades externas:** las categorías del usuario tienen su propia paleta curada de **28 colores** (con tono apagado para subcategorías). Se guarda el color elegido, pero al mostrarlo se pasa `colors` a `resolveCategoryVisual` (o se usa `adaptColor`) para que cumpla 3:1 en cada tema; las tarjetas bancarias y marcas externas (bancos, servicios) pueden usar sus colores de marca oficiales.
- **Gráficos por categoría:** usa `colors.chart`, nunca los semánticos: un gasto no debe salir en el verde de ingresos.
- **Selección con relleno `primarySurface`:** texto e ícono con `onPrimary`, nunca con `primary`. Sobre relleno `primary` va `onPrimaryTint`.
- **Texto de ejemplo en campos:** `muted` sin transparencia.
- **Confirmaciones destructivas:** acción destructiva con `dangerSurface`; el botón seguro/cancelar («Mantener») lleva el énfasis visual.
- **Separadores y carga:** separadores siempre con `border`; skeletons con base `card` y shimmer `elevated`; spinners con `primary`.
- **Pantalla de carga:** `LoadingSplash` usa `background` y logo adaptado al tema (claro/oscuro).

---

## 7. Accesibilidad y prohibiciones

### Mínimos obligatorios (validados por Jest)
- Texto normal sobre `background`, `card` y `elevated`: contraste **≥ 4.5:1** (WCAG AA).
- Texto grande y elementos gráficos (íconos, `borderStrong` en inputs): **≥ 3:1**.
- `border` se distingue de `card` y `elevated` (**≥ 1.2:1**, decorativo).
- Verificación automática en [`src/constants/__tests__/colors.test.ts`](../src/constants/__tests__/colors.test.ts) para las 7 paletas × 2 modos (14 temas).

### Qué NO hacer
- No uses colores fijos (`#...`) para UI general ni clases de color de NativeWind (`bg-card`, `text-text-primary`): esas clases no reaccionan al cambio dinámico de paleta/tema. Usa siempre `useAppTheme()`. NativeWind se usa para layout, espaciado y tipografía (`flex-1`, `px-6`, `font-asap-bold`).
- No uses `income`/`expense`/`warning` como relleno sólido a pantalla completa.
- No uses `#000000` puro como fondo oscuro ni `#FFFFFF` puro como texto principal en modo oscuro (evita *halation* en pantallas OLED).
- No uses `muted` como único indicador de error o estado crítico.

---

## 8. Implementación

```tsx
const { colors } = useAppTheme();

<View style={{ backgroundColor: colors.card, borderColor: colors.border }}>
  <Text style={{ color: colors.text }}>Saldo</Text>
</View>
```

Archivos clave:
- [`src/constants/Colors.ts`](../src/constants/Colors.ts) — definición de las 7 paletas, `PALETTE_INFO` y tipos `PaletteId` / `ThemeColors`.
- [`src/context/ThemeContext.tsx`](../src/context/ThemeContext.tsx) — estado y persistencia de paleta + modo (sistema / claro / oscuro).
- [`src/hooks/useAppTheme.ts`](../src/hooks/useAppTheme.ts) — hook de consumo en pantallas y componentes.
- [`src/constants/__tests__/colors.test.ts`](../src/constants/__tests__/colors.test.ts) — pruebas automáticas de contraste WCAG y APCA.
