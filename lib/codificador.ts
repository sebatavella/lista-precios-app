// Fuente única de las opciones y reglas de designación de válvulas armadas.
// La usan el configurador del cliente y el codificador del panel. Para sumar otra familia:
// agregar una entrada en FAMILIAS (y su función de código) cuando se defina su designación.

export type Opt = { id: string; label: string };

export const VCE40 = {
  key: 'VCE40',
  nombre: 'VCE 40',
  prefijoSku: '9.134',   // 9 = válvula, 134 = VCE 40 armada
  maxCuerpos: 8,
  tapaEstandar: 'AL',    // cuando la descripción no dice nada, la tapa es con alivio
  tapas: [
    { id: 'AL', label: 'Con Alivio (estándar)' },
    { id: 'RE12', label: 'Ret. Eléctrica 12V' },
    { id: 'RE24', label: 'Ret. Eléctrica 24V' },
    { id: 'VR12', label: 'Venteo/Reg 12V' },
    { id: 'VR24', label: 'Venteo/Reg 24V' },
    { id: 'VR220', label: 'Venteo/Reg 220V' },
    { id: 'RN12', label: 'Ret. Normal/Reg 12V' },
    { id: 'RN24', label: 'Ret. Normal/Reg 24V' },
  ] as Opt[],
  // volt = el comando lleva bobina (pide voltaje)
  comandos: [
    { id: 'M', label: 'Manual', volt: false },
    { id: 'MPI', label: 'Manual (palanca invertida)', volt: false },
    { id: 'ME', label: 'Manual-Eléctrico', volt: true },
    { id: 'MEPI', label: 'Manual-Eléctrico (palanca invertida)', volt: true },
    { id: 'E', label: 'Eléctrico', volt: true },
  ] as (Opt & { volt: boolean })[],
  voltajes: ['12V', '24V', '220V'],
  cuerpos: [
    { id: 'PAT', label: 'PaT' },
    { id: 'CC', label: 'Centro Cerrado' },
    { id: 'CA', label: 'Centro Abierto' },
    { id: 'SE', label: 'Simple Efecto' },
  ] as Opt[],
  adicionales: [
    { id: 'SIN', label: 'Sin' },
    { id: 'REG_AB', label: 'Reg. caudal AyB' },
    { id: 'REG_A', label: 'Reg. caudal A' },
    { id: 'REG_B', label: 'Reg. caudal B' },
    { id: 'RET_AB', label: 'Ret. pilotada AyB' },
    { id: 'RET_A', label: 'Ret. pilotada A' },
    { id: 'RET_B', label: 'Ret. pilotada B' },
    { id: 'ALIV_AB', label: 'Alivio AyB' },
    { id: 'ALIV_A', label: 'Alivio A' },
    { id: 'ALIV_B', label: 'Alivio B' },
    { id: 'CONTRA_AB', label: 'Contrabalanceo AyB' },
    { id: 'CONTRA_A', label: 'Contrabalanceo A' },
    { id: 'CONTRA_B', label: 'Contrabalanceo B' },
  ] as Opt[],
};

export type ConfigVCE = { tapa: string; comando: string; voltaje: string; cuerpos: { tipo: string; adicional: string }[] };

export const comandoLlevaVoltaje = (id: string) => !!VCE40.comandos.find(c => c.id === id)?.volt;

// Devuelve los campos que faltan elegir (vacío = completo)
export function faltantesVCE(c: ConfigVCE): string[] {
  const f: string[] = [];
  if (!c.tapa) f.push('tapa de entrada');
  if (!c.comando) f.push('tipo de comando');
  if (c.comando && comandoLlevaVoltaje(c.comando) && !c.voltaje) f.push('voltaje');
  if (!c.cuerpos.length) f.push('cuerpos');
  c.cuerpos.forEach((x, i) => { if (!x.tipo) f.push(`tipo del cuerpo ${i + 1}`); });
  return f;
}

export function codigoVCE(c: ConfigVCE): string {
  const volt = comandoLlevaVoltaje(c.comando) && c.voltaje ? `_${c.voltaje}` : '';
  const cuerpos = c.cuerpos.map(x => `${x.tipo}_${x.adicional || 'SIN'}`).join('/');
  return `VCE40-${c.tapa}-${c.comando}${volt}-${c.cuerpos.length}S-${cuerpos}-STD`.toUpperCase();
}

