import { Redirect, router, useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import * as ImagePicker from 'expo-image-picker'
import {
  crearCaptura,
  crearCapturaPequena,
  listarCapturas,
  listarCapturasPequenas,
  listarControles,
  listarMangas,
  obtenerClasificacion,
  obtenerEscenario,
} from '@/src/api'
import { Aviso, Boton, Campo, Kicker, Tarjeta, Texto, Titulo } from '@/src/components/ui'
import { controlesDelParticipante, nombresDeClasificacion, type ControlesDelParticipante, type PersonaControl } from '@/src/controles'
import { fechaHoraLocal, rangoDeTurno, textoFechaHora, textoRango } from '@/src/fecha'
import { fotosDe, guardarFoto } from '@/src/fotos'
import { useSesion } from '@/src/sesion'
import { colores, radios } from '@/src/theme'
import type { Acceso, Captura, CapturaPequena, MangaAcceso } from '@/src/types'

type CapturaEnManga = {
  id: string
  participanteId: string
  mangaId: string
  fechaHora: string
  longitud?: number
  esT: boolean
}

async function leerControlesManga(actual: Acceso, manga: MangaAcceso) {
  const [lista, mangas, escenario, clasificacion] = await Promise.all([
    listarControles(actual.campeonato.id, manga.id),
    listarMangas(actual.campeonato.id),
    obtenerEscenario(actual.campeonato.id),
    obtenerClasificacion(actual.campeonato.id),
  ])
  const asignaciones = mangas.find((item) => item.id === manga.id)?.asignaciones ?? []
  return controlesDelParticipante({
    participanteId: actual.participante.id,
    tramo: manga.asignacion.tramo,
    turno: manga.asignacion.turno,
    controles: lista,
    asignaciones,
    tramos: escenario.tramos,
    nombres: nombresDeClasificacion(clasificacion),
  })
}

export default function MangaScreen() {
  const { listo, acceso, mangaActivaId, mangasCerradas, salirDeManga, cerrarManga } = useSesion()
  const [capturas, setCapturas] = useState<CapturaEnManga[]>([])
  const [fotos, setFotos] = useState<Record<string, string>>({})
  const [centimetros, setCentimetros] = useState('')
  const [fotoPendiente, setFotoPendiente] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState<'captura' | 't' | ''>('')
  const [cerrando, setCerrando] = useState(false)
  const [controles, setControles] = useState<ControlesDelParticipante | null>(null)
  const [cargandoControles, setCargandoControles] = useState(true)
  const [errorControles, setErrorControles] = useState('')

  const manga = acceso?.mangas.find((item) => item.id === mangaActivaId) ?? null
  const accesoRef = useRef(acceso)
  const mangaRef = useRef(manga)
  const generacion = useRef(0)
  accesoRef.current = acceso
  mangaRef.current = manga

  useEffect(() => {
    if (!acceso || !manga) return
    let activo = true
    Promise.all([
      listarCapturas(acceso.campeonato.id, {
        participanteId: acceso.participante.id,
        mangaId: manga.id,
      }),
      listarCapturasPequenas(acceso.campeonato.id, {
        participanteId: acceso.participante.id,
        mangaId: manga.id,
      }),
    ])
      .then(async ([normales, pequenas]) => {
        if (!activo) return
        const lista = ordenarCapturas([
          ...normales.map((captura) => capturaEnLista(captura, false)),
          ...pequenas.map((captura) => capturaEnLista(captura, true)),
        ])
        setCapturas(lista)
        setFotos(await fotosDe(lista.map((captura) => captura.id)))
      })
      .catch((causa: unknown) => {
        if (activo) setError(causa instanceof Error ? causa.message : 'No se han podido cargar las capturas.')
      })
    return () => {
      activo = false
    }
  }, [acceso, manga])

  useFocusEffect(
    useCallback(() => {
      const actual = accesoRef.current
      const mangaActual = mangaRef.current
      if (!actual || !mangaActual) return undefined
      const generacionActual = ++generacion.current
      let vigente = true
      setCargandoControles(true)
      setErrorControles('')
      leerControlesManga(actual, mangaActual)
        .then((detalle) => {
          if (!vigente || generacion.current !== generacionActual) return
          setControles(detalle)
          setErrorControles('')
          setCargandoControles(false)
        })
        .catch((causa: unknown) => {
          if (!vigente || generacion.current !== generacionActual) return
          setControles(null)
          setErrorControles(causa instanceof Error ? causa.message : 'No se han podido cargar los controles.')
          setCargandoControles(false)
        })
      return () => {
        vigente = false
      }
    }, [acceso?.campeonato.id, acceso?.participante.id, manga?.id]),
  )

  if (!listo) return null
  if (!acceso) return <Redirect href="/" />
  if (!manga || Boolean(manga.closeAt) || mangasCerradas.includes(manga.id)) {
    return <Redirect href="/campeonato" />
  }

  const sesion = acceso
  const mangaActiva = manga
  const rango = rangoDeTurno(mangaActiva)
  const otroTurno: 1 | 2 = mangaActiva.asignacion.turno === 1 ? 2 : 1
  const rangoControl = mangaActiva.rangos[otroTurno - 1]
  const franjaControl = rangoControl
    ? `${otroTurno === 1 ? 'Primera' : 'Segunda'} franja · ${textoRango(rangoControl.inicio, rangoControl.fin)}`
    : otroTurno === 1
      ? 'Primera franja'
      : 'Segunda franja'

  async function elegirFoto() {
    if (Platform.OS === 'web') {
      await abrirGaleria()
      return
    }
    Alert.alert('Foto de la captura', '¿De dónde quieres tomar la foto?', [
      { text: 'Cámara', onPress: () => void abrirCamara() },
      { text: 'Galería', onPress: () => void abrirGaleria() },
      { text: 'Cancelar', style: 'cancel' },
    ])
  }

  async function abrirCamara() {
    const permiso = await ImagePicker.requestCameraPermissionsAsync()
    if (!permiso.granted) {
      setError('Necesitas dar permiso a la cámara para fotografiar la captura.')
      return
    }
    const resultado = await ImagePicker.launchCameraAsync({
      quality: 0.5,
      allowsEditing: true,
      aspect: [4, 3],
      preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    })
    if (!resultado.canceled) setFotoPendiente(resultado.assets[0]?.uri ?? null)
  }

  async function abrirGaleria() {
    const permiso = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!permiso.granted) {
      setError('Necesitas dar permiso a la galería para adjuntar la foto.')
      return
    }
    const resultado = await ImagePicker.launchImageLibraryAsync({
      quality: 0.5,
      allowsEditing: true,
      aspect: [4, 3],
      preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    })
    if (!resultado.canceled) setFotoPendiente(resultado.assets[0]?.uri ?? null)
  }

  async function registrar() {
    const longitud = Number(centimetros.replace(',', '.'))
    if (!Number.isFinite(longitud) || longitud <= 0) {
      setError('Indica la longitud del pez en centímetros.')
      return
    }
    if (esCapturaT(longitud, sesion.campeonato.medidaMinima)) {
      setError(`Por debajo de ${sesion.campeonato.medidaMinima} cm se añade como captura T, sin centímetros.`)
      return
    }
    setGuardando('captura')
    setError('')
    try {
      const creada = await crearCaptura(sesion.campeonato.id, {
        participanteId: sesion.participante.id,
        mangaId: mangaActiva.id,
        longitud,
        fechaHora: fechaHoraLocal(),
      })
      if (fotoPendiente) {
        const guardada = await guardarFoto(creada.id, fotoPendiente)
        setFotos((actual) => ({ ...actual, [creada.id]: guardada }))
      }
      setCapturas((actual) => ordenarCapturas([...actual, capturaEnLista(creada, false)]))
      setCentimetros('')
      setFotoPendiente(null)
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : 'No se ha podido registrar la captura.')
    } finally {
      setGuardando('')
    }
  }

  async function registrarT() {
    setGuardando('t')
    setError('')
    try {
      const creada = await crearCapturaPequena(sesion.campeonato.id, {
        participanteId: sesion.participante.id,
        mangaId: mangaActiva.id,
        fechaHora: fechaHoraLocal(),
      })
      if (fotoPendiente) {
        const guardada = await guardarFoto(creada.id, fotoPendiente)
        setFotos((actual) => ({ ...actual, [creada.id]: guardada }))
      }
      setCapturas((actual) => ordenarCapturas([...actual, capturaEnLista(creada, true)]))
      setFotoPendiente(null)
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : 'No se ha podido registrar la captura T.')
    } finally {
      setGuardando('')
    }
  }

  async function volver() {
    await salirDeManga()
    router.replace('/campeonato')
  }

  async function terminar() {
    setCerrando(true)
    setError('')
    try {
      await cerrarManga()
      router.replace('/campeonato')
    } catch (causa: unknown) {
      setError(causa instanceof Error ? causa.message : 'No se ha podido cerrar la manga.')
    } finally {
      setCerrando(false)
    }
  }

  return (
    <SafeAreaView style={estilos.fondo}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={estilos.flex}>
        <ScrollView contentContainerStyle={estilos.contenido} keyboardShouldPersistTaps="handled">
          <View style={estilos.cabecera}>
            <Kicker>Manga iniciada</Kicker>
            <Titulo estilo={estilos.titulo}>{manga.nombre}</Titulo>
            <Texto suave>
              Turno {manga.asignacion.turno} · {rango ? textoRango(rango.inicio, rango.fin) : 'Sin horario'}
            </Texto>
            <Texto>
              {manga.asignacion.sector ?? 'Sector'} · {manga.asignacion.tramo ?? 'Tramo'}
            </Texto>
          </View>

          <Tarjeta estilo={estilos.controles}>
            <Text style={estilos.bloque}>Controles</Text>
            {cargandoControles ? (
              <Texto suave>Cargando quién controla y a quién tienes que controlar…</Texto>
            ) : errorControles ? (
              <Aviso>{errorControles}</Aviso>
            ) : !controles?.publicados ? (
              <Texto suave>La organización todavía no ha asignado los controles de esta manga.</Texto>
            ) : (
              <>
                <BloqueControl
                  titulo="Te controla"
                  personas={controles.teControlan}
                  vacio="Nadie tiene asignado el control de tu tramo."
                  detalle={(persona) => `Pesca el tramo ${persona.tramo}`}
                  ayuda={
                    controles.teControlan.length > 1
                      ? 'Durante tu turno, controlan el tramo en el que estás pescando.'
                      : 'Durante tu turno, controla el tramo en el que estás pescando.'
                  }
                />
                <View style={estilos.separador} />
                <BloqueControl
                  titulo="Tienes que controlar"
                  personas={controles.controlas}
                  vacio={
                    controles.tramoControlado
                      ? `Tramo ${controles.tramoControlado}. No figura quién lo pesca en la otra franja.`
                      : 'Todavía no tienes un tramo asignado para controlar.'
                  }
                  detalle={(persona) => `Tramo ${persona.tramo}`}
                  ayuda={franjaControl}
                />
              </>
            )}
          </Tarjeta>

          <Tarjeta estilo={estilos.formulario}>
            <Text style={estilos.bloque}>Registrar captura</Text>
            <Texto suave>Solo tienes que indicar los centímetros. La fecha y la hora se guardan solas.</Texto>
            <Texto suave>
              {sesion.campeonato.medidaMinima > 0
                ? `Por debajo de ${sesion.campeonato.medidaMinima} cm se añade como captura T, sin centímetros.`
                : 'Una captura T se añade sin centímetros.'}
            </Texto>
            <Campo
              etiqueta="Centímetros"
              value={centimetros}
              onChangeText={setCentimetros}
              keyboardType="decimal-pad"
              placeholder="42,5"
              returnKeyType="done"
              onSubmitEditing={() => void registrar()}
              estiloEntrada={{ letterSpacing: 0 }}
            />

            {fotoPendiente ? (
              <Pressable onPress={() => void elegirFoto()}>
                <Image source={{ uri: fotoPendiente }} style={estilos.foto} />
                <Texto suave estilo={estilos.centro}>
                  Toca para cambiar la foto
                </Texto>
              </Pressable>
            ) : (
              <Boton titulo="Añadir foto (opcional)" variante="secundario" onPress={() => void elegirFoto()} />
            )}

            <Aviso>{error}</Aviso>
            <Boton
              titulo="Guardar captura"
              onPress={() => void registrar()}
              cargando={guardando === 'captura'}
              disabled={guardando === 't'}
            />
            <Boton
              titulo="Añadir captura T"
              variante="secundario"
              onPress={() => void registrarT()}
              cargando={guardando === 't'}
              disabled={guardando === 'captura'}
            />
          </Tarjeta>

          <View style={estilos.lista}>
            <Text style={estilos.bloque}>Tus capturas</Text>
            {capturas.length === 0 ? (
              <Tarjeta>
                <Texto suave>Aún no has registrado ninguna captura en esta manga.</Texto>
              </Tarjeta>
            ) : (
              [...capturas].reverse().map((captura) => (
                <Tarjeta key={captura.id} estilo={estilos.captura}>
                  {fotos[captura.id] && <Image source={{ uri: fotos[captura.id] }} style={estilos.mini} />}
                  <View style={estilos.flex}>
                    <Text style={estilos.medida}>{captura.esT ? 'T' : `${captura.longitud} cm`}</Text>
                    <Texto suave>{textoFechaHora(captura.fechaHora)}</Texto>
                  </View>
                </Tarjeta>
              ))
            )}
          </View>

          <Boton titulo="Ver campeonato" variante="secundario" onPress={() => void volver()} disabled={cerrando} />
          <Boton titulo="Cerrar manga" variante="peligro" onPress={() => void terminar()} cargando={cerrando} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

function esCapturaT(longitud: number, medidaMinima: number) {
  return medidaMinima > 0 && longitud < medidaMinima
}

function capturaEnLista(captura: Captura | CapturaPequena, esT: boolean): CapturaEnManga {
  return {
    id: captura.id,
    participanteId: captura.participanteId,
    mangaId: captura.mangaId,
    fechaHora: captura.fechaHora,
    longitud: 'longitud' in captura ? captura.longitud : undefined,
    esT,
  }
}

function ordenarCapturas(lista: CapturaEnManga[]) {
  return [...lista].sort((a, b) => a.fechaHora.localeCompare(b.fechaHora) || a.id.localeCompare(b.id))
}

function BloqueControl({
  titulo,
  personas,
  vacio,
  detalle,
  ayuda,
}: {
  titulo: string
  personas: PersonaControl[]
  vacio: string
  detalle: (persona: PersonaControl) => string
  ayuda: string
}) {
  return (
    <View style={estilos.grupo}>
      <Text style={estilos.etiqueta}>{titulo}</Text>
      {personas.length === 0 ? (
        <Texto suave>{vacio}</Texto>
      ) : (
        personas.map((persona) => (
          <View key={persona.participanteId} style={estilos.persona}>
            <Text style={estilos.nombreControl}>{persona.nombre}</Text>
            <Texto suave>{detalle(persona)}</Texto>
          </View>
        ))
      )}
      {personas.length > 0 && <Texto suave>{ayuda}</Texto>}
    </View>
  )
}

const estilos = StyleSheet.create({
  fondo: {
    flex: 1,
    backgroundColor: colores.fondo,
  },
  flex: {
    flex: 1,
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
  formulario: {
    gap: 12,
  },
  controles: {
    gap: 14,
  },
  grupo: {
    gap: 8,
  },
  etiqueta: {
    color: colores.oroClaro,
    fontFamily: 'Montserrat_700Bold',
    fontSize: 12,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  persona: {
    gap: 2,
  },
  nombreControl: {
    color: colores.texto,
    fontFamily: 'Montserrat_600SemiBold',
    fontSize: 18,
    lineHeight: 24,
  },
  separador: {
    height: 1,
    backgroundColor: colores.linea,
  },
  bloque: {
    color: colores.texto,
    fontFamily: 'BebasNeue_400Regular',
    fontSize: 26,
    letterSpacing: 1.2,
  },
  foto: {
    width: '100%',
    height: 180,
    borderRadius: radios.sm,
    backgroundColor: colores.panelFuerte,
  },
  centro: {
    textAlign: 'center',
    marginTop: 8,
  },
  lista: {
    gap: 10,
  },
  captura: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  mini: {
    width: 64,
    height: 64,
    borderRadius: 10,
    backgroundColor: colores.panelFuerte,
  },
  medida: {
    color: colores.oroClaro,
    fontFamily: 'BebasNeue_400Regular',
    fontSize: 28,
    letterSpacing: 1,
  },
})
