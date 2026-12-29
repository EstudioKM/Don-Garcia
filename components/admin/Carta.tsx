import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, ImagePlus, Loader2, Pencil, Plus, Trash2, Undo2, X } from 'lucide-react';
import { enPesos, escucharCarta, Ficha, FUERA_DE_CARTA, guardarProducto, idDeProducto, Producto, sacarProducto, SECCIONES, seccionesDe, VINOS, vinosDe, volverAPoner } from '../../services/cartaRepository';
import { cambiarFotos, escucharFotos, escucharGrupos, Foto, Grupo, idDeFoto, leerFoto, subirFoto } from '../../services/fotosCarta';
import './carta.css';

type Vista = 'toda' | 'con' | 'falta' | 'vinos' | 'otras';
/** Una fila de la lista: un producto de la carta o un grupo de «Otras fotos». */
interface Fila { id: string; nombre: string; detalle?: string; producto?: Producto; salio?: boolean; busca: string }
interface Seccion { clave: string; nombre: string; filas: Fila[] }
interface Subida { id: string; plato: string; archivo: File; vista?: string; error?: string }
interface Aviso { texto: string; deshacer?: () => void }

const BORRADAS = 'fotos-borradas';
const SIN_PLATO = 'platos-que-ya-no-estan';
const llano = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const cuantas = (n: number) => (n === 1 ? '1 foto' : `${n} fotos`);
const deOrigen = (f: Foto) => (f.anio ? `Instagram ${f.anio}` : '');

