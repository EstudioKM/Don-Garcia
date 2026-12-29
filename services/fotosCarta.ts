import { collection, doc, onSnapshot, setDoc, writeBatch } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '../firebase';

// Una ficha por foto: dice de qué producto es. Los archivos están en el depósito, en «carta/».
const FOTOS = collection(db, 'fotosCarta');
const GRUPOS = doc(db, 'restaurants', 'don_garcia_otras_fotos');

export interface Foto {
  id: string;
  plato: string; // id del producto, o de un grupo de «Otras fotos»
  estado: 'elegida' | 'borrada' | null; // «borrada» no elimina el archivo: se puede recuperar
  era?: 'elegida' | null; // cómo estaba antes de borrarla
  duda?: boolean; // falta confirmar que sea ese plato
  url: string;
  mini: string;
  w: number;
  h: number;
  anio?: number | string | null; // año del posteo de Instagram, si salió de ahí
  orden: number;
}
export interface Grupo { id: string; nombre: string; seccion: string; salio?: unknown } // «salio»: era un producto y se lo sacó de la carta

export const escucharFotos = (alLlegar: (fotos: Foto[]) => void, alFallar: () => void) =>
  onSnapshot(FOTOS, s => (s.empty && s.metadata.fromCache) || alLlegar(s.docs.map(d => ({ ...(d.data() as Omit<Foto, 'id'>), id: d.id })).sort((a, b) => a.orden - b.orden)), alFallar);

export const escucharGrupos = (alLlegar: (grupos: Grupo[]) => void) =>
  onSnapshot(GRUPOS, s => alLlegar(s.data()?.grupos || []), () => alLlegar([]));

export const cambiarFotos = (cambios: Record<string, Partial<Foto>>) => {
  const lote = writeBatch(db);
  for (const id in cambios) lote.update(doc(FOTOS, id), cambios[id]);
  return lote.commit();
};

const abrirImagen = (archivo: Blob) =>
  new Promise<HTMLImageElement>((bien, mal) => {
    const img = new Image();
    const url = URL.createObjectURL(archivo);
    img.onload = () => { URL.revokeObjectURL(url); bien(img); };
    img.onerror = () => { URL.revokeObjectURL(url); mal(new Error('No se puede leer')); };
    img.src = url;
  });

// Las fotos del iPhone (HEIC) no las abre cualquier navegador: ahí recién se baja el conversor.
export const leerFoto = async (archivo: File) => {
  try {
    return await abrirImagen(archivo);
  } catch (error) {
    if (!/\.hei[cf]$/i.test(archivo.name) && !/hei[cf]/i.test(archivo.type)) throw error;
    const { heicTo } = await import('heic-to');
    return abrirImagen(await heicTo({ blob: archivo, type: 'image/jpeg', quality: 0.92 }));
  }
};

const achicar = (img: HTMLImageElement, ancho: number, alto: number, calidad: number) => {
  const escala = Math.min(1, ancho / img.naturalWidth, alto / img.naturalHeight);
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(img.naturalWidth * escala);
  lienzo.height = Math.round(img.naturalHeight * escala);
  const ctx = lienzo.getContext('2d')!;
  ctx.fillStyle = '#fff'; // los PNG transparentes no quedan en negro
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, lienzo.width, lienzo.height);
  return new Promise<{ blob: Blob; w: number; h: number }>((bien, mal) =>
    lienzo.toBlob(blob => (blob ? bien({ blob, w: lienzo.width, h: lienzo.height }) : mal(new Error('No se pudo preparar la foto'))), 'image/jpeg', calidad));
};

const guardarArchivo = async (ruta: string, blob: Blob) => {
  const lugar = ref(storage, ruta);
  await uploadBytes(lugar, blob, { contentType: 'image/jpeg', cacheControl: 'public,max-age=31536000,immutable' });
  return getDownloadURL(lugar);
};

/** Sube la foto en dos tamaños (grande y miniatura) y la anota en el producto. */
export const subirFoto = async (img: HTMLImageElement, plato: string, id: string) => {
  const [grande, chica] = await Promise.all([achicar(img, 2600, 2600, 0.9), achicar(img, 800, 700, 0.82)]);
  const [url, mini] = await Promise.all([guardarArchivo(`carta/${id}.jpg`, grande.blob), guardarArchivo(`carta/${id}-mini.jpg`, chica.blob)]);
  await setDoc(doc(FOTOS, id), { plato, estado: null, url, mini, w: grande.w, h: grande.h, orden: -Date.now() }); // las nuevas van primero
};

export const idDeFoto = () => doc(FOTOS).id;
