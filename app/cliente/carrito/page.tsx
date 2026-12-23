'use client';
import { useState, useEffect } from 'react';
import { TIPOS_EVENTUAL } from '@/lib/tiposEventual';
import { useCarrito } from '@/lib/carrito';
import { formatMoney } from '@/lib/utils';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type { ResultadoCalculo } from '@/lib/types';

function Sugerencias({ lista }: { lista?: any[] }) {
  if (!lista || lista.length === 0) return null;
  const n = (x: number) => Number(x.toFixed(2)).toString();
  return (
    <div className="mt-3 space-y-1">
      {lista.map((s, i) => (
        <div key={i} className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded px-2 py-1.5">
          Sumá <b>{n(s.faltan)}</b> más de <b>{s.grupo}</b> y llevás <b>{n(s.dto_siguiente)}% de descuento</b> por cantidad
          {s.dto_actual > 0 ? ` (hoy ${n(s.dto_actual)}%)` : ''}.
        </div>
      ))}
    </div>
  );
}

function Resumen({ m, bruto, calc, color }: { m: 'ARS' | 'USD'; bruto: number; calc?: ResultadoCalculo; color: string }) {
  const tono = color === 'green' ? 'text-green-700' : 'text-blue-700';
  if (!calc) return <div className={`mt-4 pt-3 border-t font-semibold text-right ${tono}`}>Subtotal {m}: {formatMoney(bruto, m)}</div>;
  const dtoCant = Math.max(0, bruto - calc.subtotal_neto_bruto);
  const pct = Number(calc.descuento_cliente_pct ?? 0);
  return (
    <div className={`mt-4 pt-3 border-t text-sm space-y-0.5 text-right ${tono}`}>
      <div>Subtotal lista: {formatMoney(bruto, m)}</div>
      {dtoCant > 0.004 && <div>Descuento por cantidad: -{formatMoney(dtoCant, m)}</div>}
      {calc.descuento_cliente_monto > 0 && <div>Descuento base ({Number(pct.toFixed(2))}%): -{formatMoney(calc.descuento_cliente_monto, m)}</div>}
      <div className="font-semibold">Neto: {formatMoney(calc.subtotal_neto_final, m)}</div>
      <div className="text-xs text-slate-500">IVA: {formatMoney(calc.iva_monto, m)}</div>
      <div className="font-semibold">Total {m}: {formatMoney(calc.total, m)}</div>
    </div>
  );
}