const Carta: React.FC = () => {
  const [carta, setCarta] = useState<any>(null);
  const [fotos, setFotos] = useState<Foto[] | null>(null);
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [fallo, setFallo] = useState(false);
  const [vista, setVista] = useState<Vista>('toda');
  const [texto, setTexto] = useState('');
  const [abierta, setAbierta] = useState<string | null>(null);
  const [subidas, setSubidas] = useState<Subida[]>([]);
  const [encima, setEncima] = useState<string | null>(null); // la fila sobre la que están arrastrando fotos
  const [visor, setVisor] = useState<{ tira: string[]; foto: string } | null>(null);
  const [mover, setMover] = useState<string | null>(null);
  const [ficha, setFicha] = useState<{ producto?: Producto; seccion?: string } | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [demora, setDemora] = useState(false);
  const [sinRed, setSinRed] = useState(!navigator.onLine);
  const raiz = useRef<HTMLDivElement>(null);
  const elegirArchivos = useRef<HTMLInputElement>(null);
  const para = useRef(''); // el producto al que van las fotos que se están eligiendo
  const quedarse = useRef<{ id: string; y: number } | null>(null);
  const enCamino = useRef(0);
  const ultimoToque = useRef({ que: '', cuando: -1000 });

  useEffect(() => {
    const mal = () => setFallo(true);
    const soltar = [escucharCarta(c => { setCarta(c); setFallo(false); }, mal), escucharFotos(setFotos, mal), escucharGrupos(setGrupos)];
    const red = () => { setSinRed(!navigator.onLine); if (!navigator.onLine && enCamino.current) setDemora(true); };
    window.addEventListener('online', red);
    window.addEventListener('offline', red);
    return () => { soltar.forEach(s => s()); window.removeEventListener('online', red); window.removeEventListener('offline', red); };
  }, []);

  useEffect(() => {
    if (!aviso) return;
    const reloj = setTimeout(() => setAviso(null), 7000);
    return () => clearTimeout(reloj);
  }, [aviso]);

  const subiendo = subidas.some(s => !s.error);
  useEffect(() => {
    if (!subiendo && !demora) return;
    const frenar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', frenar);
    return () => window.removeEventListener('beforeunload', frenar);
  }, [subiendo, demora]);

  // ——— Qué hay en cada lugar ———
  const { delaCarta, vinos, otras, filas } = useMemo(() => {
    const fila = (p: Producto, seccion: string): Fila => ({ id: p.id, nombre: p.nombre, detalle: p.detalle.replace(/\.$/, ''), producto: p, busca: llano(`${p.nombre} ${p.detalle} ${seccion}`) });
    const armar = (s: { clave: string; nombre: string; productos: Producto[] }): Seccion => ({ clave: s.clave, nombre: s.nombre, filas: s.productos.map(p => fila(p, s.nombre)) });
    const delaCarta = carta ? seccionesDe(carta).map(armar) : [];
    const vinos = carta ? vinosDe(carta).map(armar) : [];
    const otras: Seccion[] = [];
    for (const g of grupos) {
      let s = otras.find(o => o.nombre === g.seccion);
      if (!s) otras.push((s = { clave: g.seccion, nombre: g.seccion, filas: [] }));
      s.filas.push({ id: g.id, nombre: g.nombre, salio: !!g.salio, busca: llano(`${g.nombre} ${g.seccion}`) });
    }
    otras.push({ clave: 'fuera', nombre: 'Guardadas', filas: [
      { id: SIN_PLATO, nombre: 'De platos que ya no están en la carta', busca: 'platos que ya no estan en la carta' },
      { id: BORRADAS, nombre: 'Fotos que borraste', detalle: 'Se pueden recuperar', busca: 'fotos que borraste borradas' },
    ] });
    return { delaCarta, vinos, otras, filas: new Map([...otras, ...delaCarta, ...vinos].flatMap(s => s.filas).map(f => [f.id, f])) };
  }, [carta, grupos]);

  const lugarDe = (f: Foto) => (f.estado === 'borrada' ? BORRADAS : filas.has(f.plato) ? f.plato : SIN_PLATO);
  const porFila = useMemo(() => {
    const mapa = new Map<string, Foto[]>();
    for (const f of fotos || []) mapa.set(lugarDe(f), [...(mapa.get(lugarDe(f)) || []), f]);
    return mapa;
  }, [fotos, filas]);
  const fotosDe = (id: string) => porFila.get(id) || [];
  const foto = (id: string) => fotos?.find(f => f.id === id);
  const nombreDe = (plato: string) => filas.get(plato)?.nombre || filas.get(SIN_PLATO)!.nombre;
  const dudosa = (f: Foto) => !!f.duda && !!filas.get(f.plato)?.producto;

  const paraFoto = delaCarta.flatMap(s => s.filas).filter(f => f.producto!.llevaFoto);
  const conFoto = paraFoto.filter(f => fotosDe(f.id).length).length;
  const numeros: Partial<Record<Vista, number>> = { con: conFoto, falta: paraFoto.length - conFoto, vinos: vinos.reduce((n, s) => n + s.filas.length, 0) };

  const palabras = llano(texto).split(/\s+/).filter(Boolean);
  const seVe = (f: Fila, v: Vista) => {
    if (!palabras.every(p => f.busca.includes(p))) return false;
    const n = fotosDe(f.id).length;
    if (v === 'otras') return n > 0 || !!f.salio;
    if (v === 'toda' || v === 'vinos') return true;
    if (f.id === abierta || subidas.some(s => s.plato === f.id)) return true; // no se va de la vista mientras se trabaja en ella
    return f.producto!.llevaFoto && (v === 'con') === n > 0;
  };
  // Al buscar en toda la carta aparecen también los vinos; sin buscar, tienen su solapa.
  const seccionesEn = (v: Vista) => (v === 'otras' ? otras : v === 'vinos' ? vinos : v === 'toda' && palabras.length ? [...delaCarta, ...vinos] : delaCarta).map(s => ({ ...s, todas: s.filas, filas: s.filas.filter(f => seVe(f, v)) })).filter(s => s.filas.length);
  const seVen = seccionesEn(vista);
  const cuenta = (s: { todas: Fila[] }) => {
    if (vista === 'otras') return cuantas(s.todas.reduce((n, f) => n + fotosDe(f.id).length, 0));
    const lleva = s.todas.filter(f => f.producto!.llevaFoto), con = lleva.filter(f => fotosDe(f.id).length).length, no = lleva.length - con;
    if (!lleva.length) return '';
    return vista === 'falta' ? (no === 1 ? 'falta 1' : no ? `faltan ${no}` : 'completa') : `${con} de ${lleva.length} con foto`;
  };

  // ——— Guardar ———
  const anotar = async (trabajo: Promise<unknown>) => {
    enCamino.current++;
    const reloj = setTimeout(() => setDemora(true), navigator.onLine ? 6000 : 0); // el cartel queda hasta que esté guardado
    try { await trabajo; } catch { setAviso({ texto: 'No se pudo guardar. Probá de nuevo.' }); }
    clearTimeout(reloj);
    if (!--enCamino.current) setDemora(false);
  };
  const cambiar = (cambios: Record<string, Partial<Foto>>, texto?: string) => {
    const antes: Record<string, Partial<Foto>> = {};
    for (const id in cambios) antes[id] = Object.fromEntries(Object.keys(cambios[id]).map(k => [k, (foto(id) as any)[k] ?? null]));
    anotar(cambiarFotos(cambios));
    if (texto) setAviso({ texto, deshacer: () => cambiar(antes) });
  };
  // Un doble clic no puede borrar también la foto que ocupa el lugar.
  const apurado = (que = 'borrar') => { const u = ultimoToque.current, cuando = performance.now(); if (u.que === que && cuando - u.cuando < 350) return true; ultimoToque.current = { que, cuando }; return false; };
  const elegir = (f: Foto) => cambiar({ [f.id]: { estado: f.estado === 'elegida' ? null : 'elegida' } });
  const borrar = (f: Foto) => cambiar({ [f.id]: { estado: 'borrada', era: f.estado === 'elegida' ? 'elegida' : null } }, 'Foto borrada');
  const recuperar = (f: Foto) => cambiar({ [f.id]: { estado: f.era || null, era: null } }, `Volvió a «${nombreDe(f.plato)}»`);
  const llevarA = (id: string, plato: string) => { setMover(null); cambiar({ [id]: { plato, duda: false } }, `Ahora está en «${nombreDe(plato)}»`); };
  const borrarOtras = (id: string) => {
    const fs = fotosDe(id).filter(f => !f.estado);
    cambiar(Object.fromEntries(fs.map(f => [f.id, { estado: 'borrada', era: null }])), fs.length === 1 ? 'Foto borrada' : `${fs.length} fotos borradas`);
  };

  // ——— Subir ———
  const subirUna = async (s: Subida) => {
    const poner = (cambio: Partial<Subida>) => setSubidas(todas => todas.map(x => (x.id === s.id ? { ...x, ...cambio } : x)));
    let img: HTMLImageElement;
    try {
      img = await leerFoto(s.archivo);
    } catch {
      return poner({ error: `No se puede abrir «${s.archivo.name}». Guardala como JPG y subila de nuevo.` });
    }
    // La vista chica sale de la foto ya abierta: así también se ve la del iPhone.
    const muestra = document.createElement('canvas'), escala = 540 / img.naturalHeight;
    muestra.height = 540; muestra.width = Math.round(img.naturalWidth * escala);
    muestra.getContext('2d')!.drawImage(img, 0, 0, muestra.width, 540);
    poner({ vista: muestra.toDataURL('image/jpeg', 0.7) });
    try {
      await subirFoto(img, s.plato, s.id);
      setSubidas(todas => todas.filter(x => x.id !== s.id));
      return true;
    } catch {
      poner({ error: 'No se subió.' });
    }
  };
  const subir = async (archivos: File[], plato: string) => {
    const fotosNuevas = archivos.filter(a => a.type.startsWith('image/') || /\.(jpe?g|png|webp|hei[cf]|avif)$/i.test(a.name));
    if (!fotosNuevas.length) { if (archivos.length) setAviso({ texto: 'Eso no es una foto. Subí JPG, PNG o fotos del celular.' }); return; }
    const nuevas = fotosNuevas.map(archivo => ({ id: idDeFoto(), plato, archivo }));
    setSubidas(todas => [...nuevas, ...todas]);
    if (abierta !== plato) abrir(plato, true);
    const listas: string[] = [], cola = [...nuevas];
    await Promise.all([0, 1].map(async () => { for (let s = cola.shift(); s; s = cola.shift()) if (await subirUna(s)) listas.push(s.id); }));
    if (listas.length) setAviso({ texto: `${listas.length === 1 ? 'Foto subida' : `${listas.length} fotos subidas`} a «${nombreDe(plato)}»`, deshacer: () => anotar(cambiarFotos(Object.fromEntries(listas.map(id => [id, { estado: 'borrada' as const, era: null }])))) });
  };
  const pedirFotos = (plato: string) => { para.current = plato; elegirArchivos.current!.click(); };
  const reintentar = (s: Subida) => { setSubidas(todas => todas.map(x => (x.id === s.id ? { ...x, error: undefined } : x))); subirUna(s); };
  const soltarEn = (id: string) => ({
    onDragOver: (e: React.DragEvent) => { if (!e.dataTransfer.types.includes('Files')) return; e.preventDefault(); setEncima(id); },
    onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setEncima(null); },
    onDrop: (e: React.DragEvent) => { e.preventDefault(); setEncima(null); subir([...e.dataTransfer.files], id); },
  });

  // ——— Abrir una fila: la que tocaron no se mueve de lugar aunque arriba se cierre otra ———
  const elemento = (id: string) => raiz.current?.querySelector<HTMLElement>(`[data-fila="${CSS.escape(id)}"]`);
  const abrir = (id: string, dejarAbierta = false) => {
    const el = elemento(id);
    if (el) quedarse.current = { id, y: el.getBoundingClientRect().top };
    setAbierta(a => (a === id && !dejarAbierta ? null : id));
  };
  React.useLayoutEffect(() => {
    const q = quedarse.current, el = q && elemento(q.id);
    quedarse.current = null;
    if (!q || !el) return;
    const caja = desplazable(raiz.current!);
    const tope = caja.getBoundingClientRect().top + (parseFloat(getComputedStyle(raiz.current!).getPropertyValue('--tope')) || 0);
    caja.scrollBy({ top: el.getBoundingClientRect().top - Math.max(q.y, tope), behavior: 'instant' });
  }, [abierta]);
  const irArriba = () => desplazable(raiz.current!).scrollTo({ top: 0, behavior: 'instant' });
  const verVista = (v: Vista, conservar = false) => { setVista(v); if (!conservar) setTexto(''); setAbierta(null); setAviso(null); irArriba(); };

  // ——— Ficha del producto ———
  const guardarFicha = async (id: string, datos: Partial<Ficha>, producto?: Producto) => {
    if (Object.keys(datos).length) await guardarProducto(id, datos, !producto);
    setFicha(null);
    const nombre = datos.nombre?.trim() || producto?.nombre;
    setAviso({ texto: producto ? `Guardado: «${nombre}»` : `«${nombre}» ya está en la carta` });
    if (!producto) {
      setTexto('');
      setVista(datos.destino!.startsWith(VINOS) ? 'vinos' : 'toda');
      setAbierta(id);
      setTimeout(() => elemento(id)?.scrollIntoView({ block: 'center', behavior: 'instant' }), 60);
    }
  };
  const sacar = async (producto: Producto) => {
    await sacarProducto(producto.seccion, producto.id);
    setFicha(null);
    setAbierta(null);
    setAviso({ texto: `«${producto.nombre}» salió de la carta. Quedó en «Otras fotos»`, deshacer: () => anotar(volverAPoner(producto.id)) });
  };

  if (fallo) return <div className="carta" ref={raiz}><p className="vacio"><strong>No se pudo cargar la carta</strong>Revisá la conexión y volvé a abrir el panel.</p></div>;
  if (!carta || !fotos) return <div className="carta" ref={raiz}><p className="vacio"><Loader2 className="gira" aria-hidden /> Cargando la carta</p></div>;

  const tarjeta = (f: Foto) => (
    <div key={f.id} data-foto={f.id} className={`foto ${f.estado || ''}`} style={{ width: Math.max(200, Math.min(480, Math.round((f.w / f.h) * 270))) }}>
      <button className="ver" aria-label={`Ver en grande: ${nombreDe(f.plato)}`} onClick={() => setVisor({ tira: fotosDe(lugarDe(f)).map(x => x.id), foto: f.id })}>
        <img src={f.mini} alt="" loading="lazy" />
        {deOrigen(f) && <span>{deOrigen(f)}</span>}
        {f.estado === 'borrada' ? <span className="duda">{nombreDe(f.plato)}</span> : dudosa(f) && <span className="duda">¿Es este plato?</span>}
      </button>
      <div className="botones">
        {f.estado === 'borrada' ? <button className="elegir" onClick={() => !apurado() && recuperar(f)}>Recuperar</button> : <>
          <button className="elegir" aria-pressed={f.estado === 'elegida'} onClick={() => !apurado(f.id) && elegir(f)}>{f.estado === 'elegida' ? <><Check size={17} /> Elegida</> : 'Elegir'}</button>
          <button className="pasar" title="Mover a otro plato" onClick={() => setMover(f.id)}>Mover</button>
          <button className="borrar" aria-label="Borrar esta foto" title="Borrar" onClick={() => !apurado() && borrar(f)}><Trash2 size={18} /></button>
        </>}
      </div>
    </div>
  );

  const enSubida = (s: Subida) => (
    <div key={s.id} className={`foto subida ${s.error ? 'mal' : ''}`}>
      <div className="ver">
        {s.vista && <img src={s.vista} alt="" />}
        <p role="status">{s.error || <><Loader2 className="gira" size={20} aria-hidden /> Subiendo</>}</p>
      </div>
      {s.error && <div className="botones">
        {s.vista && <button className="elegir" onClick={() => reintentar(s)}>Reintentar</button>}
        <button className="pasar" onClick={() => setSubidas(todas => todas.filter(x => x.id !== s.id))}>Quitar</button>
      </div>}
    </div>
  );

  const unaFila = (f: Fila) => {
    const p = f.producto, fs = fotosDe(f.id), elegidas = fs.filter(x => x.estado === 'elegida'), suben = subidas.filter(s => s.plato === f.id && !fs.some(x => x.id === s.id));
    const ab = abierta === f.id, sobran = fs.length - elegidas.length, puedeSubir = !!p;
    return (
      <div key={f.id} data-fila={f.id} className={`plato${ab ? ' abierto' : ''}${encima === f.id ? ' encima' : ''}`} {...(puedeSubir ? soltarEn(f.id) : {})}>
        <div className="fila">
          <button className="nombre" aria-expanded={ab} onClick={() => abrir(f.id)}>{f.nombre}{f.detalle && <small>{f.detalle}</small>}</button>
          <span className="precio">{p?.precio}</span>
          {fs.length ? <>
            <span className="tira">{[...elegidas, ...fs.filter(x => x.estado !== 'elegida')].slice(0, 8).map(x => <img key={x.id} loading="lazy" src={x.mini} alt="" className={x.estado === 'elegida' ? 'si' : ''} />)}</span>
            <span className="cuantas">{cuantas(fs.length)}{p && (elegidas.length ? <em>{elegidas.length === 1 ? '1 elegida' : `${elegidas.length} elegidas`}</em> : fs.every(dudosa) && <em>a confirmar</em>)}</span>
          </> : p?.llevaFoto && !ab && !suben.length && <>
            {vista !== 'falta' && vista !== 'vinos' ? <span className="falta">Falta foto</span> : <span className="tira" />}
            <button className="sube" onClick={() => pedirFotos(f.id)}><ImagePlus size={18} aria-hidden /> Subir<span className="solo-lector"> foto de {f.nombre}</span></button>
          </>}
          <ChevronDown className="punta" size={22} aria-hidden />
        </div>
        {ab && <>
          <div className="fotos">
            {puedeSubir && <button className="agregar" onClick={() => pedirFotos(f.id)}><ImagePlus size={26} aria-hidden /> <b>Subir fotos</b><small>o arrastralas hasta acá</small></button>}
            {suben.map(enSubida)}
            {fs.map(tarjeta)}
          </div>
          {p && <div className="acciones">
            <button onClick={() => setFicha({ producto: p })}><Pencil size={16} aria-hidden /> Editar nombre y precio</button>
            {elegidas.length > 0 && sobran > 0 && <button onClick={() => !apurado() && borrarOtras(f.id)}>{sobran === 1 ? 'Borrar la otra foto' : `Borrar las otras ${sobran} fotos`}</button>}
            {fs.length > 0 && !elegidas.length && <p>Elegí las mejores: son las que usamos para la web y las redes.</p>}
          </div>}
          {f.salio && <div className="acciones"><button onClick={() => { setAbierta(null); anotar(volverAPoner(f.id)); setAviso({ texto: `«${f.nombre}» volvió a la carta` }); }}><Undo2 size={16} aria-hidden /> Volver a ponerlo en la carta</button></div>}
        </>}
      </div>
    );
  };

  const enOtraVista = !seVen.length && (['toda', 'vinos', 'otras'] as Vista[]).find(v => v !== vista && seccionesEn(v).length);
  const NOMBRES: Record<Vista, string> = { toda: 'Toda la carta', con: 'Con foto', falta: 'Falta foto', vinos: 'Vinos', otras: 'Otras fotos' };
  const CORTOS: Record<Vista, string> = { toda: 'Toda', con: 'Con foto', falta: 'Falta', vinos: 'Vinos', otras: 'Otras' };
  const elAviso = <div className={`aviso${aviso ? ' on' : ''}`} role="status"><span>{aviso?.texto}</span>{aviso?.deshacer && <button onClick={() => { const d = aviso.deshacer!; setAviso(null); d(); }}>Deshacer</button>}</div>;

  return (
    <div className="carta" ref={raiz}>
      <div className="barra">
        <nav className="vistas" aria-label="Qué ver">
          {(Object.keys(NOMBRES) as Vista[]).map(v => <button key={v} aria-pressed={v === vista} onClick={() => verVista(v)}><span className="largo">{NOMBRES[v]}</span><span className="corto">{CORTOS[v]}</span>{numeros[v] !== undefined && <b>{numeros[v]}</b>}</button>)}
        </nav>
        <input type="search" placeholder={vista === 'vinos' ? 'Buscar un vino' : 'Buscar un plato'} aria-label="Buscar" value={texto} onChange={e => { setTexto(e.target.value); setAbierta(null); irArriba(); }} />
        <button className="nuevo" onClick={() => setFicha({ seccion: vista === 'vinos' ? vinos[0]?.clave : undefined })}><Plus size={18} aria-hidden /> Agregar<span className="largo"> producto</span></button>
      </div>
      {(demora || sinRed) && <p className="caido" role="alert">Sin conexión. Las fotos y lo que marcaste se guardan cuando vuelva: no cierres esta página.</p>}

      <div className={`lista v-${vista}`}>
        {seVen.map(s => <section key={s.clave}><h2>{s.nombre}<small>{cuenta(s)}</small></h2>{s.filas.map(unaFila)}</section>)}
        {vista === 'toda' && !palabras.length && <button className="ver-vinos" onClick={() => verVista('vinos')}>Ver los {numeros.vinos} vinos</button>}
        {!seVen.length && <div className="vacio"><strong>{texto ? 'No hay nada con ese nombre acá' : vista === 'falta' ? 'Todos los platos tienen foto' : 'Acá no hay nada'}</strong>
          {enOtraVista && <button onClick={() => verVista(enOtraVista, true)}>Verlo en «{NOMBRES[enOtraVista]}»</button>}</div>}
      </div>

      <input ref={elegirArchivos} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={e => { subir([...e.target.files!], para.current); e.target.value = ''; }} />
      {!visor && elAviso}
      {visor && foto(visor.foto) && <Visor
        foto={foto(visor.foto)!} tira={visor.tira} titulo={nombreDe(foto(visor.foto)!.plato)} dudosa={dudosa(foto(visor.foto)!)} tapado={!!mover} fotos={fotos}
        mostrar={id => setVisor({ ...visor, foto: id })}
        cerrar={() => { const id = visor.foto; setVisor(null); requestAnimationFrame(() => raiz.current?.querySelector<HTMLElement>(`[data-foto="${id}"] .ver`)?.focus()); }}
        elegir={f => !apurado(f.id) && (f.estado === 'borrada' ? recuperar(f) : elegir(f))}
        confirmar={f => cambiar({ [f.id]: { duda: false } }, `Listo, es «${nombreDe(f.plato)}»`)}
        mover={f => setMover(f.id)}
        borrar={(f, vecina) => { if (apurado()) return; borrar(f); setVisor(vecina ? { tira: visor.tira.filter(x => x !== f.id), foto: vecina } : null); }}
      >{elAviso}</Visor>}
      {mover && foto(mover) && <Donde foto={foto(mover)!} secciones={[...delaCarta, ...otras.slice(0, -1).filter(s => s.nombre !== FUERA_DE_CARTA), ...vinos]} fotosDe={fotosDe} elegir={plato => llevarA(mover, plato)} cerrar={() => setMover(null)} />}
      {ficha && <FichaProducto producto={ficha.producto} seccion={ficha.seccion} cepas={vinos} guardar={guardarFicha} sacar={sacar} cerrar={() => setFicha(null)} />}
    </div>
  );
};

