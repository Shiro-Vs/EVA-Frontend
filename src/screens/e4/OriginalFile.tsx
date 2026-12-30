import React, { useState } from "react";
import { Image, useWindowDimensions } from "react-native";
import { api } from "../../api/client";
import type { CaptureDoc } from "../../api/types";
import BottomSheet from "../../components/common/BottomSheet";
import { Button, Notice } from "../../components/v1/ui";
import { useSubmit } from "../../hooks/useAsync";
import { bytesToBase64, saveAndShare } from "../../utils/files";

const EXT: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "text/plain": "txt" };

/** Nombre seguro para guardar en el teléfono: sin rutas ni signos raros y siempre con extensión. */
export function originalName(d: Pick<CaptureDoc, "filename" | "mime">): string {
  const clean = (d.filename ?? "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim();
  if (/\.[a-z0-9]{2,5}$/i.test(clean)) return clean;
  const ext = EXT[d.mime];
  return `${clean || "comprobante"}${ext ? `.${ext}` : ""}`;
}

/** Ver el archivo que se subió: la foto se abre dentro de EVA; un PDF se entrega al visor del teléfono. */
export function OriginalFile({ doc }: { doc: Pick<CaptureDoc, "id" | "filename" | "mime"> }) {
  const { height } = useWindowDimensions();
  const isImage = doc.mime.startsWith("image/");
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [uri, setUri] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [unreadable, setUnreadable] = useState(false);
  const share = (b: Uint8Array) => saveAndShare(b, originalName(doc), doc.mime);

  const view = useSubmit(async () => {
    const b = bytes ?? (await api.documentFile(doc.id)).bytes;
    setBytes(b);
    if (!isImage) return share(b);
    setUri((u) => u ?? `data:${doc.mime};base64,${bytesToBase64(b)}`);
    setOpen(true);
  });
  const save = useSubmit(async () => { if (bytes) await share(bytes); });

  return (
    <>
      <Button title={isImage ? "Ver la foto original" : "Abrir el archivo original"} icon={isImage ? "image-outline" : "document-outline"} variant="secondary" busy={view.busy} onPress={() => void view.submit()} />
      {view.error && <Notice tone="err">{view.error}</Notice>}
      <BottomSheet visible={open} onClose={() => setOpen(false)} title="Original" maxHeight={0.92}>
        {unreadable || !uri
          ? <Notice tone="warn">Este teléfono no puede mostrar este tipo de imagen. Guárdala o compártela para abrirla en otra app.</Notice>
          : <Image source={{ uri }} accessibilityLabel="Foto original del comprobante" resizeMode="contain" onError={() => setUnreadable(true)} style={{ width: "100%", height: Math.round(height * 0.66) }} />}
        <Button title="Guardar o compartir" icon="share-outline" variant="secondary" busy={save.busy} onPress={() => void save.submit()} />
        {save.error && <Notice tone="err">{save.error}</Notice>}
      </BottomSheet>
    </>
  );
}
