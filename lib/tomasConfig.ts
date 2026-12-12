// El valor de config.tomas_mostrar_nir es jsonb: puede venir como true/false o como texto
export function nirVisible(valor: unknown): boolean {
  if (valor === false || valor === 'false' || valor === '0' || valor === 0) return false;
  return true;
}