/** El panel tiene su propia zona que se desplaza; se busca hacia arriba. */
const desplazable = (el: HTMLElement): HTMLElement => {
  for (let p = el.parentElement; p; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) return p;
  return document.documentElement;
};

const useVentana = () => {
  const ventana = useRef<HTMLDialogElement>(null);
  React.useLayoutEffect(() => {
    const v = ventana.current!;
    v.showModal();
    return () => v.close(); // al cerrarla, el teclado vuelve a donde estaba
  }, []);
  return ventana;
};

interface VisorProps {
  foto: Foto; fotos: Foto[]; tira: string[]; titulo: string; dudosa: boolean; tapado: boolean; children: React.ReactNode;
  mostrar: (id: string) => void; cerrar: () => void; elegir: (f: Foto) => void; confirmar: (f: Foto) => void; mover: (f: Foto) => void; borrar: (f: Foto, vecina?: string) => void;
}
const Visor: React.FC<VisorProps> = ({ foto, fotos, tira, titulo, dudosa, tapado, children, mostrar, cerrar, elegir, confirmar, mover, borrar }) => {
  const ventana = useVentana();
  const toque = useRef<number | null>(null);
  const lugar = tira.indexOf(foto.id), antes = tira[lugar - 1], sigue = tira[lugar + 1], borrada = foto.estado === 'borrada';
  useEffect(() => { for (const id of [antes, sigue]) { const f = fotos.find(x => x.id === id); if (f) new Image().src = f.url; } }, [foto.id]);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (tapado) return;
      if (e.key === 'ArrowLeft' && antes) mostrar(antes);
      else if (e.key === 'ArrowRight' && sigue) mostrar(sigue);
      else if ((e.key === 'Delete' || e.key === 'Backspace') && !e.repeat && !borrada) borrar(foto, sigue || antes);
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });
  return (
    <dialog ref={ventana} className="visor" aria-label="Foto en grande" onClose={e => !e.currentTarget.open && cerrar()}>
      <div className="gran">
        <div className="lienzo" onTouchStart={e => { toque.current = e.touches.length === 1 ? e.touches[0].clientX : null; }}
          onTouchEnd={e => { if (toque.current === null) return; const d = e.changedTouches[0].clientX - toque.current; const id = d < -50 ? sigue : d > 50 ? antes : undefined; if (id) mostrar(id); }}>
          <img key={foto.id} src={foto.url} alt={titulo} style={{ backgroundImage: `url("${foto.mini}")` }} />
          {antes && <button className="flecha antes" aria-label="Foto anterior" onClick={() => mostrar(antes)}><ChevronLeft size={24} /></button>}
          {sigue && <button className="flecha sigue" aria-label="Foto siguiente" onClick={() => mostrar(sigue)}><ChevronRight size={24} /></button>}
          <button className="cerrar" aria-label="Cerrar" onClick={() => ventana.current!.close()}><X size={22} /></button>
        </div>
        <div className="pie">
          <div className="que"><b>{titulo}</b><span>{lugar + 1} de {tira.length}{deOrigen(foto) && `, ${deOrigen(foto)}`}{dudosa && '. ¿Es este plato?'}</span></div>
          {dudosa && <button className="si-es" onClick={() => confirmar(foto)}>Sí, es este</button>}
          {!borrada && <>
            <button onClick={() => mover(foto)}>Mover a otro plato</button>
            <button onClick={() => borrar(foto, sigue || antes)}><Trash2 size={18} /> Borrar</button>
          </>}
          <button className={`elegir${foto.estado === 'elegida' ? ' si' : ''}`} onClick={() => elegir(foto)}>{borrada ? 'Recuperar' : foto.estado === 'elegida' ? <><Check size={18} /> Elegida</> : 'Elegir'}</button>
        </div>
      </div>
      {children}
    </dialog>
  );
};

