import AsyncStorage from '@react-native-async-storage/async-storage'
import { File } from 'expo-file-system'

const clave = 'thelake-fotos'

async function mapa() {
  const raw = await AsyncStorage.getItem(clave)
  if (!raw) return {} as Record<string, string>
  try {
    const parsed = JSON.parse(raw) as Record<string, string>
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export async function guardarFoto(capturaId: string, uri: string) {
  const base64 = await new File(uri).base64()
  const dataUrl = `data:${mimeDe(uri)};base64,${base64}`
  const fotos = await mapa()
  fotos[capturaId] = dataUrl
  await AsyncStorage.setItem(clave, JSON.stringify(fotos))
  return dataUrl
}

export async function fotosDe(ids: string[]) {
  const fotos = await mapa()
  const salida: Record<string, string> = {}
  for (const id of ids) {
    if (fotos[id]) salida[id] = fotos[id]
  }
  return salida
}

function mimeDe(uri: string) {
  const ruta = uri.split('?')[0].toLowerCase()
  if (ruta.endsWith('.png')) return 'image/png'
  if (ruta.endsWith('.webp')) return 'image/webp'
  if (ruta.endsWith('.heic') || ruta.endsWith('.heif')) return 'image/heic'
  return 'image/jpeg'
}
