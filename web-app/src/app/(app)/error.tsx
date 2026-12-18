"use client";

import { ErrorScreen } from "@/components/layout/ErrorScreen";

/** Error de una pantalla de la app (Tarea 6.27), dentro de su marco: ocupa todo el ancho del área de contenido. */
export default function ErrorPage(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorScreen {...props} className="-mx-4 -mt-4 md:-mx-8 md:-mt-8" />;
}
