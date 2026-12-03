import React, { useMemo, useState } from "react";
import { ScrollView, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { api } from "../../api/client";
import type { Category, CategoryKind, OperationItem } from "../../api/types";
import { AccountPicker, CategoryPicker, Choice, FlowResult, MoneyField, PreviewFooter, usePreviewFlow } from "../../components/v1/forms";
import { Button, Card, Chip, Empty, ErrorBox, Field, Heading, Loading, MenuRow, Money, Notice, RowLink, Screen, SwitchRow, Txt } from "../../components/v1/ui";
import BottomSheet from "../../components/common/BottomSheet";
import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  CATEGORY_KIND_OPTIONS,
  categoryKindLabel,
  resolveCategoryVisual,
  softenCategoryColor,
} from "../../constants/categories";
import { useDialog } from "../../context/DialogContext";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAsync, useSubmit } from "../../hooks/useAsync";
import { useFocusReload } from "../../hooks/useFocusReload";
import { useHorizontalSwipe } from "../../hooks/useHorizontalSwipe";
import { humanDate } from "../../utils/dates";
import { clearDismissedUncategorized, dismissUncategorized, getDismissedUncategorized, undismissUncategorized } from "../../utils/dismissedUncategorized";
import { formatSoles, normalizeMoneyInput } from "../../utils/money";

interface CatFormState {
  mode: "create" | "edit";
  id?: string;
  version?: number;
  parentId: string | null;
  name: string;
  icon: string | null;
  color: string | null;
  kind: CategoryKind;
}

