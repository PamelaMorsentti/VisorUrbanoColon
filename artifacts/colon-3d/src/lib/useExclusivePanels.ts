import { useEffect, useRef } from "react";

export interface ExclusivePanel {
  /** Identificador único del panel dentro del grupo. */
  key: string;
  /** Si el panel está abierto ahora. */
  open: boolean;
  /** Cierra el panel. */
  close: () => void;
}

/**
 * Mantiene abierto un solo panel por grupo: cuando se abre uno nuevo, se
 * cierran los demás del mismo grupo ("el último gana"). Así los paneles que
 * quedan sin uso no tapan al que se está consultando.
 */
export function useExclusivePanels(panels: ExclusivePanel[]): void {
  const previous = useRef<Record<string, boolean>>({});

  useEffect(() => {
    const justOpened = panels.filter((p) => p.open && !previous.current[p.key]);
    if (justOpened.length > 0) {
      const keep = new Set(justOpened.map((p) => p.key));
      for (const p of panels) {
        if (p.open && !keep.has(p.key)) p.close();
      }
    }
    previous.current = Object.fromEntries(panels.map((p) => [p.key, p.open]));
  });
}
