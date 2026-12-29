import type { Ionicons } from "@expo/vector-icons";
import type { Category, CategoryKind } from "../api/types";
import { adaptColor, muteColor, type Surfaces } from "../utils/color";

export type CategoryIconName = React.ComponentProps<typeof Ionicons>["name"];

/** Paleta amplia de 28 colores curados (buena lectura en tema claro y oscuro). */
export const CATEGORY_COLORS: readonly string[] = [
  "#1D4ED8", // Azul rey
  "#2563EB", // Azul
  "#0284C7", // Azul cielo
  "#0EA5E9", // Celeste
  "#06B6D4", // Cian
  "#0D9488", // Verde azulado
  "#14B8A6", // Turquesa
  "#10B981", // Esmeralda
  "#16A34A", // Verde
  "#22C55E", // Verde claro
  "#65A30D", // Lima
  "#84CC16", // Lima brillante
  "#CA8A04", // Mostaza
  "#EAB308", // Amarillo
  "#F59E0B", // Ámbar
  "#F97316", // Naranja
  "#EA580C", // Naranja intenso
  "#EF4444", // Rojo
  "#DC2626", // Carmesí
  "#E11D48", // Frambuesa
  "#EC4899", // Rosa
  "#F43F5E", // Coral
  "#D946EF", // Fucsia
  "#A855F7", // Morado
  "#8B5CF6", // Violeta
  "#6366F1", // Índigo
  "#92400E", // Café
  "#475569", // Pizarra
];

/** 64 íconos curados para categorías y subcategorías. */
export const CATEGORY_ICONS: ReadonlyArray<{ name: CategoryIconName; label: string }> = [
  // Comida y bebida
  { name: "restaurant-outline", label: "Comida" },
  { name: "cafe-outline", label: "Café" },
  { name: "fast-food-outline", label: "Comida rápida" },
  { name: "pizza-outline", label: "Pizza" },
  { name: "beer-outline", label: "Bebidas" },
  { name: "wine-outline", label: "Vino" },
  { name: "ice-cream-outline", label: "Postres" },
  { name: "nutrition-outline", label: "Mercado" },

  // Compras y estilo
  { name: "cart-outline", label: "Supermercado" },
  { name: "bag-handle-outline", label: "Compras" },
  { name: "basket-outline", label: "Canasta" },
  { name: "storefront-outline", label: "Tienda" },
  { name: "shirt-outline", label: "Ropa" },
  { name: "glasses-outline", label: "Accesorios" },
  { name: "watch-outline", label: "Relojes" },
  { name: "diamond-outline", label: "Lujos" },

  // Transporte y viajes
  { name: "bus-outline", label: "Pasaje" },
  { name: "car-outline", label: "Auto" },
  { name: "car-sport-outline", label: "Taxi" },
  { name: "bicycle-outline", label: "Bicicleta" },
  { name: "subway-outline", label: "Tren" },
  { name: "airplane-outline", label: "Viajes" },
  { name: "boat-outline", label: "Barco" },
  { name: "map-outline", label: "Rutas" },

  // Hogar y servicios
  { name: "home-outline", label: "Hogar" },
  { name: "bed-outline", label: "Alquiler" },
  { name: "bulb-outline", label: "Luz" },
  { name: "water-outline", label: "Agua" },
  { name: "flame-outline", label: "Gas" },
  { name: "flash-outline", label: "Servicios" },
  { name: "wifi-outline", label: "Internet" },
  { name: "construct-outline", label: "Reparaciones" },

  // Salud y cuidado personal
  { name: "medkit-outline", label: "Salud" },
  { name: "bandage-outline", label: "Farmacia" },
  { name: "heart-outline", label: "Bienestar" },
  { name: "fitness-outline", label: "Gimnasio" },
  { name: "barbell-outline", label: "Entrenamiento" },
  { name: "cut-outline", label: "Peluquería" },
  { name: "sparkles-outline", label: "Cuidado" },
  { name: "body-outline", label: "Personal" },

  // Trabajo, ingresos y finanzas
  { name: "briefcase-outline", label: "Sueldo" },
  { name: "laptop-outline", label: "Freelance" },
  { name: "cash-outline", label: "Ingresos" },
  { name: "wallet-outline", label: "Billetera" },
  { name: "card-outline", label: "Tarjeta" },
  { name: "trending-up-outline", label: "Inversión" },
  { name: "stats-chart-outline", label: "Negocio" },
  { name: "receipt-outline", label: "Impuestos" },

  // Ocio y tecnología
  { name: "game-controller-outline", label: "Juegos" },
  { name: "film-outline", label: "Cine" },
  { name: "musical-notes-outline", label: "Música" },
  { name: "headset-outline", label: "Audio" },
  { name: "tv-outline", label: "Streaming" },
  { name: "camera-outline", label: "Foto" },
  { name: "phone-portrait-outline", label: "Celular" },
  { name: "ticket-outline", label: "Eventos" },

  // Educación, familia y otros
  { name: "school-outline", label: "Educación" },
  { name: "book-outline", label: "Libros" },
  { name: "people-outline", label: "Familia" },
  { name: "paw-outline", label: "Mascotas" },
  { name: "leaf-outline", label: "Plantas" },
  { name: "gift-outline", label: "Regalos" },
  { name: "star-outline", label: "Favorito" },
  { name: "pricetag-outline", label: "Otros" },
];

export const CATEGORY_KIND_OPTIONS: ReadonlyArray<{ id: CategoryKind; label: string }> = [
  { id: "both", label: "Ambos" },
  { id: "expense", label: "Gasto" },
  { id: "income", label: "Ingreso" },
];

export function categoryKindLabel(kind?: CategoryKind | null): string | null {
  if (kind === "expense") return "Gasto";
  if (kind === "income") return "Ingreso";
  return null;
}

/**
 * Mezcla un color hex con blanco para obtener un tono más suave/claro.
 * Se usa para que las subcategorías hereden el color de su categoría padre en un tono más ligero.
 */
export function softenCategoryColor(hex: string, amount = 0.36): string {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const mix = (c: number) => Math.min(255, Math.round(c + (255 - c) * amount));
  const toHex = (n: number) => n.toString(16).padStart(2, "0");
  return `#${toHex(mix(r))}${toHex(mix(g))}${toHex(mix(b))}`;
}

/** Resuelve ícono y color efectivos de una categoría o subcategoría. Con `surfaces` (los `colors` del tema) el color se ajusta para verse (>=3:1). */
export function resolveCategoryVisual(
  cat: Pick<Category, "icon" | "color" | "parentId">,
  parent?: Pick<Category, "icon" | "color"> | null,
  fallbackColor = "#2563EB",
  surfaces?: Surfaces,
): { icon: CategoryIconName; color: string } {
  const isChild = !!cat.parentId;
  const inherited = parent?.color || fallbackColor;
  const baseColor = isChild
    ? (cat.color || (surfaces ? muteColor(inherited, surfaces) : softenCategoryColor(inherited)))
    : (cat.color || fallbackColor);
  const icon = (cat.icon || (isChild ? parent?.icon : null) || (isChild ? "pricetag-outline" : "folder-outline")) as CategoryIconName;
  return { icon, color: surfaces ? adaptColor(baseColor, surfaces) : baseColor };
}