const lab = (arr: Opt[], id: string) => arr.find(o => o.id === id)?.label ?? `${id} (no existe en las opciones)`;

// Interpreta un código VCE y verifica que cada parte sea una opción válida
export function decodificarVCE(codigo: string) {
  const m = codigo.trim().toUpperCase().match(/^VCE40-([A-Z0-9]+)-([A-Z]+)(?:_(\d+V))?-(\d)S-(.+)-STD$/);
  if (!m) return null;
  const [, tapa, comando, voltaje, n, resto] = m;
  const cuerpos = resto.split('/').map(c => {
    const [tipo, ...a] = c.split('_');
    return { tipo, adicional: a.join('_') || 'SIN' };
  });
  const errores: string[] = [];
  if (!VCE40.tapas.some(t => t.id === tapa)) errores.push(`Tapa "${tapa}" inválida`);
  if (!VCE40.comandos.some(t => t.id === comando)) errores.push(`Comando "${comando}" inválido`);
  if (comandoLlevaVoltaje(comando) && !voltaje) errores.push('Falta el voltaje');
  if (!comandoLlevaVoltaje(comando) && voltaje) errores.push('Este comando no lleva voltaje');
  if (voltaje && !VCE40.voltajes.includes(voltaje)) errores.push(`Voltaje "${voltaje}" inválido`);
  if (+n !== cuerpos.length) errores.push('La cantidad no coincide con los cuerpos');
  if (+n < 1 || +n > VCE40.maxCuerpos) errores.push('Cantidad de cuerpos fuera de rango');
  cuerpos.forEach((c, i) => {
    if (!VCE40.cuerpos.some(o => o.id === c.tipo)) errores.push(`Cuerpo ${i + 1}: tipo "${c.tipo}" inválido`);
    if (!VCE40.adicionales.some(o => o.id === c.adicional)) errores.push(`Cuerpo ${i + 1}: adicional "${c.adicional}" inválido`);
  });
  const config: ConfigVCE = { tapa, comando, voltaje: voltaje ?? '', cuerpos };
  return {
    config, errores,
    texto: [
      `Tapa de entrada: ${lab(VCE40.tapas, tapa)}`,
      `Comando: ${lab(VCE40.comandos, comando)}${voltaje ? ' · ' + voltaje : ''}`,
      ...cuerpos.map((c, i) => `Cuerpo ${i + 1}: ${lab(VCE40.cuerpos, c.tipo)}, ${lab(VCE40.adicionales, c.adicional)}`),
    ],
  };
}

// Nombre sugerido para el producto (el que se ve en la lista)
export function nombreVCE(c: ConfigVCE): string {
  const cu = c.cuerpos.map(x => {
    const t = x.tipo === 'PAT' ? 'PaT' : x.tipo === 'SE' ? 'SE' : x.tipo;
    return x.adicional && x.adicional !== 'SIN' ? `${t}+${x.adicional}` : t;
  }).join('-');
  return `VALVULA DE COMANDO VCE 40/${c.cuerpos.length} ${c.comando}${c.voltaje ? ' ' + c.voltaje : ''} TAPA ${c.tapa} (${cu})`;
}

// ---------- Designación del SKU: 9.<familia>.<N cuerpos ×10>.<consecutivo> ----------
export const grupoSku = (prefijo: string, n: number) => `${prefijo}.${String(n * 10).padStart(3, '0')}`;

export function skuValidoVCE(sku: string) {
  const m = sku.match(/^9\.134\.0([1-8])0\.(\d{3})$/);
  return m ? { cuerpos: +m[1], consecutivo: +m[2] } : null;
}

// Siguiente consecutivo libre del grupo (familia + cantidad de cuerpos) y huecos libres
export function siguienteSku(prefijo: string, n: number, usados: string[]) {
  const grupo = grupoSku(prefijo, n) + '.';
  const nums = usados.filter(s => s.startsWith(grupo)).map(s => parseInt(s.slice(grupo.length), 10)).filter(Number.isFinite);
  const max = nums.length ? Math.max(...nums) : -1;
  const libres: string[] = [];
  for (let i = 0; i < max; i++) if (!nums.includes(i)) libres.push(grupo + String(i).padStart(3, '0'));
  return { sku: grupo + String(max + 1).padStart(3, '0'), libres };
}
