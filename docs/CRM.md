# Cartera y CRM de vendedores (reemplazo del SGC 360)

Resumen para retomar el trabajo. Actualizado el 24/12/2026.

## Contexto

Hydrom tiene vendedores de campo ("viajantes") que visitan clientes en ruta. Horacio Suárez (coordinador de ventas,
supervisor en la app) los seguía con el **SGC 360**, una app de Google Apps Script sobre la planilla
"Seguimiento gestion comercial". Se decidió unificar todo en esta app por etapas; las cuatro etapas y las cinco
mejoras de CRM están hechas. El plan completo está en el Claude Doc "Plan de unificación SGC 360 y lista de precios".

Pendiente no técnico: fijar el día en que los viajantes dejan el SGC y cargan todo acá (Horacio arma las rutas de enero).
José Bentancourt dejó la empresa: sus clientes activos están con Matías Ramallo hasta que entre un vendedor nuevo.

## Modelo de datos (migraciones 051 a 056)

| Tabla / objeto | Para qué |
| --- | --- |
| `cuentas` (051) | Ficha de cliente de la cartera, con o sin usuario. `codigo_bejerman` (Hydrom), `codigo_prueba` (053), zona, vendedor, `tipo_eventual` + `descuento_pct` para cotizar sin usuario, `categoria_manual` A/B/C (055), `sgc_id` (ID en el SGC). |
| `clientes.cuenta_id`, `pedidos.cuenta_id` (051) | Usuario de la lista y documentos colgados de una ficha. |
| `bej_clientes`, `bej_np`, `bej_facturas`, `bej_sync`, función `bej_cargar` (052) | Foto de Bejerman (bases Hydrom y Prueba) que sube cada hora `lista_bejerman.py` desde la PC de Coordinación (Gordillo, `C:\BejermanLocal`, dentro de `actualizar_ventas.ps1`). Solo lectura. |
| `visitas` (054) | Gestiones: visita, llamada, WhatsApp, mail. `contacto_id` (056). Origen `app` o `sgc`. |
| `acciones` (054) | Seguimientos pendientes / cerrados / cancelados. Origen `visita`, `cotizacion`, `manual`, `sgc`... |
| `rutas` (054) | Zonas que recorre cada vendedor cada semana (lunes). Única por vendedor y semana. |
| vista `cuentas_ultima_gestion` (054, 055) | Última gestión, visita y contacto efectivo por ficha (`security_invoker`). |
| `pedidos.resultado`, `motivo_resultado` + trigger `cotizacion_ganada` (056) | Cotización ganada / perdida; al confirmarse o pasar a pedido queda ganada y cierra su seguimiento. |
| `cuenta_contactos` (056) | Varios contactos por empresa. |
| `config` clave `metas_crm` | Metas de los indicadores (si falta, `METAS_INICIALES` de `lib/gestiones.ts`). |

Todas las tablas nuevas tienen RLS activado y sin políticas: se acceden solo desde el servidor con la clave de servicio.

## Código

- `lib/cartera.ts`: alcance de la cartera por actor (`vendedoresDeCartera`, `cuentaVisible`, `cuentaParaActor`, `vendedorDelActor`, `puedeVerVendedor`). Staff ve todo; vendedor de Hydrom, su cartera (o toda si "ve todos").
- `lib/gestiones.ts`: tipos de gestión, resultados, motivos de pérdida, cargos, fechas (lunes, sumar días), metas.
- `lib/salud.ts`: clasificación ABC (80 % / 95 % de lo facturado en 12 meses), frecuencia de contacto (A 15, B 30, C 60 días), atraso y "se enfría" (más del doble de su ritmo de compra y al menos 45 días).
- `lib/metas.ts`: lee las metas.
- API: `app/api/cartera/*` (fichas, vincular usuarios, Bejerman, gestiones, contactos), `gestiones`, `acciones`, `agenda`, `rutas`, `cotizaciones/resultado`, `indicadores` (+ `metas`). `app/api/pedidos/route.ts` y `preview` aceptan `cuenta_id` (ficha con usuario: descuentos del usuario; sin usuario: como eventual de Hydrom) y crean el seguimiento automático de cotizaciones a 7 días.
- Componentes compartidos (`app/components`): `FichaCuenta`, `Agenda`, `MiCartera`, `FormGestion`, `ListaAcciones`, `BejermanFicha`, `Salud`, `Indicadores`.
- Pantallas: Admin → Gestión comercial (Cartera, Rutas, Seguimiento, Indicadores) y `admin/cartera/[id]`; vendedor de Hydrom → Mi semana, Mi cartera, Mis indicadores (`app/distribuidor/...`). El carrito tiene la opción "Cartera".

## Forma de trabajo

- Las migraciones se numeran en `lib/supabase/migrations/` y las corre el usuario en Supabase → SQL Editor; se escriben para poder correrse más de una vez.
- Las cargas de datos (cartera e historial del SGC) se entregaron como SQL aparte, fuera del repositorio, porque tienen datos de clientes.
- Commits y push los hace el usuario desde Windows. Si git deja `.git/HEAD.lock` u otros `.lock`, es porque una sesión los creó sin poder borrarlos: moverlos fuera del camino solo si no hay otro git corriendo.
- Textos de la app en español rioplatense, sin tecnicismos.

## Pendientes de este tema

- Cuando entre el vendedor nuevo: reasignar fichas por zona desde Admin → Cartera (hoy es ficha por ficha).
- Preguntas abiertas para Horacio (en el plan): frecuencias por categoría y clientes A fijados a mano.
- Ideas para más adelante: venta cruzada por familia de producto (requiere detalle por artículo de Bejerman), resumen diario por mail a cada vendedor, ubicación al registrar visitas (acordarlo con los vendedores).
- Visibilidad: una cotización a una ficha con usuario puede no aparecerle al vendedor en su listado de cotizaciones si ese usuario tiene otro vendedor asignado.
