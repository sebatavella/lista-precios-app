// Tipos de cliente eventual de Hydrom y los descuentos que se pueden elegir para cada uno.
// En estos casos no se aplican los descuentos por cantidad de la lista.
export const TIPOS_EVENTUAL = [
  { id: 'final', nombre: 'Cliente final', pcts: [5, 10] },
  { id: 'reventa', nombre: 'Reventa', pcts: [10, 25] },
  { id: 'multimarca', nombre: 'Distribuidor multimarca', pcts: [20, 35] },
  { id: 'fabrica', nombre: 'Fábrica', pcts: [20, 35, 40] },
] as const;
