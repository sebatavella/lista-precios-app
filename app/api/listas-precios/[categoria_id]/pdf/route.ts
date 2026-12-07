import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ categoria_id: string }> }
) {
  const { categoria_id } = await params;
  const supabase = await createClient();
  const admin = createAdminClient(); // Cliente admin para saltear RLS

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'No auth' }, { status: 401 });
  
  // 1. Obtener la categoría y sus datos
  const { data: cat } = await supabase
    .from('categorias')
    .select('nombre, parent_id')
    .eq('id', categoria_id)
    .single();

  if (!cat) return NextResponse.json({ error: 'Categoría no encontrada' }, { status: 404 });

  // 1.1 Obtener la versión actual de la lista usando el cliente Admin
  const { data: configData } = await admin
    .from('config')
    .select('value')
    .eq('key', 'lista_version')
    .single();
  
  // Limpiamos las comillas si vienen en el JSON
  const version = configData?.value ? configData.value.replace(/"/g, '') : 'Actual';

  // Traer el nombre de la categoría padre si existe
  let nombreCompleto = cat.nombre;
  if (cat.parent_id) {
    const { data: padre } = await supabase.from('categorias').select('nombre').eq('id', cat.parent_id).single();
    if (padre) nombreCompleto = `${padre.nombre} / ${cat.nombre}`;
  }

  // 2. Obtener los productos de esta categoría Y SUS SUBCATEGORÍAS
  // Todas las descendientes (a cualquier profundidad)
  const { data: todasCats } = await supabase.from('categorias').select('id, parent_id');
  const idsCategorias: string[] = [categoria_id];
  for (let i = 0; i < idsCategorias.length; i++) {
    for (const c of todasCats ?? []) {
      if (c.parent_id === idsCategorias[i] && !idsCategorias.includes(c.id)) idsCategorias.push(c.id);
    }
  }

  const { data: productos } = await supabase
    .from('productos')
    .select('sku, nombre, precio_neto, moneda, tipo')
    .in('categoria_id', idsCategorias)
    .eq('activo', true)
    .order('nombre');

  if (!productos || productos.length === 0) {
    return NextResponse.json({ error: 'No hay productos en esta categoría' }, { status: 404 });
  }

  // 3. Generar el PDF
  const doc = new jsPDF();
  
  // Encabezado
  doc.setFontSize(20);
  doc.setTextColor(30, 64, 175); // Color azul (brand)
  doc.text('HYDROM', 14, 20);
  
  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text('Lista de Precios', 14, 26);
  
  // Título de la categoría
  doc.setFontSize(14);
  doc.setTextColor(0);
  doc.text(nombreCompleto.toUpperCase(), 14, 36);
  
  // Fecha y Versión
  doc.setFontSize(9);
  doc.setTextColor(150);
  doc.text(`Generado el: ${new Date().toLocaleDateString('es-AR')}`, 14, 42);
  doc.text(`Versión de Lista: Rev. ${version}`, 14, 48);

  // Tabla
  const tablaData = productos.map(p => [
    p.sku,
    p.nombre,
    p.tipo || '—',
    p.precio_neto ? `$${p.precio_neto.toFixed(2)} ${p.moneda}` : 'Consultar'
  ]);

  autoTable(doc, {
    startY: 54,
    head: [['SKU', 'Producto', 'Tipo', 'Precio de lista']],
    body: tablaData,
    theme: 'grid',
    headStyles: { fillColor: [30, 64, 175] },
    styles: { fontSize: 8 },
    columnStyles: {
      0: { cellWidth: 35 },
      1: { cellWidth: 85 },
      2: { cellWidth: 30 },
      3: { cellWidth: 30, halign: 'right' }
    }
  });

  // Nota al pie
  let finalY = (doc as any).lastAutoTable.finalY + 10;
  doc.setFontSize(8);
  doc.setTextColor(150);
  doc.text('Precios de lista. IVA no incluido. Sujeto a cambios sin previo aviso.', 14, finalY);

  // Devolver el PDF
  const pdfBuffer = Buffer.from(doc.output('arraybuffer'));

  return new NextResponse(pdfBuffer, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="lista-${cat.nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'precios'}.pdf"`
    }
  });
}