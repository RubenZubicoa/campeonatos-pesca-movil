export type Participante = {
  id: string
  nombre: string
  fechaNacimiento: string
  dni: string
}

export type Campeonato = {
  id: string
  nombre: string
  fecha: string
  lugar: string
  medidaMinima: number
}

export type RangoHorario = {
  inicio: string
  fin: string
}

export type AsignacionAcceso = {
  turno: 1 | 2
  sectorId: string
  tramoId: string
  sector: string | null
  tramo: string | null
}

export type MangaAcceso = {
  id: string
  nombre: string
  rangos: [RangoHorario, RangoHorario]
  openAt: string | null
  closeAt: string | null
  asignacion: AsignacionAcceso
}

export type Acceso = {
  participante: Participante
  campeonato: Campeonato
  mangas: MangaAcceso[]
}

export type Sector = {
  id: string
  nombre: string
}

export type Tramo = {
  id: string
  nombre: string
  sectorId: string | null
  latitud: number
  longitud: number
}

export type Escenario = {
  sectores: Sector[]
  tramos: Tramo[]
}

export type Captura = {
  id: string
  participanteId: string
  mangaId: string
  longitud: number
  fechaHora: string
}

export type CapturaPequena = {
  id: string
  participanteId: string
  mangaId: string
  fechaHora: string
}

export type Control = {
  id: string
  mangaId: string
  participanteId: string
  control: string
  tramo: string
}

export type AsignacionManga = {
  participanteId: string
  tramoId: string
  sectorId: string
  turno: 1 | 2
}

export type MangaResumen = {
  id: string
  asignaciones: AsignacionManga[]
}

export type Clasificacion = {
  mangas: {
    id: string
    nombre: string
    filas: { participanteId: string; nombre: string | null; puntos: number | null; puesto: number | null }[]
  }[]
  final: {
    participanteId: string
    nombre: string | null
    puestos: (number | null)[]
    suma: number | null
    puntosTotales: number | null
    puesto: number | null
  }[]
}
