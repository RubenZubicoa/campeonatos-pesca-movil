import AsyncStorage from '@react-native-async-storage/async-storage'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { AppState } from 'react-native'
import { actualizarManga, obtenerAcceso, tiemposDeParticipante } from './api'
import { posteriorA } from './fecha'
import type { Acceso, MangaAcceso } from './types'

const claveAcceso = 'thelake-id-acceso'
const claveManga = 'thelake-manga-activa'
const claveCerradas = 'thelake-mangas-cerradas'

type MangasCerradas = Record<string, string[]>

type ContextoSesion = {
  listo: boolean
  cargando: boolean
  error: string
  acceso: Acceso | null
  mangaActivaId: string | null
  mangasCerradas: string[]
  entrar: (id: string) => Promise<void>
  recargar: () => Promise<void>
  salir: () => Promise<void>
  iniciarManga: (mangaId: string) => Promise<void>
  reanudarManga: (mangaId: string) => Promise<void>
  salirDeManga: () => Promise<void>
  cerrarManga: () => Promise<void>
}

const Sesion = createContext<ContextoSesion | null>(null)

export function SesionProvider({ children }: { children: ReactNode }) {
  const [listo, setListo] = useState(false)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')
  const [acceso, setAcceso] = useState<Acceso | null>(null)
  const [mangaActivaId, setMangaActivaId] = useState<string | null>(null)
  const [mangasCerradas, setMangasCerradas] = useState<string[]>([])

  useEffect(() => {
    let activo = true
    AsyncStorage.multiGet([claveAcceso, claveManga])
      .then(async ([[, id], [, mangaId]]) => {
        if (!activo) return
        if (!id) {
          if (mangaId) setMangaActivaId(mangaId)
          return
        }
        const [datos, locales] = await Promise.all([obtenerAcceso(id), leerCerradas(id)])
        if (!activo) return
        const cerradas = await sincronizarCerradas(id, datos, locales)
        setAcceso(datos)
        setMangasCerradas(cerradas)
        setMangaActivaId(mangaId && !mangaBloqueada(datos, mangaId, cerradas) ? mangaId : null)
      })
      .catch((causa: unknown) => {
        if (activo) {
          setAcceso(null)
          setError(causa instanceof Error ? causa.message : 'No se ha podido recuperar la sesión.')
        }
      })
      .finally(() => {
        if (activo) setListo(true)
      })
    return () => {
      activo = false
    }
  }, [])

  const valor = useMemo<ContextoSesion>(
    () => ({
      listo,
      cargando,
      error,
      acceso,
      mangaActivaId,
      mangasCerradas,
      async entrar(id) {
        const limpio = id.trim().toUpperCase()
        if (!limpio) {
          const mensaje = 'Introduce el identificador que te ha dado la organización.'
          setError(mensaje)
          throw new Error(mensaje)
        }
        setCargando(true)
        setError('')
        try {
          const [datos, locales] = await Promise.all([obtenerAcceso(limpio), leerCerradas(limpio)])
          const cerradas = await sincronizarCerradas(limpio, datos, locales)
          await AsyncStorage.setItem(claveAcceso, limpio)
          setAcceso(datos)
          setMangasCerradas(cerradas)
          setMangaActivaId((actual) => (actual && mangaBloqueada(datos, actual, cerradas) ? null : actual))
        } catch (causa: unknown) {
          setAcceso(null)
          setError(causa instanceof Error ? causa.message : 'No se ha podido entrar con ese identificador.')
          throw causa
        } finally {
          setCargando(false)
        }
      },
      async recargar() {
        const id = acceso?.participante.id
        if (!id) return
        const datos = await obtenerAcceso(id)
        const cerradas = await sincronizarCerradas(id, datos, mangasCerradas)
        setAcceso(datos)
        setMangasCerradas(cerradas)
        setMangaActivaId((actual) => (actual && mangaBloqueada(datos, actual, cerradas) ? null : actual))
      },
      async salir() {
        await AsyncStorage.multiRemove([claveAcceso, claveManga])
        setAcceso(null)
        setMangaActivaId(null)
        setMangasCerradas([])
        setError('')
      },
      async iniciarManga(mangaId) {
        if (!acceso) throw new Error('No hay una sesión activa.')
        const manga = buscarManga(acceso, mangaId)
        if (mangaCerrada(manga, mangasCerradas)) {
          throw new Error('La organización ha cerrado esta manga.')
        }
        if (!manga.openAt) {
          const openAt = posteriorA(null)
          const guardada = await actualizarManga(acceso.campeonato.id, mangaId, {
            participanteId: acceso.participante.id,
            openAt,
          })
          marcarManga(
            setAcceso,
            mangaId,
            tiemposDeParticipante(guardada, acceso.participante.id, { openAt, closeAt: null }),
          )
        }
        await AsyncStorage.setItem(claveManga, mangaId)
        setMangaActivaId(mangaId)
      },
      async reanudarManga(mangaId) {
        if (!acceso) throw new Error('No hay una sesión activa.')
        const manga = buscarManga(acceso, mangaId)
        if (mangaCerrada(manga, mangasCerradas)) {
          throw new Error('La organización ha cerrado esta manga.')
        }
        if (!manga.openAt) {
          throw new Error('Esta manga todavía no se ha iniciado.')
        }
        await AsyncStorage.setItem(claveManga, mangaId)
        setMangaActivaId(mangaId)
      },
      async salirDeManga() {
        await AsyncStorage.removeItem(claveManga)
        setMangaActivaId(null)
      },
      async cerrarManga() {
        const participanteId = acceso?.participante.id
        if (!acceso || !mangaActivaId || !participanteId) return
        const manga = buscarManga(acceso, mangaActivaId)
        if (!manga.closeAt) {
          const closeAt = posteriorA(manga.openAt)
          const guardada = await actualizarManga(acceso.campeonato.id, mangaActivaId, {
            participanteId,
            closeAt,
          })
          marcarManga(setAcceso, mangaActivaId, tiemposDeParticipante(guardada, participanteId, { closeAt }))
        }
        const siguiente = [...new Set([...mangasCerradas, mangaActivaId])]
        await guardarCerradas(participanteId, siguiente)
        setMangasCerradas(siguiente)
        await AsyncStorage.removeItem(claveManga)
        setMangaActivaId(null)
      },
    }),
    [acceso, cargando, error, listo, mangaActivaId, mangasCerradas],
  )

  useEffect(() => {
    const id = acceso?.participante.id
    if (!id) return
    const participanteId: string = id
    let activo = true
    let enCurso = false

    async function actualizar() {
      if (enCurso) return
      enCurso = true
      try {
        const datos = await obtenerAcceso(participanteId)
        if (!activo) return
        const cerradas = await sincronizarCerradas(participanteId, datos, await leerCerradas(participanteId))
        if (!activo) return
        setAcceso(datos)
        setMangasCerradas(cerradas)
        setMangaActivaId((actual) => {
          if (!actual || !mangaBloqueada(datos, actual, cerradas)) return actual
          void AsyncStorage.removeItem(claveManga)
          return null
        })
      } catch {
        // Si el refresco falla, se mantiene la sesión que ya había.
      } finally {
        enCurso = false
      }
    }

    const alCambiar = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') void actualizar()
    })
    const temporizador = setInterval(() => {
      if (AppState.currentState === 'active') void actualizar()
    }, 5000)

    return () => {
      activo = false
      clearInterval(temporizador)
      alCambiar.remove()
    }
  }, [acceso?.participante.id])

  return <Sesion.Provider value={valor}>{children}</Sesion.Provider>
}

