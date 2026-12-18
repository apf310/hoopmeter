"use client";

import { ErrorScreen } from "@/components/layout/ErrorScreen";

/** Error fuera del marco de la app (Tarea 8B.1): el portal de Minijuegos o el fallo de un layout. */
export default function RootErrorPage(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorScreen {...props} className="min-h-screen" />;
}
