import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

const LARGO_SAL = 16
const LARGO_HASH = 64

/**
 * Hashea una contrasena con scrypt.
 * Formato guardado: scrypt$<sal-hex>$<hash-hex>
 */
export function hashearContrasena(contrasena: string): string {
  const sal = randomBytes(LARGO_SAL)
  const hash = scryptSync(contrasena, sal, LARGO_HASH)
  return `scrypt$${sal.toString('hex')}$${hash.toString('hex')}`
}

/**
 * Verifica una contrasena contra un hash guardado, en tiempo constante.
 */
export function verificarContrasena(hashGuardado: string, contrasena: string): boolean {
  const partes = hashGuardado.split('$')
  if (partes.length !== 3 || partes[0] !== 'scrypt') {
    return false
  }
  const [, salHex, hashHex] = partes
  if (!salHex || !hashHex) {
    return false
  }
  const esperado = Buffer.from(hashHex, 'hex')
  const calculado = scryptSync(contrasena, Buffer.from(salHex, 'hex'), esperado.length)
  if (esperado.length !== calculado.length) {
    return false
  }
  return timingSafeEqual(esperado, calculado)
}