const Donde: React.FC<{ foto: Foto; secciones: Seccion[]; fotosDe: (id: string) => Foto[]; elegir: (plato: string) => void; cerrar: () => void }> = ({ foto, secciones, fotosDe, elegir, cerrar }) => {
  const ventana = useVentana();
  const [texto, setTexto] = useState('');
  const palabras = llano(texto).split(/\s+/).filter(Boolean);
  // Los vinos son 348: aparecen recién al buscar.
  const hay = secciones.filter(s => palabras.length || !s.clave.startsWith(VINOS))
    .map(s => ({ ...s, filas: s.filas.filter(f => f.id !== foto.plato && (!f.producto || f.producto.llevaFoto) && palabras.every(p => f.busca.includes(p))) })).filter(s => s.filas.length);
  const primera = palabras.length ? hay[0]?.filas[0].id : undefined;
  return (
    <dialog ref={ventana} className="ventana donde" aria-label="A qué plato va la foto" onClose={e => !e.currentTarget.open && cerrar()} onClick={e => e.target === e.currentTarget && ventana.current!.close()}>
      <form onSubmit={e => { e.preventDefault(); if (primera) elegir(primera); }}>
        <img src={foto.mini} alt="Foto que estás moviendo" />
        <input type="search" placeholder="¿A qué plato va?" aria-label="¿A qué plato va?" autoComplete="off" autoFocus value={texto} onChange={e => setTexto(e.target.value)} />
        <button type="button" onClick={() => ventana.current!.close()}>Cancelar</button>
      </form>
      <div className="opciones">
        {hay.map(s => <React.Fragment key={s.clave}><h3>{s.nombre}</h3>{s.filas.map(f => { const n = fotosDe(f.id).length; return <button key={f.id} className={f.id === primera ? 'primera' : ''} onClick={() => elegir(f.id)}><span>{f.nombre}</span><small>{n ? cuantas(n) : 'falta foto'}</small></button>; })}</React.Fragment>)}
        {!hay.length && <p>Ningún plato con ese nombre</p>}
      </div>
    </dialog>
  );
};

