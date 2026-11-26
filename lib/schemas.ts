import { z } from 'zod';

export const productoSchema = z.object({
  // Coercionamos a string por si Excel lo lee como número
  sku: z.coerce.string().min(1).max(64),
  nombre: z.string().min(1).max(255),
  descripcion: z.string().optional().nullable(),
  categoria: z.string().optional().nullable(),
  tipo: z.string().max(120).optional().nullable(),
  // Limpiamos espacios y pasamos a mayúsculas automáticamente
  moneda: z.string().trim().toUpperCase().pipe(z.enum(['ARS', 'USD'])),
  precio_neto: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
    z.number().nonnegative().nullable()
  ),
  iva_pct: z.coerce.number().min(0).max(100).default(21),
  origen: z.string().trim().pipe(z.enum(['Nacional', 'Importado', 'Indistinto'])).default('Indistinto'),
  imagen_url: z.string().url().optional().nullable(),  
  codigo_configurador: z.string().optional().nullable()
});

// Tipo derivado del schema (mantiene sincronía automática)
export type ProductoCSV = z.infer<typeof productoSchema>;

export const invitarClienteSchema = z.object({
  email: z.string().email(),
  nombre: z.string().min(1),
  descuento_pct: z.coerce.number().min(0).max(100),
  vendedor_id: z.preprocess(
    (v) => (v === '' || v === undefined ? null : v),
    z.string().uuid().nullable().optional()
  ),
  // NUEVO: ID del distribuidor (si lo hay)
  distribuidor_id: z.preprocess(
    (v) => (v === '' || v === undefined ? null : v),
    z.string().uuid().nullable().optional()
  ),
  rol: z.enum(['cliente', 'distribuidor']).default('cliente')
});