import { collection, doc, onSnapshot, runTransaction, Transaction } from 'firebase/firestore';
import { db } from '../firebase';

// La carta es una sola: este registro es el que lee la web. Cada cambio toca solo la sección del plato,
// así una pestaña vieja no pisa lo que cambió otro.
const CARTA = doc(db, 'restaurants', 'don_garcia_menu');
// Los grupos de «Otras fotos». Un producto que sale de la carta queda anotado acá entero, con sus fotos, y se puede volver a poner.
const GRUPOS = doc(db, 'restaurants', 'don_garcia_otras_fotos');
export const FUERA_DE_CARTA = 'Ya no están en la carta';

export const VINOS = 'carta_de_vinos';

export interface Producto {
  id: string;
  nombre: string;
  detalle: string;
  precio: string;
  seccion: string;
  cepa?: string;
  llevaFoto: boolean;
}

// Orden de la carta impresa.
export const SECCIONES: [string, string][] = [
  ['entradas', 'Entradas'], ['menu_kids', 'Menú para chicos'], ['guarniciones', 'Acompañamientos'],
  ['ensaladas_especiales', 'Ensaladas especiales'], ['sugerencias', 'Sugerencias'],
  ['especialidades_de_la_casona', 'Especialidades de la casona'], ['pastas_caseras', 'Pastas caseras'],
  ['pastas_sin_tacc', 'Pastas sin TACC'], ['salsas', 'Salsas'], ['risottos', 'Risottos'],
  ['pescados_de_rio', 'Pescados de río'], ['rio_a_la_parrilla', 'De río a la parrilla'],
  ['pescados_de_mar', 'Pescados de mar'], ['carnes_rojas', 'Carnes rojas'], ['carnes_blancas', 'Carnes blancas'],
  ['parrilla_ternera', 'Parrilla, ternera'], ['parrilla_achuras_embutidos', 'Parrilla, achuras y embutidos'],
  ['parrilla_cerdo', 'Parrilla, cerdo'], ['postres_helados', 'Postres helados'], ['postres_clasicos', 'Postres clásicos'],
  ['cafeteria', 'Cafetería'], ['bebidas_sin_alcohol', 'Bebidas sin alcohol'], ['tragos_sin_alcohol', 'Tragos sin alcohol'],
  ['cervezas', 'Cervezas'], ['tragos_clasicos', 'Tragos clásicos'], ['servicio', 'Servicio de mesa'],
];
const TEXTOS = ['presentacion', 'notas']; // no son productos

const lista = (carta: any, seccion: string): any[] => (Array.isArray(carta?.[seccion]) ? carta[seccion] : []);

const aProducto = (item: any, seccion: string): Producto => ({
  id: item.id,
  nombre: item.name || 'Sin nombre',
  detalle: item.description || '',
  precio: item.price || '',
  seccion,
  cepa: seccion === VINOS ? item.section || 'Otros vinos' : undefined,
  // Agregados, adicionales y servicio se cobran pero no se fotografían.
  llevaFoto: seccion !== 'servicio' && !/^(agregado|adicional|solo ingreso)\b/i.test(item.name || ''),
});

export const seccionesDe = (carta: any): { clave: string; nombre: string; productos: Producto[] }[] => {
  const conocidas = new Set([...SECCIONES.map(s => s[0]), ...TEXTOS, VINOS]);
  const otras = Object.keys(carta).filter(k => !conocidas.has(k) && Array.isArray(carta[k]) && carta[k].length).sort();
  return [...SECCIONES, ...otras.map((k): [string, string] => [k, k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, ' ')])]
    .map(([clave, nombre]) => ({ clave, nombre, productos: lista(carta, clave).map(i => aProducto(i, clave)) }))
    .filter(s => s.productos.length);
};

export const vinosDe = (carta: any) => {
  const cepas = new Map<string, Producto[]>();
  for (const v of lista(carta, VINOS).map(i => aProducto(i, VINOS))) cepas.set(v.cepa!, [...(cepas.get(v.cepa!) || []), v]);
  return [...cepas].map(([nombre, productos]) => ({ clave: `${VINOS}|${nombre}`, nombre, productos }))
    .sort((a, b) => Number(/^otros/i.test(a.nombre)) - Number(/^otros/i.test(b.nombre)) || b.productos.length - a.productos.length);
};

