# Cargar los precios de la app en Bejerman

La app (lista.hydromsrl.com.ar) es la fuente de los precios. Estos scripts de PowerShell
comparan esos precios con Bejerman y los cargan en la tabla `ListaPrec` de la base `SBDAHYD`.

Por ahora se cargan solo dos listas:

| Lista | Nombre | Moneda | Parametro `-Moneda` |
|-------|--------|--------|---------------------|
| 003 | Facturacion | pesos | `pesos` |
| 004 | Fact. Dolares | dolares | `dolares` |

Las demas listas (013, 014, etc.) se pueden sumar mas adelante con los mismos scripts.
La lista 002 NO se usa.

**Nunca se escriben claves en estos archivos ni en el chat.** Los scripts piden usuario y
clave en una ventana cada vez. Se usa el usuario limitado `lista_app` (no `sa`).

## Pasos cada vez que se actualizan precios

1. **En la app**: cargar aumentos o costos en Admin > Precios.
2. **Bajar los archivos**: en Admin > Precios, seccion "Archivos para Bejerman",
   botones "Pesos (CSV)" y "Dolares (CSV)". Guardarlos en esta carpeta (`scripts\bejerman`).
   Los CSV y xlsx de esta carpeta NO se suben a GitHub (estan en `.gitignore`).
3. **Abrir PowerShell** en `D:\lista\lista_online\scripts\bejerman`.
4. **Simular** (no escribe nada) y revisar el resumen y el archivo `salida\plan_lista...csv`:

   ```powershell
   .\cargar-lista.ps1 -Lista 003 -Moneda pesos -Archivo ".\bejerman_pesos_AAAA-MM-DD.csv"
   .\cargar-lista.ps1 -Lista 004 -Moneda dolares -Archivo ".\bejerman_dolares_AAAA-MM-DD.csv"
   ```

5. **Backup de la base `SBDAHYD`** en SSMS (clic derecho en la base > Tareas > Copia de
   seguridad). Tildar "Solo copia" y "Comprimir". El disco E: del servidor estaba lleno
   (22/12/2026): usar otra unidad, por ejemplo D:.
6. **Prueba chica** de 5 cambios y verificar en Bejerman que esos precios se vean bien:

   ```powershell
   .\cargar-lista.ps1 -Lista 003 -Moneda pesos -Archivo ".\bejerman_pesos_AAAA-MM-DD.csv" -Aplicar -Limite 5
   ```

7. **Carga completa**: el mismo comando sin `-Limite`. Pide escribir `SI`.

## Que hace el script

- **Actualiza** el precio de los articulos que ya estan en la lista y cambiaron.
- **Crea** la fila en la lista para articulos que existen en Bejerman pero no tenian precio en esa lista.
- **No carga** los articulos que no existen en Bejerman: los lista en
  `salida\lista0XX_sin_articulo_*.csv`. Hay que darlos de alta en Bejerman y volver a correr.
- **No toca** las filas que estan solo en Bejerman (no vienen de la app).
- Verifica que la moneda del archivo coincida con la de la lista (evita cargar dolares en pesos).
- Si el plan supera 3.000 cambios se detiene (`-MaxCambios` lo cambia).
- Hace todo en una sola transaccion: si algo falla no se guarda nada.
- Antes de escribir guarda `salida\respaldo_lista0XX_*.csv` con lo anterior.

## Volver atras

```powershell
.\cargar-lista.ps1 -Lista 003 -Restaurar ".\salida\respaldo_lista003_AAAAMMDD_HHMM.csv" -Aplicar
```

Devuelve los precios anteriores y borra las filas que se habian creado en esa carga.
Si un precio ya cambio despues de la carga, ese no se pisa.

## Solo comparar

```powershell
.\comparar-lista.ps1 -Lista 003 -Archivo ".\bejerman_pesos_AAAA-MM-DD.csv"
```

Es de solo lectura. Deja en `salida` los archivos de diferencias.

## Usuario de SQL limitado

Usuario `lista_app` en SQL Server, con permisos solo sobre `SBDAHYD`:
`SELECT` en `ARTICULOS` y `DefListP`, y `SELECT/INSERT/UPDATE/DELETE` en `ListaPrec`.
Servidor: `SERVIDOR`. Para crearlo de nuevo, ejecutar como administrador en SSMS
(con una clave elegida por vos, que se guarda en el gestor de claves, no aca):

```sql
USE master;
CREATE LOGIN lista_app WITH PASSWORD = 'ELEGIR_UNA_CLAVE_LARGA', CHECK_POLICY = OFF;
USE SBDAHYD;
CREATE USER lista_app FOR LOGIN lista_app;
GRANT SELECT ON dbo.ARTICULOS TO lista_app;
GRANT SELECT ON dbo.DefListP  TO lista_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON dbo.ListaPrec TO lista_app;
```

## Datos utiles de Bejerman

- Base de Hydrom: `SBDAHYD`. Tabla de precios: `ListaPrec` (una fila por articulo y lista).
- Codigos con 7 espacios adelante en `ARTICULOS` (ej. `       0.070.000.001`).
- Cada producto tiene fila en la lista de pesos y en la de dolares (0 en la moneda que no corresponde).
- Importar desde Bejerman con los archivos de la app sigue funcionando como antes.

## Pendientes y notas

- Dar de alta en Bejerman los articulos "sin articulo" (135 en pesos, 36 en dolares el 22/12/2026).
- Sumar las otras listas (013, 014, etc.) cuando se decida.
- Si al correr aparece un error de permisos, revisar los `GRANT` del usuario `lista_app`.
