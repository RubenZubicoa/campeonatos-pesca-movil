import type { MangaAcceso } from './types'

export function fechaHoraLocal(fecha = new Date()) {
  const anio = fecha.getFullYear()
  const mes = String(fecha.getMonth() + 1).padStart(2, '0')
  const dia = String(fecha.getDate()).padStart(2, '0')
  const hora = String(fecha.getHours()).padStart(2, '0')
  const minuto = String(fecha.getMinutes()).padStart(2, '0')
  return `${anio}-${mes}-${dia}T${hora}:${minuto}`
}

export function marcaDeTiempo(fecha = new Date()) {
  return `${fechaHoraLocal(fecha)}:${String(fecha.getSeconds()).padStart(2, '0')}`
}

export function posteriorA(anterior: string | null) {
  const marca = marcaDeTiempo()
  if (!anterior || marca > anterior) return marca
  return unSegundoDespues(anterior)
}

export function textoFechaHora(valor: string) {
  const [fecha, hora] = valor.split('T')
  if (!fecha || !hora) return valor
  const [anio, mes, dia] = fecha.split('-')
  return `${dia}/${mes}/${anio} ${hora.slice(0, 5)}`
}

function unSegundoDespues(valor: string) {
  const conSegundos = valor.length === 16 ? `${valor}:00` : valor
  const [fecha, hora] = conSegundos.split('T')
  const [anio, mes, dia] = fecha.split('-').map(Number)
  const [horas, minutos, segundos] = hora.split(':').map(Number)
  const total = horas * 3600 + minutos * 60 + segundos + 1
  const diaExtra = Math.floor(total / 86400)
  const resto = total % 86400
  const siguiente = new Date(anio, mes - 1, dia + diaExtra)
  const anioSiguiente = siguiente.getFullYear()
  const mesSiguiente = String(siguiente.getMonth() + 1).padStart(2, '0')
  const diaSiguiente = String(siguiente.getDate()).padStart(2, '0')
  const h = String(Math.floor(resto / 3600)).padStart(2, '0')
  const m = String(Math.floor((resto % 3600) / 60)).padStart(2, '0')
  const s = String(resto % 60).padStart(2, '0')
  return `${anioSiguiente}-${mesSiguiente}-${diaSiguiente}T${h}:${m}:${s}`
}

export function horaActual() {
  const ahora = new Date()
  return `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`
}

export function textoRango(inicio: string, fin: string) {
  return `${inicio} – ${fin}`
}

export function rangoDeTurno(manga: MangaAcceso) {
  return manga.rangos[manga.asignacion.turno - 1]
}

export function mangaEnCurso(manga: MangaAcceso) {
  const rango = rangoDeTurno(manga)
  if (!rango) return false
  const hora = horaActual()
  return hora >= rango.inicio && hora < rango.fin
}
