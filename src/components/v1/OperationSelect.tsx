import React from "react";
import type { OperationItem } from "../../api/types";
import type { OperationPages } from "../../hooks/useOperationPages";
import { humanDate } from "../../utils/dates";
import { formatSoles } from "../../utils/money";
import { SelectField } from "./Select";
import { Notice } from "./ui";

/** Elegir un movimiento ya registrado. La lista trae los más recientes y, al final, un botón para seguir hacia atrás. */
export function OperationSelect({ label, value, onChange, pages, filter, hint, emptyText }: {
  label: string; value: string | null; onChange: (id: string) => void; pages: OperationPages;
  filter?: (o: OperationItem) => boolean; hint?: (o: OperationItem) => string | undefined;
  /** Se muestra debajo cuando de verdad no hay ninguno (no solo en lo ya cargado). */
  emptyText?: string;
}) {
  const items = filter ? pages.items.filter(filter) : pages.items;
  if (pages.error && !pages.ready) return <Notice tone="err">{pages.error}</Notice>;
  return (
    <>
      <SelectField
        label={label}
        value={value}
        onChange={onChange}
        options={items.map((o) => ({ id: o.id, label: `${humanDate(o.occurredOn)} · ${formatSoles(o.amount.replace("-", ""))}`, hint: hint?.(o) }))}
        more={pages.hasMore ? { label: "Ver más antiguos", busy: pages.loadingMore, error: pages.moreError, onPress: pages.loadMore } : undefined}
      />
      {emptyText && pages.ready && !pages.hasMore && items.length === 0 && <Notice tone="info">{emptyText}</Notice>}
    </>
  );
}
