import type { Category } from "../../api/types";
import { matchCategoriesLocal } from "../categoryMatch";

const TREE: Category[] = [
  {
    id: "cat-transporte",
    parentId: null,
    name: "Transporte",
    icon: null,
    color: null,
    status: "active",
    version: 1,
    children: [
      { id: "cat-pasaje", parentId: "cat-transporte", name: "Pasaje", icon: null, color: null, status: "active", version: 1 },
      { id: "cat-taxi", parentId: "cat-transporte", name: "Taxi", icon: null, color: null, status: "active", version: 1 },
    ],
  },
  {
    id: "cat-comida",
    parentId: null,
    name: "Comida",
    icon: null,
    color: null,
    status: "active",
    version: 1,
    children: [
      { id: "cat-almuerzo", parentId: "cat-comida", name: "Almuerzo", icon: null, color: null, status: "active", version: 1 },
    ],
  },
  {
    id: "cat-archived",
    parentId: null,
    name: "Juegos",
    icon: null,
    color: null,
    status: "archived",
    version: 1,
  },
];

describe("matchCategoriesLocal", () => {
  it("detecta y autoasigna 'pasaje casa' a la subcategoría Pasaje", () => {
    const res = matchCategoriesLocal("pasaje casa", TREE);
    expect(res.autoAssign?.categoryId).toBe("cat-pasaje");
    expect(res.autoAssign?.label).toBe("Transporte › Pasaje");
    expect(res.suggestions[0]?.categoryId).toBe("cat-pasaje");
  });

  it("ignora tildes y mayúsculas", () => {
    const res = matchCategoriesLocal("ALMUERZO menú", TREE);
    expect(res.autoAssign?.categoryId).toBe("cat-almuerzo");
  });

  it("no devuelve coincidencias ni autoasigna cuando no hay match", () => {
    const res = matchCategoriesLocal("regalo sorpresa", TREE);
    expect(res.suggestions).toEqual([]);
    expect(res.autoAssign).toBeNull();
  });

  it("ignora categorías archivadas", () => {
    const res = matchCategoriesLocal("juegos steam", TREE);
    expect(res.suggestions).toEqual([]);
    expect(res.autoAssign).toBeNull();
  });
});
