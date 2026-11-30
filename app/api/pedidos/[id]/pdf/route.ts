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
    return `data:image/png;base64,${buffer.toString('base64')}`;
  } catch (e) {
    return null;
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
  if (pedido.clientes?.distribuidor_id) {
    const { data: dist } = await admin
      .from('clientes')
      .select('email, telefono, profiles(nombre), logo_url')
      .eq('id', pedido.clientes.distribuidor_id)
      .single();
    distribuidor = dist;
  }

  // 3. Generar el PDF
  const doc = new jsPDF();
  
  // Logo Hydrom (Base64)
  // (Asegurate de tener el logo en base64 o usar una URL pública accesible)
  const hydromLogoBase64 = await urlToBase64(`${process.env.NEXT_PUBLIC_APP_URL}/logo-hydrom.png`);
  if (hydromLogoBase64) {
    doc.addImage(hydromLogoBase64, 'PNG', 14, 10, 30, 15);
  } else {
    doc.setFontSize(20);
    doc.setTextColor(30, 64, 175);
    doc.text('HYDROM', 14, 20);
  }

  // Logo Distribuidor (si tiene)
  if (distribuidor?.logo_url) {
    const distLogoBase64 = await urlToBase64(distribuidor.logo_url);
    if (distLogoBase64) {
      doc.addImage(distLogoBase64, 'PNG', 130, 10, 30, 15);
    }
  }

  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text('Oleodinámica S.R.L.', 14, 26);
  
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
  doc.text(`Nombre: ${pedido.clientes?.profiles?.[0]?.nombre || '—'}`, 14, 76 + offsetY);
  doc.text(`Email: ${pedido.clientes?.email || '—'}`, 14, 82 + offsetY);
  doc.text(`Vendedor: ${pedido.vendedores?.nombre || '—'}`, 14, 88 + offsetY);

  // Datos del Distribuidor (si aplica)
  if (distribuidor) {
    doc.setFontSize(12);
    doc.setTextColor(0);
    doc.text('Datos del Distribuidor', 120, 70 + offsetY);
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(`Nombre: ${distribuidor.profiles?.[0]?.nombre || '—'}`, 120, 76 + offsetY);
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
    headStyles: { fillColor: [30, 64, 175] },
    styles: { fontSize: 8 },
  });

  // Totales
  let finalY = (doc as any).lastAutoTable.finalY + 10;
  doc.setFontSize(10);
  doc.setTextColor(0);
  doc.text(`Subtotal Neto: $${pedido.subtotal_neto_bruto.toFixed(2)}`, 140, finalY);
  if (pedido.descuento_cliente_monto > 0) {
    doc.text(`Descuento: -$${pedido.descuento_cliente_monto.toFixed(2)}`, 140, finalY + 6);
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