import { format } from "date-fns"
import { ArbolEstado, ArbolFuenteDato } from "@workspace/api-client-react"

export function formatEstado(estado: string | null | undefined): string {
  if (!estado) return "Sin dato"
  switch (estado) {
    case ArbolEstado.bueno: return "Bueno"
    case ArbolEstado.regular: return "Regular"
    case ArbolEstado.malo: return "Malo"
    default: return "Sin dato"
  }
}

export function getEstadoColor(estado: string | null | undefined): "success" | "warning" | "error" | "neutral" {
  if (!estado) return "neutral"
  switch (estado) {
    case ArbolEstado.bueno: return "success"
    case ArbolEstado.regular: return "warning"
    case ArbolEstado.malo: return "error"
    default: return "neutral"
  }
}

export function formatFuente(fuente: string | null | undefined): string {
  if (!fuente) return "Desconocida"
  switch (fuente) {
    case ArbolFuenteDato.ia: return "IA"
    case ArbolFuenteDato.manual: return "Manual"
    case ArbolFuenteDato.drone: return "Drone"
    default: return "Desconocida"
  }
}

export function formatDate(dateStr: string): string {
  if (!dateStr) return "-"
  try {
    return format(new Date(dateStr), "dd/MM/yyyy")
  } catch (e) {
    return dateStr
  }
}
