import Constants from 'expo-constants'
import { Platform } from 'react-native'
import type { Acceso, Captura, CapturaPequena, Clasificacion, Control, Escenario, MangaResumen } from './types'

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function urlBase() {
  const entorno = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '')
  if (entorno) return entorno

  const host = Constants.expoConfig?.hostUri?.split(':')[0]
  if (host && host !== 'localhost' && host !== '127.0.0.1') {
    return `http://${host}:4000`
  }
  if (Platform.OS === 'android') return 'http://10.0.2.2:4000'
  return 'http://localhost:4000'
}

export function obtenerAcceso(idAcceso: string) {
  return pedir<Acceso>(`/api/acceso/${encodeURIComponent(idAcceso)}`)
}

export function obtenerEscenario(campeonatoId: string) {
  return pedir<Escenario>(`/api/campeonatos/${campeonatoId}/escenario`)
}

export function obtenerClasificacion(campeonatoId: string) {
  return pedir<Clasificacion>(`/api/campeonatos/${campeonatoId}/clasificacion`)
}

export function listarControles(campeonatoId: string, mangaId?: string) {
  const params = new URLSearchParams()
  if (mangaId) params.set('mangaId', mangaId)
  const consulta = params.toString()
  return pedir<Control[]>(`/api/campeonatos/${campeonatoId}/controls${consulta ? `?${consulta}` : ''}`)
}

export function listarMangas(campeonatoId: string) {
  return pedir<MangaResumen[]>(`/api/campeonatos/${campeonatoId}/mangas`)
}

export function actualizarManga(
  campeonatoId: string,
  mangaId: string,
  cambios: { participanteId: string; openAt?: string | null; closeAt?: string | null },
) {
  return pedir<{
    asignaciones?: { participanteId: string; openAt?: string | null; closeAt?: string | null }[]
  }>(`/api/campeonatos/${campeonatoId}/mangas/${mangaId}`, {
    method: 'PATCH',
    body: JSON.stringify(cambios),
  })
}

export function tiemposDeParticipante(
  manga: { asignaciones?: { participanteId: string; openAt?: string | null; closeAt?: string | null }[] },
  participanteId: string,
  enviado: { openAt?: string | null; closeAt?: string | null },
) {
  const asignacion = manga.asignaciones?.find((item) => item.participanteId === participanteId)
  return {
    openAt: asignacion && asignacion.openAt !== undefined ? asignacion.openAt : (enviado.openAt ?? null),
    closeAt: asignacion && asignacion.closeAt !== undefined ? asignacion.closeAt : (enviado.closeAt ?? null),
  }
}

export function listarCapturas(campeonatoId: string, filtro: { participanteId: string; mangaId: string }) {
  const params = new URLSearchParams(filtro)
  return pedir<Captura[]>(`/api/campeonatos/${campeonatoId}/capturas?${params}`)
}

export function crearCaptura(
  campeonatoId: string,
  datos: { participanteId: string; mangaId: string; longitud: number; fechaHora: string },
) {
  return pedir<Captura>(`/api/campeonatos/${campeonatoId}/capturas`, {
    method: 'POST',
    body: JSON.stringify(datos),
  })
}

export function listarCapturasPequenas(campeonatoId: string, filtro: { participanteId: string; mangaId: string }) {
  const params = new URLSearchParams(filtro)
  return pedir<CapturaPequena[]>(`/api/campeonatos/${campeonatoId}/capturas-pequenas?${params}`)
}

export function crearCapturaPequena(
  campeonatoId: string,
  datos: { participanteId: string; mangaId: string; fechaHora: string },
) {
  return pedir<CapturaPequena>(`/api/campeonatos/${campeonatoId}/capturas-pequenas`, {
    method: 'POST',
    body: JSON.stringify(datos),
  })
}

async function pedir<T>(ruta: string, init?: RequestInit): Promise<T> {
  let respuesta: Response
  try {
    respuesta = await fetch(`${urlBase()}${ruta}`, {
      ...init,
      headers: {
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...init?.headers,
      },
    })
  } catch {
    throw new ApiError(0, 'No se ha podido conectar con la API.')
  }

  if (respuesta.status === 204) return undefined as T
  const datos = (await respuesta.json().catch(() => ({}))) as { error?: string }
  if (!respuesta.ok) {
    throw new ApiError(respuesta.status, datos.error ?? 'No se ha podido completar la operación.')
  }
  return datos as T
}
