import { Redirect, router, useFocusEffect } from 'expo-router'
import { useCallback, useRef, useState } from 'react'
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { listarControles, listarMangas, obtenerClasificacion, obtenerEscenario } from '@/src/api'
import { Logo } from '@/src/components/Logo'
import { Aviso, Boton, Chip, Tarjeta, Texto, Titulo } from '@/src/components/ui'
import { controlesDelParticipante, nombresDeClasificacion, type ControlesDelParticipante } from '@/src/controles'
import { mangaEnCurso, rangoDeTurno, textoRango } from '@/src/fecha'
import { useSesion } from '@/src/sesion'
import { colores, radios } from '@/src/theme'
import type { Acceso, Clasificacion, Escenario, MangaAcceso } from '@/src/types'

type Seccion = 'mangas' | 'escenario' | 'clasificacion'

const mostrarClasificacion = false

type DetalleCampeonato = {
  escenario: Escenario
  clasificacion: Clasificacion
  porManga: Record<string, ControlesDelParticipante>
}

async function leerDetalle(actual: Acceso): Promise<DetalleCampeonato> {
  const [escenario, clasificacion, controles, mangas] = await Promise.all([
    obtenerEscenario(actual.campeonato.id),
    obtenerClasificacion(actual.campeonato.id),
    listarControles(actual.campeonato.id),
    listarMangas(actual.campeonato.id),
  ])
  const nombres = nombresDeClasificacion(clasificacion)
  const porManga: Record<string, ControlesDelParticipante> = {}
  for (const manga of actual.mangas) {
    porManga[manga.id] = controlesDelParticipante({
      participanteId: actual.participante.id,
      tramo: manga.asignacion.tramo,
      turno: manga.asignacion.turno,
      controles: controles.filter((control) => control.mangaId === manga.id),
      asignaciones: mangas.find((item) => item.id === manga.id)?.asignaciones ?? [],
      tramos: escenario.tramos,
      nombres,
    })
  }
  return { escenario, clasificacion, porManga }
}

