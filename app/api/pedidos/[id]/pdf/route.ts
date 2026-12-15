import { pctDescuento, fmtPct } from '@/lib/descuento';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, puedeAccederAlPedido } from '@/lib/authz';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

// Función auxiliar para convertir una URL de imagen a Base64
async function urlToBase64(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const arrayBuffer = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const tipo = (res.headers.get('content-type') || 'image/png').split(';')[0];
    return `data:${tipo};base64,${buffer.toString('base64')}`;
  } catch (e) {
    return null;
  }
}

// Supabase devuelve la relación como objeto o como lista según el caso
function uno<T = any>(x: any): T | undefined {
  return Array.isArray(x) ? x[0] : x;
}

// Dibuja un logo respetando su proporción, dentro de una caja máxima.
// alineado: 'izq' parte de x; 'der' termina en x.
function dibujarLogo(doc: jsPDF, data: string, x: number, y: number, maxW: number, maxH: number, alineado: 'izq' | 'der') {
  try {
    const props = doc.getImageProperties(data);
    const escala = Math.min(maxW / props.width, maxH / props.height);
    const w = props.width * escala;
    const h = props.height * escala;
    const px = alineado === 'der' ? x - w : x;
    doc.addImage(data, props.fileType, px, y, w, h);
    return true;
  } catch (e) {
    return false;
  }
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  // Solo admin/supervisor, el cliente dueño, su empresa o su distribuidor
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  if (!(await puedeAccederAlPedido(actor, id))) {
    return NextResponse.json({ error: 'Documento no encontrado' }, { status: 404 });
  }

  const admin = createAdminClient();

  // 1. Traer pedido, cliente y distribuidor (si tiene)
  const { data: pedido, error } = await admin
    .from('pedidos')
    .select(`
      *,
      clientes(email, profiles(nombre), distribuidor_id),
      vendedores(nombre),
      pedido_items(*)
    `)
    .eq('id', id)
    .single();

  if (error || !pedido) {
    return NextResponse.json({ error: 'Documento no encontrado' }, { status: 404 });
  }

  const esCotizacion = pedido.tipo_documento === 'cotizacion';

  // 2. Traer datos del distribuidor (si el cliente tiene uno)
  let distribuidor = null;
  const distId = pedido.es_eventual ? pedido.eventual_distribuidor_id : pedido.clientes?.distribuidor_id;
  if (distId) {
    const { data: dist } = await admin
      .from('clientes')
      .select('email, telefono, profiles(nombre), logo_url, color_primario')
      .eq('id', distId)
      .single();
    distribuidor = dist;
  }

  // 3. Generar el PDF
  const doc = new jsPDF();
  
  // Logo Hydrom: se pide al mismo sitio desde donde se está ejecutando
  const origen = new URL(req.url).origin;
  // Color de marca: el del distribuidor si lo configuró, si no el azul de Hydrom
  const hex = /^#[0-9a-fA-F]{6}$/.test(distribuidor?.color_primario ?? '') ? distribuidor!.color_primario : '#1e40af';
  const colorMarca: [number, number, number] = [
    parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)
  ];
  const hydromLogoBase64 =
    (await urlToBase64(`${origen}/logo-hydrom.png`)) ??
    (process.env.NEXT_PUBLIC_APP_URL ? await urlToBase64(`${process.env.NEXT_PUBLIC_APP_URL}/logo-hydrom.png`) : null);
  const logoOk = hydromLogoBase64 ? dibujarLogo(doc, hydromLogoBase64, 14, 8, 55, 22, 'izq') : false;
  if (!logoOk) {
    doc.setFontSize(20);
    doc.setTextColor(30, 64, 175);
    doc.text('HYDROM', 14, 20);
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text('Oleodinámica S.R.L.', 14, 26);
  }

  // Logo Distribuidor (si tiene), a la derecha y sin deformarlo
  if (distribuidor?.logo_url) {
    const distLogoBase64 = await urlToBase64(distribuidor.logo_url);
    if (distLogoBase64) dibujarLogo(doc, distLogoBase64, 196, 8, 55, 22, 'der');
  }

  doc.setFontSize(14);
  doc.setTextColor(0);
  doc.text(esCotizacion ? 'COTIZACIÓN' : 'PEDIDO', 14, 36);
  
  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(`Solicitud #${pedido.numero}`, 14, 42);
  doc.text(`Fecha: ${new Date(pedido.created_at).toLocaleDateString('es-AR')}`, 14, 48);

  if (esCotizacion && pedido.fecha_vencimiento) {
    doc.setTextColor(200, 50, 50);
    doc.text(`Vigencia: hasta el ${new Date(pedido.fecha_vencimiento).toLocaleDateString('es-AR')}`, 14, 54);
  }

  // Datos del Cliente
  const offsetY = esCotizacion ? 10 : 0;
  doc.setFontSize(12);
  doc.setTextColor(0);
  doc.text('Datos del Cliente', 14, 70 + offsetY);
  doc.setFontSize(10);
  doc.setTextColor(100);
  if (pedido.es_eventual) {
    doc.text(`Nombre: ${pedido.cliente_eventual_nombre || '—'} (cliente eventual)`, 14, 76 + offsetY);
    doc.text(`Contacto: ${pedido.cliente_eventual_contacto || '—'}`, 14, 82 + offsetY);
  } else {
    doc.text(`Nombre: ${uno(pedido.clientes?.profiles)?.nombre || '—'}`, 14, 76 + offsetY);
    doc.text(`Email: ${pedido.clientes?.email || '—'}`, 14, 82 + offsetY);
  }
  if (uno(pedido.vendedores)?.nombre) doc.text(`Vendedor: ${uno(pedido.vendedores).nombre}`, 14, 88 + offsetY);

  // Datos del Distribuidor (si aplica)
  if (distribuidor) {
    doc.setFontSize(12);
    doc.setTextColor(0);
    doc.text('Datos del Distribuidor', 120, 70 + offsetY);
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(`Nombre: ${uno(distribuidor.profiles)?.nombre || '—'}`, 120, 76 + offsetY);
    doc.text(`Email: ${distribuidor.email || '—'}`, 120, 82 + offsetY);
    doc.text(`Teléfono: ${distribuidor.telefono || '—'}`, 120, 88 + offsetY);
  }

  // Tabla de Productos
  const tablaData = pedido.pedido_items.map((item: any) => [
    item.sku_snapshot,
    item.nombre_snapshot,
    item.cantidad.toString(),
    `$${item.precio_neto_snapshot.toFixed(2)}`,
    `$${item.subtotal_neto_linea.toFixed(2)}`
  ]);

  autoTable(doc, {
    startY: 100 + offsetY,
    head: [['SKU', 'Producto', 'Cant.', 'Precio Neto', 'Subtotal']],
    body: tablaData,
    theme: 'grid',
    headStyles: { fillColor: colorMarca },
    styles: { fontSize: 8 },
  });

  // Totales
  let finalY = (doc as any).lastAutoTable.finalY + 10;
  doc.setFontSize(10);
  doc.setTextColor(0);
  doc.text(`Subtotal Neto: $${pedido.subtotal_neto_bruto.toFixed(2)}`, 140, finalY);
  if (pedido.descuento_cliente_monto > 0) {
    doc.text(`Descuento (${fmtPct(pctDescuento(pedido.descuento_cliente_monto, pedido.subtotal_neto_bruto))}%): -$${pedido.descuento_cliente_monto.toFixed(2)}`, 140, finalY + 6);
  }
  doc.text(`Subtotal con Dto: $${pedido.subtotal_neto_final.toFixed(2)}`, 140, finalY + 12);
  doc.text(`IVA: $${pedido.iva_monto.toFixed(2)}`, 140, finalY + 18);
  
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(`TOTAL: $${pedido.total.toFixed(2)} ${pedido.moneda}`, 140, finalY + 26);
  doc.setFont('helvetica', 'normal');

  // Nota al pie
  doc.setFontSize(8);
  doc.setTextColor(150);
  const nota = esCotizacion 
    ? 'Esta cotización no constituye un pedido en firme. Sujeto a confirmación de stock y precios vigentes.' 
    : 'Pedido sujeto a confirmación de stock.';
  doc.text(nota, 14, finalY + 40);

  // 4. Subir a Supabase Storage
  const pdfBuffer = Buffer.from(doc.output('arraybuffer'));
  const fileName = `${esCotizacion ? 'cotizacion' : 'pedido'}-${pedido.numero}-${Date.now()}.pdf`;

  const { data: uploadData, error: uploadError } = await admin.storage
    .from('pedidos-pdf')
    .upload(fileName, pdfBuffer, { contentType: 'application/pdf' });

  if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 500 });

  // Enlace temporal (10 minutos) en lugar de una URL pública permanente
  const { data: urlData, error: urlError } = await admin.storage
    .from('pedidos-pdf').createSignedUrl(fileName, 600);
  if (urlError || !urlData) {
    return NextResponse.json({ error: urlError?.message ?? 'No se pudo generar el enlace' }, { status: 500 });
  }

  return NextResponse.json({ url: urlData.signedUrl });
}