import type { Ionicons } from "@expo/vector-icons";
import type { Category, CategoryKind } from "../api/types";

export type CategoryIconName = React.ComponentProps<typeof Ionicons>["name"];

/** Paleta de colores curada para categorías principales (buena lectura en tema claro y oscuro). */
export const CATEGORY_COLORS: readonly string[] = [
  "#2563EB", // Azul
  "#0EA5E9", // Celeste
  "#14B8A6", // Turquesa
  "#16A34A", // Verde
  "#65A30D", // Lima
  "#EAB308", // Amarillo
  "#F97316", // Naranja
  "#EF4444", // Rojo
  "#EC4899", // Rosa
  "#A855F7", // Morado
  "#6366F1", // Índigo
  "#8B5CF6", // Violeta
  "#78716C", // Piedra
  "#475569", // Pizarra
];

/** Íconos curados para categorías y subcategorías. */
export const CATEGORY_ICONS: ReadonlyArray<{ name: CategoryIconName; label: string }> = [
  { name: "restaurant-outline", label: "Comida" },
  { name: "cafe-outline", label: "Café" },
  { name: "fast-food-outline", label: "Snacks" },
  { name: "cart-outline", label: "Compras" },
  { name: "bag-handle-outline", label: "Tienda" },
  { name: "bus-outline", label: "Transporte" },
  { name: "car-outline", label: "Auto" },
  { name: "bicycle-outline", label: "Bici" },
  { name: "medkit-outline", label: "Salud" },
  { name: "fitness-outline", label: "Deporte" },
  { name: "home-outline", label: "Hogar" },
  { name: "flash-outline", label: "Servicios" },
  { name: "wifi-outline", label: "Internet" },
  { name: "phone-portrait-outline", label: "Tecnología" },
  { name: "laptop-outline", label: "Trabajo" },
  { name: "briefcase-outline", label: "Sueldo" },
  { name: "cash-outline", label: "Ingresos" },
  { name: "trending-up-outline", label: "Inversión" },
  { name: "game-controller-outline", label: "Ocio" },
  { name: "film-outline", label: "Cine" },
  { name: "musical-notes-outline", label: "Música" },
  { name: "airplane-outline", label: "Viajes" },
  { name: "school-outline", label: "Educación" },
  { name: "book-outline", label: "Libros" },
  { name: "shirt-outline", label: "Ropa" },
  { name: "paw-outline", label: "Mascotas" },
  { name: "gift-outline", label: "Regalos" },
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

/** Resuelve ícono y color efectivos de una categoría o subcategoría. */
export function resolveCategoryVisual(
  cat: Pick<Category, "icon" | "color" | "parentId">,
  parent?: Pick<Category, "icon" | "color"> | null,
  fallbackColor = "#2563EB",
): { icon: CategoryIconName; color: string } {
  const isChild = !!cat.parentId;
  const baseColor = isChild
    ? (cat.color || (parent?.color ? softenCategoryColor(parent.color) : softenCategoryColor(fallbackColor)))
    : (cat.color || fallbackColor);
  const icon = (cat.icon || (isChild ? parent?.icon : null) || (isChild ? "pricetag-outline" : "folder-outline")) as CategoryIconName;
  return { icon, color: baseColor };
}