export function useSesion() {
  const contexto = useContext(Sesion)
  if (!contexto) throw new Error('useSesion tiene que usarse dentro de SesionProvider.')
  return contexto
}

function buscarManga(acceso: Acceso, mangaId: string) {
  const manga = acceso.mangas.find((item) => item.id === mangaId)
  if (!manga) throw new Error('No se ha encontrado la manga.')
  return manga
}

function mangaCerrada(manga: MangaAcceso, cerradas: string[]) {
  return Boolean(manga.closeAt) || cerradas.includes(manga.id)
}

function mangaBloqueada(acceso: Acceso, mangaId: string, cerradas: string[]) {
  const manga = acceso.mangas.find((item) => item.id === mangaId)
  return !manga || mangaCerrada(manga, cerradas)
}

async function sincronizarCerradas(participanteId: string, acceso: Acceso, actuales: string[]) {
  const delServidor = acceso.mangas.filter((manga) => manga.closeAt).map((manga) => manga.id)
  const iguales = delServidor.length === actuales.length && delServidor.every((id) => actuales.includes(id))
  if (!iguales) await guardarCerradas(participanteId, delServidor)
  return delServidor
}

function marcarManga(
  actualizar: (valor: Acceso | null | ((actual: Acceso | null) => Acceso | null)) => void,
  mangaId: string,
  cambios: Partial<Pick<MangaAcceso, 'openAt' | 'closeAt'>>,
) {
  actualizar((actual) => {
    if (!actual) return actual
    return {
      ...actual,
      mangas: actual.mangas.map((manga) => (manga.id === mangaId ? { ...manga, ...cambios } : manga)),
    }
  })
}

async function leerCerradas(participanteId: string) {
  const raw = await AsyncStorage.getItem(claveCerradas)
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as MangasCerradas
    return Array.isArray(parsed[participanteId]) ? parsed[participanteId] : []
  } catch {
    return []
  }
}

async function guardarCerradas(participanteId: string, ids: string[]) {
  const raw = await AsyncStorage.getItem(claveCerradas)
  let todas: MangasCerradas = {}
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as MangasCerradas
      if (parsed && typeof parsed === 'object') todas = parsed
    } catch {
      todas = {}
    }
  }
  todas[participanteId] = ids
  await AsyncStorage.setItem(claveCerradas, JSON.stringify(todas))
}
