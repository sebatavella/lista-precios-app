export type Moneda = 'ARS' | 'USD';
export type Rol = 'admin' | 'supervisor' | 'ingenieria' | 'vendedor' | 'cliente';
export type EstadoPedido = 'pendiente' | 'confirmado' | 'rechazado' | 'entregado';

export interface Producto {
  id: string;
  sku: string;
  nombre: string;
  descripcion: string | null;
  categoria_id: string | null;
  tipo: string | null;         // <-- nuevo, reemplaza familia
  moneda: Moneda;
  precio_neto: number | null;  // <-- puede ser null (consultar)
  iva_pct: number;
  imagen_url: string | null;
  imagen_generica?: boolean;
  activo: boolean;
}

export interface ItemCarrito {
  producto_id: string;
  sku: string;
  nombre: string;
  moneda: Moneda;
  cantidad: number;
  precio_neto: number;
  iva_pct: number;
  imagen_url: string | null;
}

export interface ResultadoCalculo {
  moneda: Moneda;
  items: Array<{
    producto_id: string;
    sku: string;
    nombre: string;
    cantidad: number;
    precio_neto_snapshot: number;
    iva_pct_snapshot: number;
    descuento_cantidad_pct: number;
    precio_neto_con_dto_cant: number;
    subtotal_neto_linea: number;
  }>;
  subtotal_neto_bruto: number;
  descuento_cliente_pct: number;
  descuento_cliente_monto: number;
  subtotal_neto_final: number;
  iva_monto: number;
  total: number;
}