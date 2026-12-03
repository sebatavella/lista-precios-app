// Despiece (estructura) de las bombas G1A según la hoja FANTASMAS de Ingeniería (ING-D-003-H).
// Bejerman arma la estructura con códigos "fantasma": 1.1 engranaje, 1.2 toma, 1.3 cuerpo, 1.4 tapa, 1.5 bulones.
// Ejemplo verificado contra Bejerman: 7.101.007.022 (BG1A D 22 EF8FL)
//   1.1.0000 bujes · 1.1.1022 engranaje E 22 · 1.2.0008 toma F8 · 1.3.0722 cuerpo F 22 · 1.4.0003 tapa L · 1.5.0022 bulones 22

export type PiezaDespiece = { rol: string; codigo: string; descripcion: string; aviso?: string };

// letra de engranaje -> código de 2 dígitos (1.1.<código><caudal 2 dígitos>)
const ENGRANAJES: Record<string, string> = {
  E: '10', E11: '20', E14: '30', F: '40', F1: '50', F18: '60', J: '70', J3: '80', F7: '90',
  E10: '01', E3: '02', F3: '03', F8: '04', F5: '05', D1: '06', F71: '91', F13: '51', F12: '41',
};
// letra de toma -> 1.2.<4 dígitos>
const TOMAS: Record<string, string> = {
  D1: '0001', F: '0002', F10: '0003', F1: '0004', F12: '0005', F19: '0006', F4: '0007', F8: '0008',
  J: '0009', J1: '0010', J2: '0011', J20: '0012', J21: '0013', J3: '0014', J5: '0015',
};
// letra de cuerpo -> código de 2 dígitos (1.3.<código><caudal 2 dígitos>)
const CUERPOS: Record<string, string> = {
  D: '01', D1: '02', D10: '03', D2: '04', D7: '05', E1: '06', F: '07', F1: '08', H: '09', J: '10',
  J4: '11', J10: '12', J6: '14', C1: '15', J14: '16', E2: '17', J1: '18',
};
// letra de tapa -> 1.4.<4 dígitos>; algunas tapas tienen variantes (100/120/25/70) que la combinación no distingue
const TAPAS: Record<string, { codigo: string; variante?: string }[]> = {
  H: [{ codigo: '0001' }], H5: [{ codigo: '0002' }], L: [{ codigo: '0003' }], L1: [{ codigo: '0004' }],
  V: [{ codigo: '0005', variante: '100' }, { codigo: '0006', variante: '120' }, { codigo: '0007', variante: '25' }, { codigo: '0018', variante: '70' }],
  V3: [{ codigo: '0008', variante: '100' }, { codigo: '0009', variante: '120' }],
  V6: [{ codigo: '0010', variante: '100' }, { codigo: '0011', variante: '120' }],
  W13: [{ codigo: '0012' }], W7: [{ codigo: '0013' }],
  W4: [{ codigo: '0014', variante: '100' }, { codigo: '0015', variante: '120' }],
  W: [{ codigo: '0016', variante: '100' }, { codigo: '0017', variante: '120' }],
  H6: [{ codigo: '0024' }], H61: [{ codigo: '0023' }],
};

const c2 = (caudal: string | number) => String(caudal).padStart(2, '0');

export function despieceBombaG1A(eng: string, toma: string, cuerpo: string, tapa: string, caudal: string | number): PiezaDespiece[] {
  const q = String(caudal);
  const sin = 'No figura en la hoja FANTASMAS: Ingeniería tiene que definir su código';
  const out: PiezaDespiece[] = [
    { rol: 'Bujes', codigo: '1.1.0000', descripcion: 'Bujes G1A para bombas o Mot Unidireccionales' },
  ];
  out.push(ENGRANAJES[eng]
    ? { rol: 'Engranaje', codigo: `1.1.${ENGRANAJES[eng]}${c2(q)}`, descripcion: `Engranaje ${eng} BG1A ${q} Lts` }
    : { rol: 'Engranaje', codigo: '—', descripcion: `Engranaje ${eng} BG1A ${q} Lts`, aviso: sin });
  out.push(TOMAS[toma]
    ? { rol: 'Toma', codigo: `1.2.${TOMAS[toma]}`, descripcion: `Toma ${toma} BG1A` }
    : { rol: 'Toma', codigo: '—', descripcion: `Toma ${toma} BG1A`, aviso: sin });
  out.push(CUERPOS[cuerpo]
    ? { rol: 'Cuerpo', codigo: `1.3.${CUERPOS[cuerpo]}${c2(q)}`, descripcion: `Cuerpo ${cuerpo} BG1A ${q} Lts` }
    : { rol: 'Cuerpo', codigo: '—', descripcion: `Cuerpo ${cuerpo} BG1A ${q} Lts`, aviso: sin });
  const t = TAPAS[tapa];
  if (!t) out.push({ rol: 'Tapa', codigo: '—', descripcion: `Tapa ${tapa} BG1A`, aviso: sin });
  else if (t.length === 1) out.push({ rol: 'Tapa', codigo: `1.4.${t[0].codigo}`, descripcion: `Tapa ${tapa} BG1A` });
  else out.push({
    rol: 'Tapa', codigo: t.map(x => `1.4.${x.codigo}`).join(' / '), descripcion: `Tapa ${tapa} BG1A`,
    aviso: `Hay variantes (${t.map(x => x.variante).join(' / ')}); elegir según la tapa real`,
  });
  out.push({ rol: 'Bulones', codigo: `1.5.00${c2(q)}`, descripcion: `Juego de Bulones G1A Std/Std ${q} Lts` });
  return out;
}