export default function CarritoPage() {
  const { items, actualizarCantidad, quitar, limpiar, totalItems } = useCarrito();
  const supabase = createClient();
  const router = useRouter();
  
  const [loading, setLoading] = useState(false);
  const [cotizando, setCotizando] = useState(false);
  
  // Estados para el modal de cotización
  const [clientes, setClientes] = useState<any[]>([]);
  const [modalCotizar, setModalCotizar] = useState(false);
  const [clienteSeleccionado, setClienteSeleccionado] = useState<string>('');
  const [modo, setModo] = useState<'existente' | 'eventual' | 'cartera'>('existente');
  // Cartera de clientes (fichas): vendedores de Hydrom y staff
  const [cuentas, setCuentas] = useState<any[]>([]);
  const [cuentaId, setCuentaId] = useState('');
  const [buscaCuenta, setBuscaCuenta] = useState('');
  const [cuentaPreelegida, setCuentaPreelegida] = useState<string | null>(null);
  const [eventual, setEventual] = useState({ nombre: '', contacto: '', descuento_pct: 0, tipo: 'final' });
  const [perfil, setPerfil] = useState<any>(null);
  // Vendedores de Hydrom: pueden cargar el pedido a nombre de un cliente o de un eventual (va al backoffice)
  const [puedeCargar, setPuedeCargar] = useState(false);
  const esStaffUi = perfil?.rol === 'admin' || perfil?.rol === 'supervisor';
  useEffect(() => {
    if (puedeCargar) setEventual(e => ({ ...e, tipo: 'final', descuento_pct: 5 }));
  }, [puedeCargar]);
  const [accionModal, setAccionModal] = useState<'cotizacion' | 'pedido'>('cotizacion');

  const itemsArs = items.filter(i => i.moneda === 'ARS');
  const itemsUsd = items.filter(i => i.moneda === 'USD');

  const totalArs = itemsArs.reduce((acc, i) => acc + (i.precio_neto * i.cantidad), 0);
  const totalUsd = itemsUsd.reduce((acc, i) => acc + (i.precio_neto * i.cantidad), 0);

  useEffect(() => {
    const checkPerfil = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: p } = await supabase.from('profiles').select('rol').eq('id', user.id).single();
        setPerfil(p);
        
        if (p?.rol === 'vendedor' || p?.rol === 'distribuidor' || p?.rol === 'admin' || p?.rol === 'supervisor') {
          const r = await fetch('/api/mis-clientes');
          if (r.ok) {
            const j = await r.json();
            setClientes(j.clientes ?? []);
            setPuedeCargar(j.puedeCargarPedidos === true);
            if (j.puedeCargarPedidos === true) {
              const rc = await fetch('/api/cartera');
              if (rc.ok) {
                const lista = ((await rc.json()).cuentas ?? []).filter((c: any) => c.activo);
                setCuentas(lista);
                // Viene de "Cotizar / pedido" en la ficha de un cliente: queda elegido en la opción Cartera
                let pre: string | null = null;
                try { pre = localStorage.getItem('carteraCuentaId'); } catch {}
                if (pre && lista.some((c: any) => c.id === pre)) setCuentaPreelegida(pre);
              }
            }
          }
        }
      }
    };
    checkPerfil();
  }, [supabase]);

  // Descuentos en vivo según para quién se prepara el documento:
  //  - pedido a Hydrom: los descuentos del propio usuario
  //  - cotizando (modal abierto): solo los del cliente elegido, o el descuento escrito a mano del eventual
  //    (mientras no haya elegido a nadie no se muestra ningún descuento)
  const [calculos, setCalculos] = useState<Record<string, ResultadoCalculo>>({});
  const [sugerencias, setSugerencias] = useState<Record<string, any[]>>({});
  const cuentaElegida = cuentas.find(c => c.id === cuentaId);
  const cuentaConUsuario = !!cuentaElegida?.usuarios?.some((u: any) => u.activo);
  const destino: Record<string, any> | 'ninguno' = !modalCotizar ? {}
    : modo === 'existente' ? (clienteSeleccionado ? { cliente_id: clienteSeleccionado } : 'ninguno')
    : modo === 'cartera' ? (!cuentaElegida ? 'ninguno'
      : cuentaConUsuario ? { cuenta_id: cuentaId }
      : { cuenta_id: cuentaId, eventual_pct: Number(eventual.descuento_pct) || 0, eventual_hydrom: true })
    : { eventual_pct: Number(eventual.descuento_pct) || 0, ...(puedeCargar ? { eventual_hydrom: true } : {}) };
  const destinoKey = JSON.stringify(destino);
  useEffect(() => {
    if (items.length === 0 || destino === 'ninguno') { setCalculos({}); setSugerencias({}); return; }
    const t = setTimeout(async () => {
      try {
        const r = await fetch('/api/pedidos/preview', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: items.map(i => ({ producto_id: i.producto_id, cantidad: i.cantidad })), ...destino }),
        });
        if (!r.ok) { setCalculos({}); setSugerencias({}); return; }
        const j = await r.json();
        setCalculos(j.calculos ?? {});
        setSugerencias(j.sugerencias ?? {});
      } catch { setCalculos({}); setSugerencias({}); }
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, destinoKey]);
  const dtoLinea = (m: 'ARS' | 'USD', id: string) =>
    calculos[m]?.items.find(x => x.producto_id === id);

  async function confirmarPedido() {
    if (items.length === 0) return;
    setLoading(true);
    try {
      const res = await fetch('/api/pedidos', { 
        method: 'POST', 
        headers: { 'Content-Type': 'application/json' }, 
        body: JSON.stringify({ items, tipo_documento: 'pedido' }) 
      });
      const json = await res.json();
      if (!res.ok) { alert('Error al generar el pedido: ' + json.error); setLoading(false); return; }
      
      limpiar();
      if (json.pedidos.length === 1) {
        window.location.href = json.pedidos[0].link;
      } else {
        alert('Se generaron dos pedidos separados. Se abrirán los WhatsApps.');
        json.pedidos.forEach((p: any, index: number) => setTimeout(() => window.open(p.link, '_blank'), index * 1000));
        router.push('/cliente/mis-pedidos');
      }
    } catch (e) { alert('Error de conexión'); setLoading(false); }
  }

  const modoInicial = () => puedeCargar && cuentas.length > 0 ? 'cartera' : clientes.length === 0 ? 'eventual' : 'existente';

  function elegirCuenta(id: string) {
    setCuentaId(id);
    const c = cuentas.find(x => x.id === id);
    const tipo = TIPOS_EVENTUAL.find(t => t.id === c?.tipo_eventual) ?? TIPOS_EVENTUAL[0];
    const pct = c?.tipo_eventual && c?.descuento_pct != null ? Number(c.descuento_pct) : tipo.pcts[0];
    setEventual(e => ({ ...e, tipo: tipo.id, descuento_pct: pct, contacto: '' }));
  }

  useEffect(() => { if (cuentaPreelegida && cuentas.length) elegirCuenta(cuentaPreelegida); }, [cuentaPreelegida, cuentas]); // eslint-disable-line react-hooks/exhaustive-deps

  function abrirModalCotizar() {
    if (perfil?.rol === 'vendedor' || perfil?.rol === 'distribuidor' || perfil?.rol === 'admin' || perfil?.rol === 'supervisor') {
      setModo(modoInicial());
      setModalCotizar(true);
    } else {
      generarCotizacion();
    }
  }

  function abrirModalPedido() {
    setAccionModal('pedido');
    setModo(modoInicial());
    setModalCotizar(true);
  }

  async function generarCotizacion() {
    if (items.length === 0) return;
    setCotizando(true);
    const esPedido = accionModal === 'pedido';
    
    const payload: any = { items, tipo_documento: esPedido ? 'pedido' : 'cotizacion' };
    if (modo === 'cartera') {
      payload.cuenta_id = cuentaId;
      if (!cuentaConUsuario) payload.eventual = { tipo: eventual.tipo, descuento_pct: eventual.descuento_pct, contacto: eventual.contacto };
    } else if (modo === 'eventual') {
      payload.eventual = {
        nombre: eventual.nombre,
        contacto: eventual.contacto,
        descuento_pct: eventual.descuento_pct,
        tipo: eventual.tipo,
      };
    } else if (clienteSeleccionado) {
      payload.cliente_id = clienteSeleccionado;
    }

    // La pestaña del PDF se abre ahora, en el momento del clic: si se abriera después de
    // esperar al servidor, el navegador la bloquearía como ventana emergente.
    const pestana = esPedido ? null : window.open('', '_blank');
    const esEquipo = perfil?.rol === 'distribuidor' || perfil?.rol === 'vendedor';

    try {
      const res = await fetch('/api/pedidos', { 
        method: 'POST', 
        headers: { 'Content-Type': 'application/json' }, 
        body: JSON.stringify(payload) 
      });
      const json = await res.json();
      
      if (!res.ok) { 
        pestana?.close();
        alert((esPedido ? 'Error al cargar el pedido: ' : 'Error al generar la cotización: ') + json.error); 
        setCotizando(false); 
        return; 
      }
      
      limpiar();
      setModalCotizar(false);
      if (modo === 'cartera') { try { localStorage.removeItem('carteraCuentaId'); } catch {} }

      if (esPedido) {
        const numeros = (json.pedidos ?? []).map((p: any) => '#' + p.numero).join(', ');
        alert(`Pedido ${numeros} confirmado. ` + (json.backoffice
          ? `Se derivó a ${json.backoffice} para cargarlo en el sistema.`
          : 'Todavía no tenés un backoffice asignado: avisale a administración para que lo cargue.'));
        router.push(esStaffUi ? '/admin/pedidos' : '/distribuidor/cotizaciones');
        return;
      }

      const primera = json.pedidos?.[0];
      if (primera?.link) {
        // ABRIR EL PDF EN LA PESTAÑA NUEVA
        if (pestana) pestana.location.href = primera.link;
        else window.open(primera.link, '_blank');
      } else {
        pestana?.close();
        alert('La cotización se creó, pero no se pudo generar el PDF. Podés abrirlo desde el detalle de la cotización.');
        if (esStaffUi && primera?.id) { router.push(`/admin/cotizaciones/${primera.id}`); return; }
        if (esEquipo && primera?.id) { router.push(`/distribuidor/cotizaciones/${primera.id}`); return; }
      }
      
      // REDIRECCIÓN SEGÚN EL ROL
      if (esStaffUi) {
        router.push('/admin/cotizaciones');
      } else if (esEquipo) {
        router.push('/distribuidor/cotizaciones'); // Va al panel de distribuidor
      } else {
        router.push('/cliente/mis-pedidos'); // Va a Mis Pedidos (cliente)
      }
      
    } catch (e) { 
      pestana?.close();
      alert('Error de conexión'); 
      setCotizando(false); 
    }
  }

  if (totalItems === 0) {
    return (
      <div className="card text-center py-12">
        <h2 className="text-xl font-semibold mb-2">Tu carrito está vacío</h2>
        <p className="text-slate-500 mb-4">Agregá productos desde la lista de precios para armar tu pedido.</p>
        <Link href="/cliente/lista" className="btn-primary">Ir a la Lista de Precios</Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex justify-between items-end">
        <h1 className="text-2xl font-semibold">Tu Carrito ({totalItems} ítems)</h1>
        <button onClick={() => limpiar()} className="text-sm text-red-500 hover:underline">Vaciar todo</button>
      </div>

      {(perfil?.rol === 'distribuidor' || perfil?.rol === 'vendedor') && !modalCotizar && Object.keys(calculos).length > 0 && (
        <p className="text-xs text-slate-500">
          Los descuentos mostrados son los tuyos (pedido a Hydrom). Al cotizar para un cliente se muestran solo los de ese cliente.
        </p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* BLOQUE USD */}
        <div className={`card flex flex-col ${itemsUsd.length === 0 ? 'opacity-50' : ''}`}>
          <div className="border-b pb-2 mb-3 flex justify-between items-center">
            <h2 className="font-bold text-lg text-green-700">Carrito en Dólares (USD)</h2>
            <span className="text-xs bg-green-100 text-green-800 px-2 py-1 rounded-full">{itemsUsd.length} ítems</span>
          </div>
          {itemsUsd.length === 0 ? <p className="text-sm text-slate-400 text-center my-8">No hay productos en dólares.</p> : (
            <div className="space-y-4 flex-1">
              {itemsUsd.map(item => (
                <div key={item.producto_id} className="flex gap-3 items-center border-b border-slate-50 pb-3 last:border-0">
                  <div className="w-12 h-12 bg-slate-100 rounded flex-shrink-0 flex items-center justify-center text-[10px] text-slate-400">
                    {item.imagen_url ? <img src={item.imagen_url} alt="" className="object-contain w-full h-full" /> : <img src="/logo-hydrom.png" alt="" className="object-contain w-full h-full p-1 opacity-40" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-mono text-[10px] text-slate-500">{item.sku}</div>
                    <div className="font-medium text-xs line-clamp-2 leading-tight">{item.nombre}</div>
                    <div className="text-xs text-slate-600 mt-1">
                      {(() => { const l = dtoLinea('USD', item.producto_id); return l && l.descuento_cantidad_pct > 0
                        ? <><span className="line-through text-slate-400 mr-1">{formatMoney(item.precio_neto, 'USD')}</span><span className="font-medium text-green-700">{formatMoney(l.precio_neto_con_dto_cant, 'USD')}</span><span className="ml-1 text-[10px] bg-green-100 text-green-800 px-1.5 py-0.5 rounded">-{l.descuento_cantidad_pct}% por cantidad</span></>
                        : formatMoney(item.precio_neto, 'USD'); })()}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <div className="flex items-center gap-1">
                      <button onClick={() => actualizarCantidad(item.producto_id, item.cantidad - 1)} className="w-6 h-6 rounded border flex items-center justify-center text-xs hover:bg-slate-100">-</button>
                      <span className="w-6 text-center text-xs font-medium">{item.cantidad}</span>
                      <button onClick={() => actualizarCantidad(item.producto_id, item.cantidad + 1)} className="w-6 h-6 rounded border flex items-center justify-center text-xs hover:bg-slate-100">+</button>
                    </div>
                    <button onClick={() => quitar(item.producto_id)} className="text-[10px] text-red-500 hover:underline">Eliminar</button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <Sugerencias lista={sugerencias['USD']} />
          <Resumen m="USD" bruto={totalUsd} calc={calculos['USD']} color="green" />
        </div>

        {/* BLOQUE ARS */}
        <div className={`card flex flex-col ${itemsArs.length === 0 ? 'opacity-50' : ''}`}>
          <div className="border-b pb-2 mb-3 flex justify-between items-center">
            <h2 className="font-bold text-lg text-blue-700">Carrito en Pesos (ARS)</h2>
            <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded-full">{itemsArs.length} ítems</span>
          </div>
          {itemsArs.length === 0 ? <p className="text-sm text-slate-400 text-center my-8">No hay productos en pesos.</p> : (
            <div className="space-y-4 flex-1">
              {itemsArs.map(item => (
                <div key={item.producto_id} className="flex gap-3 items-center border-b border-slate-50 pb-3 last:border-0">
                  <div className="w-12 h-12 bg-slate-100 rounded flex-shrink-0 flex items-center justify-center text-[10px] text-slate-400">
                    {item.imagen_url ? <img src={item.imagen_url} alt="" className="object-contain w-full h-full" /> : <img src="/logo-hydrom.png" alt="" className="object-contain w-full h-full p-1 opacity-40" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-mono text-[10px] text-slate-500">{item.sku}</div>
                    <div className="font-medium text-xs line-clamp-2 leading-tight">{item.nombre}</div>
                    <div className="text-xs text-slate-600 mt-1">
                      {(() => { const l = dtoLinea('ARS', item.producto_id); return l && l.descuento_cantidad_pct > 0
                        ? <><span className="line-through text-slate-400 mr-1">{formatMoney(item.precio_neto, 'ARS')}</span><span className="font-medium text-green-700">{formatMoney(l.precio_neto_con_dto_cant, 'ARS')}</span><span className="ml-1 text-[10px] bg-green-100 text-green-800 px-1.5 py-0.5 rounded">-{l.descuento_cantidad_pct}% por cantidad</span></>
                        : formatMoney(item.precio_neto, 'ARS'); })()}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <div className="flex items-center gap-1">
                      <button onClick={() => actualizarCantidad(item.producto_id, item.cantidad - 1)} className="w-6 h-6 rounded border flex items-center justify-center text-xs hover:bg-slate-100">-</button>
                      <span className="w-6 text-center text-xs font-medium">{item.cantidad}</span>
                      <button onClick={() => actualizarCantidad(item.producto_id, item.cantidad + 1)} className="w-6 h-6 rounded border flex items-center justify-center text-xs hover:bg-slate-100">+</button>
                    </div>
                    <button onClick={() => quitar(item.producto_id)} className="text-[10px] text-red-500 hover:underline">Eliminar</button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <Sugerencias lista={sugerencias['ARS']} />
          <Resumen m="ARS" bruto={totalArs} calc={calculos['ARS']} color="blue" />
        </div>
      </div>

      {/* BOTONES DE ACCIÓN */}
      <div className="card bg-slate-900 text-white flex flex-col md:flex-row items-center justify-between p-6 gap-4">
        <div>
          <h3 className="text-lg font-bold">Confirmar Acción</h3>
          <p className="text-sm text-slate-300">
            Podés confirmar el pedido o generar una cotización para revisar más tarde.
          </p>
        </div>
        <div className="flex gap-3 w-full md:w-auto">
          {puedeCargar && (
            <button onClick={abrirModalPedido} disabled={cotizando || loading} className="btn-ghost bg-white text-slate-900 hover:bg-slate-100 flex-1 md:flex-none py-3 px-6">
              Cargar pedido a un cliente
            </button>
          )}
          <button onClick={() => { setAccionModal('cotizacion'); abrirModalCotizar(); }} disabled={cotizando || loading} className="btn-ghost bg-white text-slate-900 hover:bg-slate-100 flex-1 md:flex-none py-3 px-6">
            {cotizando ? 'Generando...' : 'Cotizar'}
          </button>
          {!esStaffUi && <button onClick={confirmarPedido} disabled={loading || cotizando} className="btn-primary flex-1 md:flex-none py-3 px-8 text-base">
            {loading ? 'Generando...' : 'Confirmar Pedido'}
          </button>}
        </div>
      </div>

      {/* MODAL DE COTIZACIÓN */}
      {modalCotizar && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg p-6 w-full max-w-md space-y-4 shadow-xl">
            <h2 className="text-lg font-semibold">{accionModal === 'pedido' ? '¿Para quién es el pedido?' : '¿Para quién cotizás?'}</h2>

            {(!esStaffUi || cuentas.length > 0) && <div className="flex gap-2 text-sm">
              {puedeCargar && cuentas.length > 0 && <button type="button" onClick={() => setModo('cartera')}
                className={`flex-1 py-2 rounded border ${modo === 'cartera' ? 'bg-brand text-white border-brand' : 'bg-white'}`}>
                Cartera
              </button>}
              <button type="button" onClick={() => setModo('existente')}
                className={`flex-1 py-2 rounded border ${modo === 'existente' ? 'bg-brand text-white border-brand' : 'bg-white'}`}>
                {puedeCargar ? 'Con usuario' : 'Cliente existente'}
              </button>
              {!esStaffUi && <button type="button" onClick={() => setModo('eventual')}
                className={`flex-1 py-2 rounded border ${modo === 'eventual' ? 'bg-brand text-white border-brand' : 'bg-white'}`}>
                Cliente eventual
              </button>}
            </div>}

            {modo === 'cartera' ? (() => {
              const q = buscaCuenta.trim().toLowerCase();
              const filtradas = cuentas.filter(c => !q || [c.nombre, c.razon_social, c.codigo_bejerman, c.localidad, c.zona]
                .some((x: any) => String(x ?? '').toLowerCase().includes(q))).slice(0, 200);
              const tipo = TIPOS_EVENTUAL.find(t => t.id === eventual.tipo) ?? TIPOS_EVENTUAL[0];
              return (
                <div className="space-y-3">
                  <input className="input" placeholder="Buscar por nombre, código, localidad o zona" value={buscaCuenta}
                         onChange={e => setBuscaCuenta(e.target.value)} />
                  <select className="input" size={6} value={cuentaId} onChange={e => elegirCuenta(e.target.value)}>
                    {filtradas.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}{c.localidad ? ` · ${c.localidad}` : ''}{c.codigo_bejerman ? ` · ${c.codigo_bejerman}` : ''}
                      </option>
                    ))}
                  </select>
                  {filtradas.length === 0 && <p className="text-xs text-slate-500">No hay clientes de cartera con esa búsqueda.</p>}
                  {cuentaElegida && (cuentaConUsuario ? (
                    <p className="text-xs text-slate-500">Tiene usuario en la lista: se aplican sus descuentos.</p>
                  ) : (
                    <div className="space-y-2">
                      <div>
                        <label className="text-sm font-medium">Tipo de cliente</label>
                        <select className="input" value={tipo.id}
                                onChange={e => { const t = TIPOS_EVENTUAL.find(x => x.id === e.target.value)!; setEventual({ ...eventual, tipo: t.id, descuento_pct: t.pcts[0] }); }}>
                          {TIPOS_EVENTUAL.map(t => <option key={t.id} value={t.id}>{t.nombre}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="text-sm font-medium">Descuento</label>
                        <div className="flex gap-2">
                          {tipo.pcts.map(pc => (
                            <button key={pc} type="button" onClick={() => setEventual({ ...eventual, descuento_pct: pc })}
                              className={`flex-1 py-2 rounded border text-sm ${Number(eventual.descuento_pct) === pc ? 'bg-brand text-white border-brand' : 'bg-white'}`}>{pc}%</button>
                          ))}
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          {cuentaElegida.tipo_eventual ? 'Propuesto por la ficha del cliente. ' : ''}Sin descuentos por cantidad.
                        </p>
                      </div>
                      {accionModal === 'pedido' && (
                        <div>
                          <label className="text-sm font-medium">Mail para la confirmación (opcional)</label>
                          <input className="input" placeholder={cuentaElegida.email || 'email del cliente'} value={eventual.contacto}
                                 onChange={e => setEventual({ ...eventual, contacto: e.target.value })} />
                          <p className="text-xs text-slate-500 mt-1">Si lo completás, le enviamos la confirmación del pedido.</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              );
            })() : modo === 'existente' ? (
              <>
                <select
                  className="input"
                  value={clienteSeleccionado}
                  onChange={(e) => setClienteSeleccionado(e.target.value)}
                >
                  <option value="">— Seleccionar Cliente —</option>
                  {clientes.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.profiles?.nombre || 'Sin nombre'} ({c.email}) - {c.descuento_pct}% Dto
                    </option>
                  ))}
                </select>
                {clientes.length === 0 && (
                  <p className="text-xs text-slate-500">No tenés clientes asignados. Podés cotizar a un cliente eventual.</p>
                )}
              </>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="text-sm font-medium">Nombre del cliente</label>
                  <input className="input" value={eventual.nombre}
                         onChange={e => setEventual({ ...eventual, nombre: e.target.value })} />
                </div>
                <div>
                  <label className="text-sm font-medium">Contacto (opcional)</label>
                  <input className="input" placeholder="Teléfono o email" value={eventual.contacto}
                         onChange={e => setEventual({ ...eventual, contacto: e.target.value })} />
                </div>
                {!puedeCargar && <div>
                  <label className="text-sm font-medium">Descuento (%)</label>
                  <input className="input" type="number" min="0" max="100" step="0.5" value={eventual.descuento_pct}
                         onChange={e => setEventual({ ...eventual, descuento_pct: Number(e.target.value) })} />
                  <p className="text-xs text-slate-500 mt-1">No puede superar el descuento del distribuidor.</p>
                </div>}
                {puedeCargar && !esStaffUi && (() => {
                  const tipo = TIPOS_EVENTUAL.find(t => t.id === eventual.tipo) ?? TIPOS_EVENTUAL[0];
                  return (
                    <div className="space-y-2">
                      <div>
                        <label className="text-sm font-medium">Tipo de cliente</label>
                        <select className="input" value={tipo.id}
                                onChange={e => { const t = TIPOS_EVENTUAL.find(x => x.id === e.target.value)!; setEventual({ ...eventual, tipo: t.id, descuento_pct: t.pcts[0] }); }}>
                          {TIPOS_EVENTUAL.map(t => <option key={t.id} value={t.id}>{t.nombre}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="text-sm font-medium">Descuento</label>
                        <div className="flex gap-2">
                          {tipo.pcts.map(pc => (
                            <button key={pc} type="button" onClick={() => setEventual({ ...eventual, descuento_pct: pc })}
                              className={`flex-1 py-2 rounded border text-sm ${Number(eventual.descuento_pct) === pc ? 'bg-brand text-white border-brand' : 'bg-white'}`}>{pc}%</button>
                          ))}
                        </div>
                        <p className="text-xs text-slate-500 mt-1">Sin descuentos por cantidad.</p>
                      </div>
                    </div>
                  );
                })()}
                {puedeCargar && accionModal === 'pedido' && <p className="text-xs text-slate-500">Si es un mail, le enviamos la confirmación del pedido.</p>}
              </div>
            )}

            {Object.keys(calculos).length > 0 && (
              <div className="border rounded p-3 space-y-2 bg-slate-50">
                <div className="text-xs font-medium text-slate-600">
                  Descuentos de {modo === 'cartera' ? (cuentaElegida?.nombre || 'este cliente') : modo === 'existente'
                    ? (clientes.find(c => c.id === clienteSeleccionado)?.profiles?.nombre || 'este cliente')
                    : (eventual.nombre.trim() || 'el cliente eventual')}
                </div>
                {(['ARS', 'USD'] as const).map(m => calculos[m] && (
                  <div key={m}>
                    <Resumen m={m} bruto={m === 'ARS' ? totalArs : totalUsd} calc={calculos[m]} color={m === 'ARS' ? 'blue' : 'green'} />
                    <Sugerencias lista={sugerencias[m]} />
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-4">
              <button onClick={() => { setModalCotizar(false); setAccionModal('cotizacion'); }} className="btn-ghost">Cancelar</button>
              <button 
                onClick={generarCotizacion} 
                disabled={(modo === 'cartera' ? !cuentaElegida : modo === 'existente' ? !clienteSeleccionado : !eventual.nombre.trim()) || cotizando} 
                className="btn-primary"
              >
                {cotizando ? 'Generando...' : accionModal === 'pedido' ? 'Confirmar pedido' : 'Generar Cotización'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}