# Tarea: imágenes del configurador de bombas G1A (para Claude Code)

## Objetivo
El configurador (`app/cliente/configurador-bombas/page.tsx`) ya busca una imagen por opción en
`public/configurador/<carpeta>/<valor>.png` (carpetas: `eje`, `toma`, `cuerpo`, `tapa`; si no existe, no muestra nada).
Hay que generar esas imágenes a partir de los **planos PDF** de Ingeniería, en la carpeta **U:\** (un PDF por pieza, nombre = código + tipo, ej. `1.000.122.001 - Toma F G1A.pdf`).
Lista de valores y nombres de archivo exactos: `D:\lista\Auxiliares\imagenes_configurador_bombas.xlsx` (una hoja por paso; 136 valores, de G1A y G1B). **Ahora solo G1A**; G1B después.

## Estilo (decidido con el usuario)
- Solo la vista principal de cada pieza (frontal para tomas y tapas; la que mejor identifique el cuerpo/eje).
- Sin cajetín, marco de hoja, tablas, notas ni vistas secundarias.
- **Las cotas exteriores, de centrado y de roscas pueden quedar** (si se ven, sirven). No hace falta borrar todas las cotas; sí las tablas y el cajetín.
- Mismo estilo en todas: trazo azul oscuro (#1e3a8a), fondo blanco o transparente, margen parejo, ~420 px de lado mayor, PNG.
- Revisar visualmente cada una (hoja de contacto con el nombre de cada pieza) antes de dejarla en `public/`.

## Lo aprendido (piloto)
- `pdftocairo -svg` convierte el plano a vectores; los textos son glifos (`<use>`), fáciles de sacar.
- Dejando solo los trazos del grosor del contorno se obtiene un dibujo limpio (funcionó con Toma F y Tapa H5).
- **El grosor del contorno cambia de plano en plano** (a veces el mayor, a veces el 2.º o 3.º) y algunos planos traen marco de hoja y logo grueso: hay que elegirlo por plano o con un criterio mejor (por ejemplo, el grosor con más trazos dentro de la vista principal). Si se conservan las cotas exteriores, conviene un enfoque distinto: recortar la vista principal del plano completo y borrar cajetín/tablas por zona.
- La vista principal suele estar arriba a la izquierda. Los planos de cuerpos tienen 3 vistas (entrada, frontal, salida) y tabla de medidas por caudal.

## Piezas con plano (G1A) → archivo en U:\
**Tomas:** F=1.000.122.001, F1=127.001, F4=128.000, F7=127.005, F8=297.000 (Toma Fuerza F8), F10=129.001, F11=127.003, F12=123.001, F19=130.001, F21=129.002, F30=123.003, J=125.001, J1=125.004, J2=132.002, J3=125.002, J5=125.003, J10=125.006, J19=126.004, J20=126.001, J21=126.002, J25=126.005, J40=126.007, D1=295.000 (Tiro Correa), F31=181.009, J11/J12/J13=125.111/.112/.113 (G1B).
**Cuerpos:** D=1.000.281.0XX, D1=282.0XX, D2=283.0XX, D3=282.1XX, D7=284.0XX, D10=285.0XX, D12=285.2XX, D13=285.3XX, E1=289.0XX, E10=1.000.025.0XX, F=286.0XX (Cuerpo F - F7), F1=291.0XX, F2=286.1XX, F3=286.2XX, H=293.0XX, H1=293.1XX, J=294.0XX, J2=294.1XX, J3=294.3XX, J6=294.6XX, J8=294.7XX, J9=346.0XX, J10=294.2XX, J14=346.4XX, J1=384.xxx. (Otros planos de cuerpo sin entrada en el configurador: D11, J11–J20, F4, F5, E14.)
**Tapas:** L=1.000.133.001, L1=133.002, VP/V…=134.001, W=136.000, H5=137.002, H6=137.005, H61=137.006 (G1B), H7=137.007/137.102, H8=137.009? (ver 137.008, G1B), H9=137.009, V3=435.000 (Tapa V3-V8), V6=138.000, W4=148.000.
**Ejes** (el plano es del *engranaje*, usar ese dibujo): D=312.0XX, D1=317.0XX, D2=324.0XX, E=307.0XX, E2=131.003, E11=308.0XX, E14=301.0XX, E20=911.5XX, E911=911.0XX, F=302.0XX, F1=304.0XX, F18=296.0XX, J=309.0XX, J3=306.0XX (J3-J7).
(Los nombres exactos se listan con `dir U:\*Toma*` etc.; los de arriba son el prefijo del código.)

## Sin plano (el usuario va a indicar el código; mientras tanto, dejar sin imagen)
Ejes: E1, E7, E91, F7, J2. Tomas: D2, D3, D4, I, M9, T, T21.
Cuerpos: D16, E, E2, E4, E8, E9, F12, F13, J4, J5, J7, J21, J22, J24, J26, J34, S, S1–S5, S7–S11.
Tapas: H, V, VI, W7, W8, W13, W15, W16, W17.
(El catálogo `Catalogo_Bombas_G1A_PDF.pdf` tiene dibujos de varias de estas —cuerpos E8, J4; tapas W7, W8, W13, W15–W17— con cotas, por si hace falta como respaldo.)

## Piezas con plano pero fuera del configurador
Cuerpos D11, J15–J20, tomas J25/J28, eje E15, etc.: generar la imagen igual (carpeta `public/configurador/_extra/`); el usuario decide después si se suman al configurador.

## Entrega
1. Hoja de contacto con el piloto (12 piezas) para aprobar el estilo.
2. Lote G1A completo → `public/configurador/<carpeta>/<valor>.png`.
3. Un listado de las piezas sin imagen, para que el usuario complete.
4. Commit sin tocar los archivos de la otra conversación (seguimiento de vendedores: `app/admin/cartera`, `app/admin/rutas`, etc.). El usuario hace el push.