export default function CampeonatoScreen() {
  const { listo, acceso, mangaActivaId, mangasCerradas, recargar, salir, iniciarManga, reanudarManga } = useSesion()
  const [seccion, setSeccion] = useState<Seccion>('mangas')
  const [escenario, setEscenario] = useState<Escenario>({ sectores: [], tramos: [] })
  const [clasificacion, setClasificacion] = useState<Clasificacion>({ mangas: [], final: [] })
  const [controlesPorManga, setControlesPorManga] = useState<Record<string, ControlesDelParticipante>>({})
  const [controlesListos, setControlesListos] = useState(false)
  const [error, setError] = useState('')
  const [refrescando, setRefrescando] = useState(false)
  const accesoRef = useRef(acceso)
  const generacion = useRef(0)
  accesoRef.current = acceso
  const campeonatoId = acceso?.campeonato.id
  const participanteId = acceso?.participante.id

  const publicarDetalle = useCallback((detalle: DetalleCampeonato, generacionActual: number) => {
    if (generacion.current !== generacionActual) return false
    setEscenario(detalle.escenario)
    setClasificacion(detalle.clasificacion)
    setControlesPorManga(detalle.porManga)
    setControlesListos(true)
    setError('')
    return true
  }, [])

  useFocusEffect(
    useCallback(() => {
      const actual = accesoRef.current
      if (!actual) return undefined
      const generacionActual = ++generacion.current
      let vigente = true
      setControlesListos(false)
      setControlesPorManga({})
      leerDetalle(actual)
        .then((detalle) => {
          if (vigente) publicarDetalle(detalle, generacionActual)
        })
        .catch((causa: unknown) => {
          if (!vigente || generacion.current !== generacionActual) return
          setError(causa instanceof Error ? causa.message : 'No se ha podido cargar el campeonato.')
        })
      return () => {
        vigente = false
      }
    }, [campeonatoId, participanteId, publicarDetalle]),
  )

  if (!listo) return null
  if (!acceso) return <Redirect href="/" />

  async function refrescar() {
    setRefrescando(true)
    try {
      await recargar()
      setError('')
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : 'No se ha podido actualizar el campeonato.')
    } finally {
      setRefrescando(false)
    }
  }

  async function empezar(manga: MangaAcceso) {
    try {
      await iniciarManga(manga.id)
      router.push('/manga')
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : 'No se ha podido iniciar la manga.')
    }
  }

  async function reanudar(manga: MangaAcceso) {
    try {
      await reanudarManga(manga.id)
      router.push('/manga')
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : 'No se ha podido reanudar la manga.')
    }
  }

  return (
    <SafeAreaView style={estilos.fondo}>
      <ScrollView
        contentContainerStyle={estilos.contenido}
        refreshControl={<RefreshControl refreshing={refrescando} onRefresh={refrescar} tintColor={colores.oro} />}
      >
        <View style={estilos.cabecera}>
          <Logo tamano="compacto" />
          <Titulo estilo={estilos.titulo}>{acceso.campeonato.nombre}</Titulo>
          <Texto suave>
            {acceso.campeonato.fecha} · {acceso.campeonato.lugar}
          </Texto>
          <Texto>
            Hola, {acceso.participante.nombre}. Este es tu puesto y tu asignación en la prueba.
          </Texto>
        </View>

        <View style={estilos.chips}>
          <Chip titulo="Mangas" activo={seccion === 'mangas'} onPress={() => setSeccion('mangas')} />
          <Chip titulo="Escenario" activo={seccion === 'escenario'} onPress={() => setSeccion('escenario')} />
          {mostrarClasificacion && (
            <Chip titulo="Clasificación" activo={seccion === 'clasificacion'} onPress={() => setSeccion('clasificacion')} />
          )}
        </View>

        <Aviso>{error}</Aviso>

        {seccion === 'mangas' && (
          <ListaMangas
            mangas={acceso.mangas}
            mangaActivaId={mangaActivaId}
            mangasCerradas={mangasCerradas}
            controlesPorManga={controlesPorManga}
            controlesListos={controlesListos}
            onIniciar={empezar}
            onReanudar={reanudar}
          />
        )}
        {seccion === 'escenario' && <VistaEscenario escenario={escenario} mangas={acceso.mangas} />}
        {mostrarClasificacion && seccion === 'clasificacion' && (
          <VistaClasificacion clasificacion={clasificacion} participanteId={acceso.participante.id} />
        )}

        <View style={estilos.acciones}>
          <Boton titulo="Cambiar de identificador" variante="secundario" onPress={() => void salir()} />
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

function ListaMangas({
  mangas,
  mangaActivaId,
  mangasCerradas,
  controlesPorManga,
  controlesListos,
  onIniciar,
  onReanudar,
}: {
  mangas: MangaAcceso[]
  mangaActivaId: string | null
  mangasCerradas: string[]
  controlesPorManga: Record<string, ControlesDelParticipante>
  controlesListos: boolean
  onIniciar: (manga: MangaAcceso) => void
  onReanudar: (manga: MangaAcceso) => void
}) {
  if (mangas.length === 0) {
    return (
      <Tarjeta>
        <Texto suave>Todavía no hay mangas visibles. La organización las publicará cuando estén listas.</Texto>
      </Tarjeta>
    )
  }

  return (
    <View style={estilos.lista}>
      {mangas.map((manga) => {
        const rango = rangoDeTurno(manga)
        const cerrada = Boolean(manga.closeAt) || mangasCerradas.includes(manga.id)
        const iniciada = Boolean(manga.openAt)
        const activa = mangaActivaId === manga.id
        const enHorario = !cerrada && mangaEnCurso(manga)
        return (
          <Tarjeta key={manga.id}>
            <View style={estilos.filaTitulo}>
              <Text style={estilos.nombreBloque}>{manga.nombre}</Text>
              {cerrada ? (
                <Text style={[estilos.etiqueta, estilos.etiquetaCerrada]}>Cerrada</Text>
              ) : enHorario ? (
                <Text style={estilos.etiqueta}>En curso</Text>
              ) : null}
            </View>
            <Texto suave>
              Turno {manga.asignacion.turno} · {rango ? textoRango(rango.inicio, rango.fin) : 'Sin horario'}
            </Texto>
            <Texto>
              {manga.asignacion.sector ?? 'Sector'} · {manga.asignacion.tramo ?? 'Tramo'}
            </Texto>
            <ResumenControl control={controlesPorManga[manga.id]} listo={controlesListos} />
            {cerrada ? (
              <Texto suave>La organización ha cerrado esta manga.</Texto>
            ) : activa ? (
              <Boton titulo="Seguir registrando capturas" onPress={() => router.push('/manga')} />
            ) : iniciada ? (
              <Boton titulo="Reanudar" onPress={() => onReanudar(manga)} />
            ) : (
              <Boton titulo="Iniciar" onPress={() => onIniciar(manga)} />
            )}
          </Tarjeta>
        )
      })}
    </View>
  )
}

function ResumenControl({ control, listo }: { control?: ControlesDelParticipante; listo: boolean }) {
  if (!listo) {
    return <Texto suave>Cargando controles…</Texto>
  }
  if (!control?.publicados) {
    return <Texto suave>Todavía no hay controles asignados.</Texto>
  }

  const teControla = control.teControlan.map((persona) => persona.nombre).join(', ')
  const controlas = control.controlas.map((persona) => `${persona.nombre} · tramo ${persona.tramo}`).join(', ')

  return (
    <View style={estilos.controles}>
      <Text style={estilos.controlEtiqueta}>Te controla</Text>
      <Texto>{teControla || 'Nadie tiene asignado el control de tu tramo.'}</Texto>
      <Text style={estilos.controlEtiqueta}>Tienes que controlar</Text>
      <Texto>
        {controlas ||
          (control.tramoControlado ? `Tramo ${control.tramoControlado}` : 'Todavía no tienes un tramo asignado.')}
      </Texto>
    </View>
  )
}

function VistaEscenario({ escenario, mangas }: { escenario: Escenario; mangas: MangaAcceso[] }) {
  const asignados = new Set(mangas.flatMap((manga) => [manga.asignacion.tramoId, manga.asignacion.sectorId]))
  if (escenario.sectores.length === 0 && escenario.tramos.length === 0) {
    return (
      <Tarjeta>
        <Texto suave>Todavía no hay escenario publicado para este campeonato.</Texto>
      </Tarjeta>
    )
  }

  return (
    <View style={estilos.lista}>
      {escenario.sectores.map((sector) => {
        const tramos = escenario.tramos.filter((tramo) => tramo.sectorId === sector.id)
        return (
          <Tarjeta key={sector.id}>
            <View style={estilos.filaTitulo}>
              <Text style={estilos.nombreBloque}>{sector.nombre}</Text>
              {asignados.has(sector.id) && <Text style={estilos.etiqueta}>Tu sector</Text>}
            </View>
            {tramos.length === 0 ? (
              <Texto suave>Este sector todavía no tiene tramos.</Texto>
            ) : (
              tramos.map((tramo) => (
                <Pressable
                  key={tramo.id}
                  onPress={() => void Linking.openURL(`https://maps.google.com/?q=${tramo.latitud},${tramo.longitud}`)}
                  style={estilos.tramo}
                >
                  <View style={estilos.flex}>
                    <Texto>{tramo.nombre}</Texto>
                    {asignados.has(tramo.id) && <Texto suave>Es tu tramo asignado</Texto>}
                  </View>
                  <Texto suave>Ver mapa</Texto>
                </Pressable>
              ))
            )}
          </Tarjeta>
        )
      })}
    </View>
  )
}

function VistaClasificacion({
  clasificacion,
  participanteId,
}: {
  clasificacion: Clasificacion
  participanteId: string
}) {
  if (clasificacion.mangas.length === 0) {
    return (
      <Tarjeta>
        <Texto suave>Todavía no hay mangas para clasificar.</Texto>
      </Tarjeta>
    )
  }

  return (
    <View style={estilos.lista}>
      {clasificacion.mangas.map((manga) => (
        <Tarjeta key={manga.id}>
          <Text style={estilos.nombreBloque}>{manga.nombre}</Text>
          {manga.filas.length === 0 ? (
            <Texto suave>No hay participantes en esta clasificación.</Texto>
          ) : (
            manga.filas.map((fila) => (
              <View key={fila.participanteId} style={[estilos.puesto, fila.participanteId === participanteId && estilos.yo]}>
                <Text style={estilos.puestoNumero}>{textoValor(fila.puesto)}</Text>
                <View style={estilos.flex}>
                  <Texto>{fila.nombre ?? 'Participante'}</Texto>
                  <Texto suave>Puntos: {textoValor(fila.puntos)}</Texto>
                </View>
              </View>
            ))
          )}
        </Tarjeta>
      ))}

      <Tarjeta>
        <Text style={estilos.nombreBloque}>Clasificación final</Text>
        <Texto suave>El puesto final sale de los puestos de cada manga.</Texto>
        {clasificacion.final.map((fila) => (
          <View key={fila.participanteId} style={[estilos.puesto, fila.participanteId === participanteId && estilos.yo]}>
            <Text style={estilos.puestoNumero}>{textoValor(fila.puesto)}</Text>
            <View style={estilos.flex}>
              <Texto>{fila.nombre ?? 'Participante'}</Texto>
              <Texto suave>
                Suma de puestos: {textoValor(fila.suma)} · Puntos: {textoValor(fila.puntosTotales)}
              </Texto>
            </View>
          </View>
        ))}
      </Tarjeta>
    </View>
  )
}

function textoValor(valor: number | null) {
  return valor === null ? '—' : String(valor)
}

const estilos = StyleSheet.create({
  fondo: {
    flex: 1,
    backgroundColor: colores.fondo,
  },
  contenido: {
    padding: 20,
    gap: 16,
    paddingBottom: 36,
  },
  cabecera: {
    gap: 8,
  },
  titulo: {
    fontSize: 36,
    lineHeight: 38,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  lista: {
    gap: 12,
  },
  filaTitulo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  nombreBloque: {
    color: colores.texto,
    fontFamily: 'BebasNeue_400Regular',
    fontSize: 28,
    letterSpacing: 1.2,
    flex: 1,
  },
  etiqueta: {
    color: colores.fondo,
    backgroundColor: colores.oro,
    overflow: 'hidden',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    fontFamily: 'Montserrat_700Bold',
    fontSize: 11,
    textTransform: 'uppercase',
  },
  etiquetaCerrada: {
    color: colores.texto,
    backgroundColor: 'rgba(224, 122, 95, 0.35)',
  },
  controles: {
    gap: 2,
    marginTop: 4,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colores.linea,
  },
  controlEtiqueta: {
    color: colores.oroClaro,
    fontFamily: 'Montserrat_700Bold',
    fontSize: 11,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginTop: 6,
  },
  tramo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colores.linea,
  },
  flex: {
    flex: 1,
  },
  puesto: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colores.linea,
  },
  yo: {
    backgroundColor: 'rgba(209, 176, 74, 0.08)',
    marginHorizontal: -8,
    paddingHorizontal: 8,
    borderRadius: radios.sm,
  },
  puestoNumero: {
    color: colores.oroClaro,
    fontFamily: 'BebasNeue_400Regular',
    fontSize: 28,
    width: 36,
    textAlign: 'center',
  },
  acciones: {
    gap: 10,
    marginTop: 8,
  },
})