const FichaProducto: React.FC<{ producto?: Producto; seccion?: string; cepas: Seccion[]; guardar: (id: string, f: Partial<Ficha>, p?: Producto) => Promise<void>; sacar: (p: Producto) => Promise<void>; cerrar: () => void }> = ({ producto, seccion, cepas, guardar, sacar, cerrar }) => {
  const ventana = useVentana();
  const [alAbrir] = useState<Ficha>({
    nombre: producto?.nombre || '', detalle: producto?.detalle || '', precio: producto?.precio || '',
    destino: producto ? (producto.cepa ? `${producto.seccion}|${producto.cepa}` : producto.seccion) : seccion || '',
  });
  const [f, setF] = useState(alAbrir);
  const [id] = useState(() => producto?.id || idDeProducto()); // uno solo por ficha: si se reintenta, no se carga dos veces
  const [seguro, setSeguro] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const hacer = async (trabajo: () => Promise<void>) => {
    setOcupado(true); setError('');
    try { await trabajo(); } catch { setError('No se guardó. Revisá la conexión y probá de nuevo.'); setOcupado(false); }
  };
  const guardarla = () => {
    const tocados: Partial<Ficha> = Object.fromEntries(Object.entries(f).filter(([k, v]) => !producto || v !== alAbrir[k as keyof Ficha]));
    if (tocados.precio !== undefined && !enPesos(tocados.precio)) return setError('En el precio va un solo número, sin centavos. Por ejemplo, 12500.');
    hacer(() => guardar(id, tocados, producto));
  };
  const campo = (k: keyof Ficha) => ({ value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value }) });
  const vino = f.destino.startsWith(VINOS);
  const conocida = !f.destino || vino || SECCIONES.some(s => s[0] === f.destino);
  return (
    <dialog ref={ventana} className="ventana ficha" aria-label={producto ? 'Editar producto' : 'Agregar producto'} onClose={e => !e.currentTarget.open && cerrar()}>
      <form onSubmit={e => { e.preventDefault(); guardarla(); }}>
        <h3>{producto ? 'Editar producto' : 'Agregar producto'}</h3>
        <label>Nombre<input required autoFocus={!producto} maxLength={120} {...campo('nombre')} /></label>
        <label>{vino ? 'Bodega y zona' : 'Detalle'}<textarea rows={2} maxLength={400} placeholder={vino ? 'Weinert · Luján de Cuyo' : 'Con papas noisette, 350 g'} {...campo('detalle')} /></label>
        <div className="par">
          <label>Precio<input placeholder="$0" inputMode="numeric" {...campo('precio')} onBlur={() => setF({ ...f, precio: enPesos(f.precio) || f.precio })} /></label>
          <label>Sección<select required {...campo('destino')}>
            {!f.destino && <option value="" disabled>Elegir</option>}
            {!conocida && <option value={f.destino}>{f.destino.replace(/_/g, ' ')}</option>}
            {SECCIONES.map(([clave, nombre]) => <option key={clave} value={clave}>{nombre}</option>)}
            <optgroup label="Vinos">{cepas.map(c => <option key={c.clave} value={c.clave}>{c.nombre}</option>)}</optgroup>
          </select></label>
        </div>
        <p className={error ? 'mal' : ''} role={error ? 'alert' : undefined}>{error || 'La web muestra esta misma carta: el cambio se ve ahí al guardar.'}</p>
        <div className="pie-ficha">
          {producto && <button type="button" className="sacar" disabled={ocupado} onClick={() => (seguro ? hacer(() => sacar(producto)) : setSeguro(true))}>{seguro ? 'Sí, sacarlo' : 'Sacar de la carta'}</button>}
          <button type="button" onClick={() => ventana.current!.close()}>Cancelar</button>
          <button className="guardar" disabled={ocupado}>{ocupado ? 'Guardando' : 'Guardar'}</button>
        </div>
      </form>
    </dialog>
  );
};

export default Carta;
