// La costa: al sur del valle. `coastZ(x)` es la línea donde rompe el mar; la arena ocupa SAND metros tierra adentro.
export const SAND = 24
export const coastZ = (x) => 152 + Math.sin(x * 0.035) * 6 + Math.sin(x * 0.11 + 1) * 2.5
export const JETTY = { x: -20, hw: 1.3, length: 21.6 }