/** Categorías (dos niveles): ícono, color con herencia suave en subcategorías, tipo, orden personalizado y colapsado. */
export function CategoriesScreen() {
  const { colors } = useAppTheme();
  const dialog = useDialog();
  const cats = useAsync(() => api.categories(), []);
  const prefs = useAsync(() => api.preferences().catch(() => null), []);
  useFocusReload(() => { void cats.reload(); void prefs.reload(); });

  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<"active" | "archived">("active");
  const [autoSaving, setAutoSaving] = useState(false);
  const [autoLocal, setAutoLocal] = useState<boolean | null>(null);
  const [form, setForm] = useState<CatFormState | null>(null);
  const [menu, setMenu] = useState<{ cat: Category; parent?: Category } | null>(null);
  const [busy, setBusy] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [reordering, setReordering] = useState(false);
  const [draftRoots, setDraftRoots] = useState<Category[] | null>(null);
  const [dirtyGroups, setDirtyGroups] = useState<Set<string>>(new Set());

  const autoCategorize = autoLocal ?? prefs.data?.categorization?.autoCategorize ?? false;

  const swipe = useHorizontalSwipe({
    onSwipeLeft: () => { if (!reordering && tab === "active") setTab("archived"); },
    onSwipeRight: () => { if (!reordering && tab === "archived") setTab("active"); },
  });

  const toggleAutoCategorize = async (next: boolean) => {
    if (autoSaving) return;
    setAutoLocal(next);
    setAutoSaving(true);
    try {
      await api.savePreferences({ categorization: { autoCategorize: next } });
      await prefs.reload();
    } catch (e) {
      setAutoLocal(!next);
      await dialog.fail(e, "No se pudo guardar el ajuste");
    } finally {
      setAutoSaving(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try { await Promise.all([cats.reload(), prefs.reload()]); } finally { setRefreshing(false); }
  };

  const allRoots = cats.data ?? [];
  const activeRoots = useMemo(
    () =>
      allRoots
        .filter((c) => c.status === "active")
        .map((c) => ({ ...c, children: (c.children ?? []).filter((k) => k.status === "active") })),
    [allRoots],
  );
  const archivedItems = useMemo(() => {
    const out: Array<{ cat: Category; parent?: Category }> = [];
    for (const r of allRoots) {
      if (r.status === "archived") {
        out.push({ cat: r });
        for (const k of r.children ?? []) out.push({ cat: k, parent: r });
      } else {
        for (const k of r.children ?? []) {
          if (k.status === "archived") out.push({ cat: k, parent: r });
        }
      }
    }
    return out;
  }, [allRoots]);

  const displayedActive = reordering && draftRoots ? draftRoots : activeRoots;

  const startReorder = () => {
    setDraftRoots(activeRoots.map((r) => ({ ...r, children: [...(r.children ?? [])] })));
    setDirtyGroups(new Set());
    setReordering(true);
  };

  const finishReorder = async () => {
    if (!draftRoots || dirtyGroups.size === 0) {
      setReordering(false);
      setDraftRoots(null);
      return;
    }
    setBusy(true);
    try {
      if (dirtyGroups.has("__root__")) {
        await api.reorderCategories(draftRoots.map((r) => r.id));
      }
      for (const r of draftRoots) {
        if (dirtyGroups.has(r.id) && (r.children ?? []).length > 0) {
          await api.reorderCategories((r.children ?? []).map((k) => k.id));
        }
      }
      await cats.reload();
      setReordering(false);
      setDraftRoots(null);
      setDirtyGroups(new Set());
    } catch (e) {
      await dialog.fail(e, "No se pudo guardar el orden");
    } finally {
      setBusy(false);
    }
  };

  const moveRoot = (idx: number, dir: -1 | 1) => {
    setDraftRoots((prev) => {
      if (!prev) return prev;
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item!);
      return next;
    });
    setDirtyGroups((prev) => new Set(prev).add("__root__"));
  };

  const moveChild = (rootId: string, idx: number, dir: -1 | 1) => {
    setDraftRoots((prev) => {
      if (!prev) return prev;
      return prev.map((r) => {
        if (r.id !== rootId) return r;
        const kids = [...(r.children ?? [])];
        const target = idx + dir;
        if (target < 0 || target >= kids.length) return r;
        const [item] = kids.splice(idx, 1);
        kids.splice(target, 0, item!);
        return { ...r, children: kids };
      });
    });
    setDirtyGroups((prev) => new Set(prev).add(rootId));
  };

  const openCreate = (parentId: string | null = null) => {
    const parent = parentId ? activeRoots.find((r) => r.id === parentId) : null;
    setForm({
      mode: "create",
      parentId,
      name: "",
      icon: parentId ? (parent?.icon ?? "pricetag-outline") : "pricetag-outline",
      color: parentId ? null : CATEGORY_COLORS[0]!,
      kind: parent?.kind ?? "both",
    });
  };

  const openEdit = (cat: Category) => {
    setForm({
      mode: "edit",
      id: cat.id,
      version: cat.version,
      parentId: cat.parentId,
      name: cat.name,
      icon: cat.icon ?? (cat.parentId ? "pricetag-outline" : "folder-outline"),
      color: cat.parentId ? null : (cat.color ?? CATEGORY_COLORS[0]!),
      kind: cat.kind ?? "both",
    });
  };

  const saveForm = async () => {
    if (!form || !form.name.trim()) return;
    setBusy(true);
    try {
      if (form.mode === "create") {
        await api.createCategory({
          name: form.name.trim(),
          parentId: form.parentId,
          icon: form.icon,
          color: form.parentId ? null : form.color,
          kind: form.kind,
        });
      } else if (form.id && form.version !== undefined) {
        await api.patchCategory(
          form.id,
          {
            name: form.name.trim(),
            icon: form.icon,
            color: form.parentId ? null : form.color,
            kind: form.kind,
          },
          form.version,
        );
      }
      setForm(null);
      await cats.reload();
    } catch (e) {
      await dialog.fail(e, form.mode === "create" ? "No se pudo crear" : "No se pudo guardar");
    } finally {
      setBusy(false);
    }
  };

  const archive = async (c: Category) => {
    setMenu(null);
    const kids = (c.children ?? []).filter((k) => k.status === "active").length;
    const ok = await dialog.confirm({
      title: `¿Archivar «${c.name}»?`,
      message: `Dejará de aparecer al registrar movimientos${kids ? `, junto con sus ${kids} subcategorías` : ""}. Tu historial no cambia.`,
      confirmLabel: "Archivar",
    });
    if (!ok) return;
    try { await api.archiveCategory(c.id); await cats.reload(); }
    catch (e) { await dialog.fail(e, "No se pudo archivar"); }
  };

  const restore = async (c: Category) => {
    setMenu(null);
    try { await api.restoreCategory(c.id); await cats.reload(); }
    catch (e) { await dialog.fail(e, "No se pudo restaurar"); }
  };

  const remove = async (c: Category) => {
    setMenu(null);
    const ok = await dialog.confirm({
      title: `¿Eliminar «${c.name}»?`,
      message: "Se borra de forma permanente. Solo es posible si no tiene subcategorías ni uso en movimientos o presupuestos.",
      confirmLabel: "Eliminar",
      danger: true,
    });
    if (!ok) return;
    try { await api.deleteCategory(c.id); await cats.reload(); }
    catch (e) { await dialog.fail(e, "No se pudo eliminar"); }
  };

  const canReorder = tab === "active" && (activeRoots.length > 1 || activeRoots.some((r) => (r.children ?? []).length > 1));
  const formParent = form?.parentId ? activeRoots.find((r) => r.id === form.parentId) ?? allRoots.find((r) => r.id === form.parentId) : null;
  const formPreviewColor = form?.parentId
    ? softenCategoryColor(formParent?.color ?? colors.primary)
    : (form?.color ?? colors.primary);

  return (
    <Screen
      title="Categorías"
      refreshing={refreshing}
      onRefresh={onRefresh}
      panHandlers={swipe}
      right={
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {canReorder && (
            <TouchableOpacity
              onPress={reordering ? finishReorder : startReorder}
              disabled={busy}
              activeOpacity={0.75}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 999,
                backgroundColor: reordering ? colors.primary : colors.card,
                borderWidth: 1,
                borderColor: reordering ? colors.primary : colors.border,
              }}
            >
              <Ionicons
                name={reordering ? "checkmark" : "swap-vertical-outline"}
                size={15}
                color={reordering ? colors.onPrimary : colors.text}
              />
              <Text style={{ color: reordering ? colors.onPrimary : colors.text, fontSize: 12.5, fontFamily: "AsapSemiBold" }}>
                {reordering ? "Listo" : "Ordenar"}
              </Text>
            </TouchableOpacity>
          )}
          {!reordering && (
            <TouchableOpacity
              onPress={() => openCreate(null)}
              activeOpacity={0.75}
              accessibilityLabel="Nueva categoría"
              style={{
                width: 34,
                height: 34,
                borderRadius: 17,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.primary,
              }}
            >
              <Ionicons name="add" size={20} color={colors.onPrimary} />
            </TouchableOpacity>
          )}
        </View>
      }
    >
      {/* Sub-pestañas Activas | Archivadas */}
      <View style={{ flexDirection: "row", backgroundColor: colors.card, borderRadius: 14, padding: 4, gap: 4 }}>
        {([
          { id: "active", label: `Activas (${activeRoots.length})` },
          { id: "archived", label: `Archivadas (${archivedItems.length})` },
        ] as const).map((t) => {
          const on = tab === t.id;
          return (
            <TouchableOpacity
              key={t.id}
              disabled={reordering}
              onPress={() => setTab(t.id)}
              activeOpacity={0.8}
              style={{
                flex: 1,
                paddingVertical: 8,
                borderRadius: 10,
                alignItems: "center",
                backgroundColor: on ? colors.primarySurface : "transparent",
                opacity: reordering && !on ? 0.45 : 1,
              }}
            >
              <Text style={{ color: on ? colors.primary : colors.textSecondary, fontSize: 13.5, fontFamily: on ? "AsapBold" : "AsapMedium" }}>
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {tab === "active" && !reordering && (
        <View style={{ paddingHorizontal: 4, gap: 2 }}>
          <SwitchRow
            label="Categorización automática"
            value={autoCategorize}
            onValueChange={toggleAutoCategorize}
          />
          <Txt size={12} muted style={{ marginTop: -4 }}>
            Sugiere categoría al escribir la descripción de un movimiento.
          </Txt>
        </View>
      )}

      {reordering && (
        <Notice tone="info">
          Usa las flechas para ordenar tus categorías. Al terminar, toca «Listo».
        </Notice>
      )}

      {cats.loading && !cats.data ? (
        <Loading />
      ) : cats.error ? (
        <ErrorBox message={cats.error} onRetry={cats.reload} />
      ) : tab === "active" ? (
        displayedActive.length === 0 ? (
          <Empty
            icon="pricetags-outline"
            title="Sin categorías"
            text="Crea tus categorías con ícono y color para organizar tus movimientos."
            action={<Button title="Nueva categoría" icon="add" onPress={() => openCreate(null)} />}
          />
        ) : (
          <View>
            {displayedActive.map((c, idx) => {
              const kids = c.children ?? [];
              const isCollapsed = !!collapsed[c.id];
              const vis = resolveCategoryVisual(c, null, colors.primary);
              const kindTag = categoryKindLabel(c.kind);
              const branchColor = softenCategoryColor(vis.color, 0.55);

              return (
                <View key={c.id} style={{ borderTopWidth: idx === 0 ? 0 : 1, borderTopColor: colors.border, paddingVertical: 10 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <TouchableOpacity
                      activeOpacity={kids.length > 0 ? 0.7 : 1}
                      onPress={() => {
                        if (kids.length > 0) setCollapsed((p) => ({ ...p, [c.id]: !p[c.id] }));
                      }}
                      style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10 }}
                    >
                      <Ionicons name={vis.icon} size={22} color={vis.color} />
                      <View style={{ flex: 1, gap: 1 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                          <Text numberOfLines={1} style={{ color: colors.text, fontSize: 15.5, fontFamily: "AsapBold", flexShrink: 1 }}>
                            {c.name}
                          </Text>
                          {kindTag && (
                            <Text style={{ color: c.kind === "income" ? colors.incomeStrong : colors.textSecondary, fontSize: 11, fontFamily: "AsapSemiBold" }}>
                              · {kindTag}
                            </Text>
                          )}
                        </View>
                        {kids.length > 0 && (
                          <Text style={{ color: colors.textSecondary, fontSize: 12, fontFamily: "Asap" }}>
                            {kids.length} {kids.length === 1 ? "subcategoría" : "subcategorías"}
                          </Text>
                        )}
                      </View>
                      {kids.length > 0 && (
                        <Ionicons
                          name={isCollapsed ? "chevron-forward" : "chevron-down"}
                          size={16}
                          color={colors.muted}
                        />
                      )}
                    </TouchableOpacity>

                    {reordering ? (
                      <View style={{ flexDirection: "row", gap: 4 }}>
                        <TouchableOpacity
                          disabled={idx === 0}
                          onPress={() => moveRoot(idx, -1)}
                          style={{ width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: colors.card, opacity: idx === 0 ? 0.3 : 1 }}
                        >
                          <Ionicons name="arrow-up" size={16} color={colors.text} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          disabled={idx === displayedActive.length - 1}
                          onPress={() => moveRoot(idx, 1)}
                          style={{ width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: colors.card, opacity: idx === displayedActive.length - 1 ? 0.3 : 1 }}
                        >
                          <Ionicons name="arrow-down" size={16} color={colors.text} />
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <TouchableOpacity
                        onPress={() => setMenu({ cat: c })}
                        accessibilityRole="button"
                        accessibilityLabel={`Acciones de ${c.name}`}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" }}
                      >
                        <Ionicons name="ellipsis-horizontal" size={18} color={colors.textSecondary} />
                      </TouchableOpacity>
                    )}
                  </View>

                  {!isCollapsed && kids.length > 0 && (
                    <View style={{ marginTop: 6 }}>
                      {kids.map((k, ki) => {
                        const last = ki === kids.length - 1;
                        const kVis = resolveCategoryVisual(k, c, colors.primary);
                        return (
                          <View key={k.id} style={{ flexDirection: "row", alignItems: "center", minHeight: 40 }}>
                            <View style={{ width: 28, alignSelf: "stretch" }}>
                              <View style={{ position: "absolute", left: 10, top: 0, bottom: last ? "50%" : 0, width: 2, backgroundColor: branchColor, borderRadius: 1 }} />
                              <View style={{ position: "absolute", left: 10, top: "50%", width: 12, height: 2, marginTop: -1, backgroundColor: branchColor, borderRadius: 1 }} />
                            </View>
                            <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 6 }}>
                              <Ionicons name={kVis.icon} size={18} color={kVis.color} />
                              <Text numberOfLines={1} style={{ flex: 1, color: colors.text, fontSize: 14.5, fontFamily: "AsapMedium" }}>
                                {k.name}
                              </Text>
                              {reordering ? (
                                <View style={{ flexDirection: "row", gap: 4 }}>
                                  <TouchableOpacity
                                    disabled={ki === 0}
                                    onPress={() => moveChild(c.id, ki, -1)}
                                    style={{ width: 28, height: 28, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: colors.card, opacity: ki === 0 ? 0.3 : 1 }}
                                  >
                                    <Ionicons name="arrow-up" size={14} color={colors.text} />
                                  </TouchableOpacity>
                                  <TouchableOpacity
                                    disabled={ki === kids.length - 1}
                                    onPress={() => moveChild(c.id, ki, 1)}
                                    style={{ width: 28, height: 28, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: colors.card, opacity: ki === kids.length - 1 ? 0.3 : 1 }}
                                  >
                                    <Ionicons name="arrow-down" size={14} color={colors.text} />
                                  </TouchableOpacity>
                                </View>
                              ) : (
                                <TouchableOpacity
                                  onPress={() => setMenu({ cat: k, parent: c })}
                                  accessibilityRole="button"
                                  accessibilityLabel={`Acciones de ${k.name}`}
                                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                  style={{ width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" }}
                                >
                                  <Ionicons name="ellipsis-horizontal" size={16} color={colors.muted} />
                                </TouchableOpacity>
                              )}
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )
      ) : archivedItems.length === 0 ? (
        <Empty
          icon="archive-outline"
          title="Sin archivadas"
          text="Las categorías que archives aparecerán aquí por si quieres restaurarlas."
        />
      ) : (
        <View>
          {archivedItems.map(({ cat: c, parent }, i) => {
            const vis = resolveCategoryVisual(c, parent, colors.primary);
            return (
              <View
                key={c.id}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  paddingVertical: 11,
                  borderTopWidth: i === 0 ? 0 : 1,
                  borderTopColor: colors.border,
                  opacity: 0.72,
                }}
              >
                <Ionicons name={vis.icon} size={20} color={vis.color} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ color: colors.text, fontSize: 15, fontFamily: "AsapSemiBold" }}>
                    {parent ? `${parent.name} › ${c.name}` : c.name}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setMenu({ cat: c, parent })}
                  style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" }}
                >
                  <Ionicons name="ellipsis-horizontal" size={18} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      )}

      {/* Menú de acciones */}
      <BottomSheet visible={!!menu} onClose={() => setMenu(null)} title={menu?.cat.name ?? ""} maxHeight={0.55}>
        {menu && (
          <View style={{ paddingHorizontal: 4, paddingBottom: 4 }}>
            <MenuRow
              icon="create-outline"
              title="Editar"
              text="Nombre, ícono, color y tipo"
              onPress={() => {
                const target = menu.cat;
                setMenu(null);
                openEdit(target);
              }}
            />
            {!menu.cat.parentId && menu.cat.status === "active" && (
              <>
                <View style={{ height: 6 }} />
                <MenuRow
                  icon="add-circle-outline"
                  title="Nueva subcategoría"
                  text={`Dentro de ${menu.cat.name}`}
                  onPress={() => {
                    const pid = menu.cat.id;
                    setMenu(null);
                    openCreate(pid);
                  }}
                />
              </>
            )}
            <View style={{ height: 6 }} />
            {menu.cat.status === "active"
              ? <MenuRow icon="archive-outline" title="Archivar" text="Se oculta pero conserva el historial" onPress={() => archive(menu.cat)} />
              : <MenuRow icon="arrow-undo-outline" title="Restaurar" onPress={() => restore(menu.cat)} />}
            <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 12, marginHorizontal: 8 }} />
            <MenuRow danger icon="trash-outline" title="Eliminar" text="Solo si no tiene uso ni subcategorías" onPress={() => remove(menu.cat)} />
          </View>
        )}
      </BottomSheet>

      {/* BottomSheet de crear / editar categoría */}
      <BottomSheet
        visible={!!form}
        onClose={() => { if (!busy) setForm(null); }}
        title={form?.mode === "edit" ? "Editar categoría" : form?.parentId ? "Nueva subcategoría" : "Nueva categoría"}
        maxHeight={0.85}
      >
        {form && (
          <View style={{ gap: 14, paddingBottom: 12 }}>
            <Field
              label="Nombre"
              value={form.name}
              onChangeText={(v) => setForm({ ...form, name: v })}
              placeholder={form.parentId ? "Ej. Almuerzo, Delivery" : "Ej. Comida, Sueldo"}
              autoCapitalize="words"
              maxLength={60}
            />

            {form.mode === "create" && activeRoots.length > 0 && (
              <Choice
                inline
                label="Dentro de"
                value={form.parentId ?? "__root__"}
                onChange={(v) => {
                  const pid = v === "__root__" ? null : v;
                  const p = pid ? activeRoots.find((r) => r.id === pid) : null;
                  setForm({
                    ...form,
                    parentId: pid,
                    color: pid ? null : (form.color ?? CATEGORY_COLORS[0]!),
                    kind: p ? (p.kind ?? "both") : form.kind,
                  });
                }}
                options={[
                  { id: "__root__", label: "Categoría principal" },
                  ...activeRoots.map((c) => ({ id: c.id, label: c.name })),
                ]}
              />
            )}

            {!form.parentId && (
              <View style={{ gap: 6 }}>
                <Text style={{ color: colors.textSecondary, fontSize: 11, fontFamily: "AsapSemiBold", textTransform: "uppercase", letterSpacing: 1.2, marginLeft: 4 }}>
                  Tipo
                </Text>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {CATEGORY_KIND_OPTIONS.map((opt) => {
                    const active = form.kind === opt.id;
                    return (
                      <TouchableOpacity
                        key={opt.id}
                        onPress={() => setForm({ ...form, kind: opt.id })}
                        activeOpacity={0.75}
                        style={{
                          flex: 1,
                          paddingVertical: 9,
                          borderRadius: 12,
                          alignItems: "center",
                          borderWidth: 1,
                          borderColor: active ? colors.primary : colors.border,
                          backgroundColor: active ? colors.primarySurface : colors.card,
                        }}
                      >
                        <Text style={{ color: active ? colors.primary : colors.textSecondary, fontSize: 13.5, fontFamily: active ? "AsapBold" : "AsapMedium" }}>
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Color (o herencia suave en subcategoría) */}
            <View style={{ gap: 8 }}>
              <Text style={{ color: colors.textSecondary, fontSize: 11, fontFamily: "AsapSemiBold", textTransform: "uppercase", letterSpacing: 1.2, marginLeft: 4 }}>
                Color
              </Text>
              {form.parentId ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 4 }}>
                  <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: formPreviewColor, borderWidth: 1, borderColor: colors.border }} />
                  <Txt size={13} muted>
                    Hereda un tono más suave de {formParent?.name ?? "la categoría padre"}.
                  </Txt>
                </View>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 10, paddingHorizontal: 2, paddingVertical: 2 }}>
                  {CATEGORY_COLORS.map((hex) => {
                    const selected = (form.color ?? CATEGORY_COLORS[0]) === hex;
                    return (
                      <TouchableOpacity
                        key={hex}
                        onPress={() => setForm({ ...form, color: hex })}
                        activeOpacity={0.8}
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 17,
                          backgroundColor: hex,
                          alignItems: "center",
                          justifyContent: "center",
                          borderWidth: selected ? 2.5 : 0,
                          borderColor: colors.text,
                        }}
                      >
                        {selected && <Ionicons name="checkmark" size={16} color="#FFFFFF" />}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}
            </View>

            {/* Selector de ícono */}
            <View style={{ gap: 8 }}>
              <Text style={{ color: colors.textSecondary, fontSize: 11, fontFamily: "AsapSemiBold", textTransform: "uppercase", letterSpacing: 1.2, marginLeft: 4 }}>
                Ícono
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {CATEGORY_ICONS.map((ic) => {
                  const selected = form.icon === ic.name;
                  return (
                    <TouchableOpacity
                      key={ic.name}
                      onPress={() => setForm({ ...form, icon: ic.name })}
                      activeOpacity={0.75}
                      accessibilityLabel={ic.label}
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: 12,
                        alignItems: "center",
                        justifyContent: "center",
                        borderWidth: 1,
                        borderColor: selected ? formPreviewColor : colors.border,
                        backgroundColor: selected ? `${formPreviewColor}20` : colors.card,
                      }}
                    >
                      <Ionicons name={ic.name} size={20} color={selected ? formPreviewColor : colors.textSecondary} />
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <Button
              title={form.mode === "create" ? "Crear" : "Guardar"}
              disabled={!form.name.trim()}
              busy={busy}
              onPress={saveForm}
            />
          </View>
        )}
      </BottomSheet>
    </Screen>
  );
}

/** Reglas de clasificación: lista y alta con las condiciones que acepta el backend. */
export function RulesScreen() {
  const router = useRouter();
  const rules = useAsync(() => api.rules(), []);
  useFocusReload(rules.reload);
  const act = useSubmit(async (_k: string, id: string, a: "archive" | "restore") => (a === "archive" ? api.archiveRule(id) : api.restoreRule(id)));
  return (
    <Screen title="Reglas" subtitle="Tus reglas mandan; gana la de menor prioridad" footer={<Button title="Nueva regla" icon="add" onPress={() => router.push("/rules/new" as never)} />}>
      {rules.loading && !rules.data ? <Loading /> : rules.error ? <ErrorBox message={rules.error} onRetry={rules.reload} /> : (rules.data ?? []).length === 0 ? (
        <Empty icon="funnel-outline" title="Sin reglas" text="Una regla asigna o sugiere una categoría según cuenta, dirección, importe o texto." />
      ) : (rules.data ?? []).map((r) => (
        <Card key={r.id} outlined style={{ opacity: r.status === "archived" ? 0.6 : 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Txt bold>{r.name}</Txt>
              <Txt size={12} muted>Prioridad {r.priority} · {r.action === "assign" ? "asigna" : "sugiere"} «{r.category.name}»</Txt>
              <Txt size={12} muted>{[r.direction === "income" ? "ingreso" : r.direction === "expense" ? "gasto" : null, r.textContains ? `contiene «${r.textContains}»` : null, r.amountMin ? `desde S/ ${r.amountMin}` : null, r.amountMax ? `hasta S/ ${r.amountMax}` : null].filter(Boolean).join(" · ")}</Txt>
            </View>
            <Button title={r.status === "active" ? "Archivar" : "Restaurar"} variant="secondary" size="small" onPress={async () => { if (await act.submit(r.id, r.status === "active" ? "archive" : "restore")) void rules.reload(); }} />
          </View>
        </Card>
      ))}
      {act.error && <Notice tone="err">{act.error}</Notice>}
    </Screen>
  );
}

export function RuleNewScreen() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [priority, setPriority] = useState("100");
  const [direction, setDirection] = useState<"any" | "income" | "expense">("any");
  const [account, setAccount] = useState<string | null>(null);
  const [useAccount, setUseAccount] = useState(false);
  const [text, setText] = useState("");
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");
  const [action, setAction] = useState<"assign" | "suggest">("assign");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const save = useSubmit(async () => api.createRule({
    name: name.trim(), priority: Number.parseInt(priority, 10) || 0, action, categoryId: categoryId!,
    ...(direction !== "any" ? { direction } : {}), ...(useAccount && account ? { accountId: account } : {}), ...(text.trim() ? { textContains: text.trim() } : {}),
    ...(normalizeMoneyInput(min) ? { amountMin: normalizeMoneyInput(min)! } : {}), ...(normalizeMoneyInput(max) ? { amountMax: normalizeMoneyInput(max)! } : {}),
  }));
  const hasCondition = direction !== "any" || (useAccount && !!account) || !!text.trim() || !!normalizeMoneyInput(min) || !!normalizeMoneyInput(max);
  return (
    <Screen title="Nueva regla" footer={<Button title="Crear regla" busy={save.busy} disabled={!name.trim() || !categoryId || !hasCondition} onPress={async () => { if (await save.submit()) router.back(); }} />}>
      <Card>
        <Field label="Nombre" value={name} onChangeText={(v) => { setName(v); save.resetKey(); }} placeholder="Netflix" autoCapitalize="sentences" />
        <Field label="Prioridad (menor número gana)" value={priority} onChangeText={setPriority} keyboardType="number-pad" />
        <Txt size={12} muted style={{ marginBottom: 8 }}>CONDICIONES (al menos una)</Txt>
        <Choice label="Dirección" value={direction} onChange={setDirection} options={[{ id: "any", label: "Cualquiera" }, { id: "expense", label: "Gasto" }, { id: "income", label: "Ingreso" }]} />
        <Field label="El texto contiene" value={text} onChangeText={setText} placeholder="netflix" />
        <MoneyField label="Importe mínimo" value={min} optional onChange={setMin} />
        <MoneyField label="Importe máximo" value={max} optional onChange={setMax} />
        <Choice label="Cuenta" value={useAccount ? "one" : "any"} onChange={(v) => setUseAccount(v === "one")} options={[{ id: "any", label: "Cualquiera" }, { id: "one", label: "Una en particular" }]} />
        {useAccount && <AccountPicker label="Cuenta" value={account} onChange={setAccount} />}
      </Card>
      <Card>
        <Choice label="Acción" value={action} onChange={setAction} options={[{ id: "assign", label: "Asignar la categoría" }, { id: "suggest", label: "Solo sugerirla" }]} />
        <CategoryPicker label="Categoría" value={categoryId} onChange={setCategoryId} allowNone={false} />
      </Card>
      {!hasCondition && <Notice tone="warn">Agrega al menos una condición.</Notice>}
      {save.error && <Notice tone="err">{save.error}</Notice>}
    </Screen>
  );
}

/** Movimientos sin categoría: elegir una a mano, omitir los que no quieras categorizar o clasificarlos con tus reglas. */
export function ClassifyScreen() {
  const list = useAsync(() => api.operations({ uncategorized: "true", limit: 100 }), []);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [showDismissed, setShowDismissed] = useState(false);
  const reloadAll = () => {
    void list.reload();
    getDismissedUncategorized().then(setDismissed).catch(() => {});
  };
  useFocusReload(reloadAll);
  React.useEffect(() => {
    getDismissedUncategorized().then(setDismissed).catch(() => {});
  }, []);
  const [picked, setPicked] = useState<Record<string, string | null>>({});
  const flow = usePreviewFlow({ preview: () => api.previewClassify({}), apply: (token, key) => api.applyClassify({ previewToken: token }, key) });
  const set = useSubmit(async (_k: string, o: OperationItem) => {
    const d = await api.operation(o.id);
    return api.patchOperation(o.id, { categoryId: picked[o.id] ?? null }, d.version);
  });

  const allItems = list.data?.items ?? [];
  const pendingItems = allItems.filter((o) => !dismissed.has(o.id));
  const omittedItems = allItems.filter((o) => dismissed.has(o.id));
  const shown = showDismissed ? allItems : pendingItems;
  const previewItems = ((flow.data?.items as Array<{ operationId: string; description: string; occurredOn: string; amount: string; ruleName: string; categoryName: string }> | undefined) ?? []);
  const previewCount = Number(flow.data?.count ?? previewItems.length);

  return (
    <Screen title="Sin categoría" subtitle="Clasifica a mano, omite o usa tus reglas"
      footer={
        pendingItems.length > 0 ? (
          flow.data && previewCount === 0 ? (
            <Button title="Entendido" variant="secondary" onPress={flow.invalidate} />
          ) : (
            <PreviewFooter
              flow={flow}
              previewLabel="Clasificar con mis reglas"
              confirmLabel={`Aplicar a ${previewCount} ${previewCount === 1 ? "movimiento" : "movimientos"}`}
              confirmDisabled={previewCount === 0}
              onConfirm={async () => { if (await flow.confirm()) { flow.invalidate(); void list.reload(); } }}
            />
          )
        ) : undefined
      }>
      {flow.error && <Notice tone="err">{flow.error}</Notice>}
      {flow.applyError && <Notice tone="err">{flow.applyError}</Notice>}
      {flow.data && (
        previewCount === 0 ? (
          <Notice tone="info">Ninguno de tus movimientos sin categoría coincide con tus reglas activas.</Notice>
        ) : (
          <Card outlined>
            <Txt bold size={14}>
              Se {previewCount === 1 ? "clasificará 1 movimiento" : `clasificarán ${previewCount} movimientos`}
            </Txt>
            <Txt size={12} muted style={{ marginBottom: 4 }}>
              Solo se aplicará a movimientos sin categoría. Lo que ya clasificaste a mano no se toca.
            </Txt>
            {previewItems.map((it) => (
              <View key={it.operationId} style={{ paddingTop: 8, marginTop: 4, borderTopWidth: 1, borderTopColor: "rgba(128,128,128,0.18)", gap: 2 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <Txt bold size={13} numberOfLines={1} style={{ flex: 1 }}>{it.description || "Movimiento"}</Txt>
                  <Txt bold size={13}>{formatSoles(it.amount)}</Txt>
                </View>
                <Txt size={12} muted>
                  {humanDate(it.occurredOn)} · Categoría: {it.categoryName} (regla «{it.ruleName}»)
                </Txt>
              </View>
            ))}
          </Card>
        )
      )}
      {pendingItems.length > 1 && !showDismissed && (
        <Button
          title={`No categorizar ninguno (${pendingItems.length})`}
          variant="secondary"
          size="compact"
          icon="eye-off-outline"
          onPress={async () => { setDismissed(await dismissUncategorized(pendingItems.map((x) => x.id))); }}
        />
      )}
      {list.loading && !list.data ? <Loading /> : list.error ? <ErrorBox message={list.error} onRetry={list.reload} /> : shown.length === 0 ? (
        <Empty icon="checkmark-done-outline" title="Todo al día" text={omittedItems.length > 0 ? `Omitiste ${omittedItems.length} ${omittedItems.length === 1 ? "movimiento" : "movimientos"} sin categoría.` : "No hay movimientos sin categoría."} />
      ) : shown.map((o) => {
        const isOmitted = dismissed.has(o.id);
        return (
          <Card key={o.id} outlined style={{ opacity: isOmitted ? 0.72 : 1 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Txt bold size={14}>{o.description || (o.kind === "income" ? "Ingreso" : "Gasto")}</Txt>
                <Txt size={12} muted>{humanDate(o.occurredOn)}{isOmitted ? " · Omitido" : ""}</Txt>
              </View>
              <Money value={o.amount} size={15} tone={o.amount.startsWith("-") ? "expense" : "income"} />
            </View>
            <CategoryPicker label="Categoría" value={picked[o.id] ?? null} onChange={(v) => setPicked((p) => ({ ...p, [o.id]: v }))} allowNone={false} />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button title="Guardar" variant="secondary" busy={set.busy} disabled={!picked[o.id]} onPress={async () => { if (await set.submit(o)) void list.reload(); }} />
              </View>
              <View style={{ flex: 1 }}>
                {isOmitted ? (
                  <Button title="Volver a mostrar" variant="secondary" onPress={async () => { setDismissed(await undismissUncategorized(o.id)); }} />
                ) : (
                  <Button title="No categorizar" variant="secondary" onPress={async () => { setDismissed(await dismissUncategorized([o.id])); }} />
                )}
              </View>
            </View>
          </Card>
        );
      })}
      {omittedItems.length > 0 && (
        <View style={{ gap: 8 }}>
          <Button
            title={showDismissed ? "Ocultar omitidos" : `Ver ${omittedItems.length} omitido${omittedItems.length === 1 ? "" : "s"}`}
            variant="secondary"
            size="compact"
            onPress={() => setShowDismissed((v) => !v)}
          />
          {showDismissed && (
            <Button
              title="Restaurar todos los omitidos"
              variant="secondary"
              size="compact"
              onPress={async () => { await clearDismissedUncategorized(); setDismissed(new Set()); setShowDismissed(false); }}
            />
          )}
        </View>
      )}
      {set.error && <Notice tone="err">{set.error}</Notice>}
    </Screen>
  );
}

export function FinanceMenuScreen() {
  const router = useRouter();
  const items: Array<[string, string, string]> = [
    ["Categorías", "Categorías y subcategorías", "/categories"], ["Reglas de clasificación", "Asignan o sugieren categorías", "/rules"], ["Movimientos sin categoría", "Clasifica lo pendiente", "/classify"],
    ["Presupuestos", "Límites por categoría o generales", "/budgets"], ["Metas de ahorro", "Reserva dinero para un objetivo", "/goals"], ["Recurrentes", "Sueldo, alquiler y otros", "/recurring"],
    ["Resumen mensual", "Flujo, resultado, versiones y PDF", "/reports"], ["Panel", "Tus tarjetas elegidas", "/panel"], ["Bandeja de captura", "Comprobantes por revisar", "/capture"], ["Análisis con IA", "Preguntas y chat sobre tus datos", "/analysis"], ["Préstamos bancarios", "Con cronograma y documentos", "/bank-loans"],
    ["Préstamos", "Recibidos y otorgados", "/loans"], ["Nuevo préstamo", "Con interés, cuotas o sin fecha", "/loans/new"], ["Devoluciones", "Dinero por devolver", "/refunds"],
  ];
  return (
    <Screen title="Finanzas" back={false}>
      {items.map(([t, s, to]) => (
        <RowLink key={to} onPress={() => router.push(to as never)}><View style={{ flex: 1 }}><Txt bold>{t}</Txt><Txt size={12} muted>{s}</Txt></View></RowLink>
      ))}
      <Heading>Tarjetas y cuentas</Heading>
      <Txt size={12} muted>La configuración de una tarjeta y la conciliación están dentro de cada cuenta.</Txt>
    </Screen>
  );
}