export const escucharCarta = (alLlegar: (carta: any) => void, alFallar: () => void) =>
  onSnapshot(CARTA, s => {
    const { fromCache } = s.metadata;
    if (s.exists()) alLlegar(s.data());
    else if (!fromCache) alFallar(); // sin conexión todavía no se sabe: se sigue esperando
  }, alFallar);

/** «12500», «12.500», «$ 12.500,00» → «$12.500». Lo que no sea un solo número entero de pesos devuelve null. */
export const enPesos = (texto: string) => {
  const t = texto.replace(/[$\s]/g, '').replace(/[.,]00?$/, '');
  if (!/^(\d{1,7}|\d{1,3}([.,]\d{3})+)$/.test(t)) return null;
  return `$${new Intl.NumberFormat('es-AR').format(Number(t.replace(/\D/g, '')))}`;
};

export interface Ficha { nombre: string; detalle: string; precio: string; destino: string } // destino: la sección, o «carta_de_vinos|Malbec»

export const idDeProducto = () => `p-${doc(collection(db, 'fotosCarta')).id}`;

/** Agrega un producto o cambia solo los datos que se tocaron: lo que otro cambió mientras tanto queda. */
export const guardarProducto = (id: string, ficha: Partial<Ficha>, esNuevo: boolean) =>
  runTransaction(db, async t => {
    const carta = (await t.get(CARTA)).data();
    if (!carta) throw new Error('No se encontró la carta');
    const antes = Object.keys(carta).find(k => lista(carta, k).some(i => i.id === id));
    if (!esNuevo && !antes) throw new Error('Ese producto ya no está en la carta');
    const nuevo = { id, name: '', description: '', price: '', ...(antes && lista(carta, antes).find(i => i.id === id)) };
    if (ficha.nombre !== undefined) nuevo.name = ficha.nombre.trim();
    if (ficha.detalle !== undefined) nuevo.description = ficha.detalle.trim();
    if (ficha.precio !== undefined) nuevo.price = enPesos(ficha.precio) ?? ficha.precio.trim();
    let seccion = antes!;
    if (ficha.destino !== undefined) {
      const [destino, cepa] = ficha.destino.split('|');
      seccion = destino;
      if (cepa) nuevo.section = cepa; else delete nuevo.section;
    }
    const cambios: Record<string, any[]> = {};
    if (antes === seccion) cambios[seccion] = lista(carta, seccion).map(i => (i.id === id ? nuevo : i));
    else {
      if (antes) cambios[antes] = lista(carta, antes).filter(i => i.id !== id);
      cambios[seccion] = [...lista(carta, seccion), nuevo];
    }
    t.update(CARTA, cambios);
  });

const gruposEn = async (t: Transaction): Promise<any[]> => (await t.get(GRUPOS)).data()?.grupos || [];

export const sacarProducto = (seccion: string, id: string) =>
  runTransaction(db, async t => {
    const items = lista((await t.get(CARTA)).data(), seccion), grupos = await gruposEn(t);
    const lugar = items.findIndex(i => i.id === id);
    if (lugar < 0) throw new Error('Ese producto ya no está en la carta');
    t.update(CARTA, { [seccion]: items.filter(i => i.id !== id) });
    t.set(GRUPOS, { grupos: [...grupos.filter(g => g.id !== id), { id, nombre: items[lugar].name, seccion: FUERA_DE_CARTA, salio: { seccion, lugar, item: items[lugar] } }] });
  });

export const volverAPoner = (id: string) =>
  runTransaction(db, async t => {
    const carta = (await t.get(CARTA)).data(), grupos = await gruposEn(t);
    const salio = grupos.find(g => g.id === id)?.salio;
    if (!salio) throw new Error('Ese producto no está entre los que salieron');
    const ahora = lista(carta, salio.seccion);
    if (!ahora.some(i => i.id === id)) t.update(CARTA, { [salio.seccion]: [...ahora.slice(0, salio.lugar), salio.item, ...ahora.slice(salio.lugar)] });
    t.set(GRUPOS, { grupos: grupos.filter(g => g.id !== id) });
  });
