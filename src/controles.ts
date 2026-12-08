import type { AsignacionManga, Clasificacion, Control, Tramo } from './types'

export type PersonaControl = {
  participanteId: string
  nombre: string
  tramo: string
}

export type ControlesDelParticipante = {
  publicados: boolean
  teControlan: PersonaControl[]
  controlas: PersonaControl[]
  tramoControlado: string | null
}

export function nombresDeClasificacion(clasificacion: Clasificacion) {
  const nombres = new Map<string, string>()
  for (const fila of clasificacion.final) {
    if (fila.nombre) nombres.set(fila.participanteId, fila.nombre)
  }
  for (const manga of clasificacion.mangas) {
    for (const fila of manga.filas) {
      if (fila.nombre) nombres.set(fila.participanteId, fila.nombre)
    }
  }
  return nombres
}

export function controlesDelParticipante(datos: {
  participanteId: string
  tramo: string | null
  turno: 1 | 2
  controles: Control[]
  asignaciones: AsignacionManga[]
  tramos: Pick<Tramo, 'id' | 'nombre'>[]
  nombres: Map<string, string>
}): ControlesDelParticipante {
  const otroTurno: 1 | 2 = datos.turno === 1 ? 2 : 1
  const nombresTramo = new Map(datos.tramos.map((tramo) => [tramo.id, tramo.nombre]))
  const propio = datos.controles.find((control) => control.participanteId === datos.participanteId)
  const tramoControlado = propio?.control ?? null
  const enLaOtraFranja = tramoControlado ? personasEnTramo(datos, nombresTramo, tramoControlado, otroTurno) : []

  return {
    publicados: datos.controles.length > 0,
    teControlan: datos.tramo ? quienesControlan(datos, datos.tramo, otroTurno) : [],
    controlas:
      enLaOtraFranja.length > 0 || !tramoControlado
        ? enLaOtraFranja
        : quienesPescan(datos, tramoControlado, otroTurno),
    tramoControlado,
  }
}

function quienesControlan(
  datos: {
    participanteId: string
    controles: Control[]
    asignaciones: AsignacionManga[]
    nombres: Map<string, string>
  },
  tramo: string,
  otroTurno: 1 | 2,
) {
  return unicos(
    datos.controles
      .filter((control) => control.control === tramo && control.participanteId !== datos.participanteId)
      .filter((control) => {
        const turno = turnoDe(datos.asignaciones, control.participanteId)
        return turno === null || turno === otroTurno
      })
      .map((control) => ({
        participanteId: control.participanteId,
        nombre: nombreDe(datos.nombres, control.participanteId),
        tramo: control.tramo,
      })),
  )
}

function personasEnTramo(
  datos: {
    participanteId: string
    asignaciones: AsignacionManga[]
    nombres: Map<string, string>
  },
  nombresTramo: Map<string, string>,
  tramo: string,
  turno: 1 | 2,
) {
  return unicos(
    datos.asignaciones
      .filter((asignacion) => asignacion.participanteId !== datos.participanteId)
      .filter((asignacion) => turnoDeUno(asignacion.turno) === turno)
      .filter((asignacion) => nombresTramo.get(asignacion.tramoId) === tramo)
      .map((asignacion) => ({
        participanteId: asignacion.participanteId,
        nombre: nombreDe(datos.nombres, asignacion.participanteId),
        tramo,
      })),
  )
}

function quienesPescan(
  datos: {
    participanteId: string
    controles: Control[]
    asignaciones: AsignacionManga[]
    nombres: Map<string, string>
  },
  tramo: string,
  otroTurno: 1 | 2,
) {
  return unicos(
    datos.controles
      .filter((control) => control.tramo === tramo && control.participanteId !== datos.participanteId)
      .filter((control) => {
        const turno = turnoDe(datos.asignaciones, control.participanteId)
        return turno === null || turno === otroTurno
      })
      .map((control) => ({
        participanteId: control.participanteId,
        nombre: nombreDe(datos.nombres, control.participanteId),
        tramo: control.tramo,
      })),
  )
}

function turnoDe(asignaciones: AsignacionManga[], participanteId: string) {
  const asignacion = asignaciones.find((item) => item.participanteId === participanteId)
  return asignacion ? turnoDeUno(asignacion.turno) : null
}

function turnoDeUno(turno: number): 1 | 2 {
  return turno === 2 ? 2 : 1
}

function nombreDe(nombres: Map<string, string>, participanteId: string) {
  return nombres.get(participanteId) || 'Participante'
}

function unicos(personas: PersonaControl[]) {
  const vistas = new Set<string>()
  return personas
    .filter((persona) => {
      if (vistas.has(persona.participanteId)) return false
      vistas.add(persona.participanteId)
      return true
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
}
