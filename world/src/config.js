// Disposición del mundo. Todas las distancias están en metros.
export const SPAWN = { x: 0, z: 0 }
export const WORLD_RADIUS = 78

// Cada zona: posición del claro, estado y metadatos del menú.
export const ZONES = [
    { id: 'identidad', name: 'Identidad',  hint: 'Quién soy',             x: 0,   z: -24, built: true  },
    { id: 'github',    name: 'GitHub',     hint: 'Repositorios',          x: -34, z: -10, built: false },
    { id: 'seeyou',    name: 'SeeYou',     hint: 'Mi red social',         x: 33,  z: -16, built: false },
    { id: 'proyectos', name: 'Proyectos',  hint: 'Otros proyectos',       x: -27, z: 24,  built: false },
    { id: 'contacto',  name: 'Contacto',   hint: 'Redes y contacto',      x: 27,  z: 26,  built: false },
]
