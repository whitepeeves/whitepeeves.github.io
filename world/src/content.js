// ─────────────────────────────────────────────────────────────────────────────
// CONTENIDO DEL PORTFOLIO. Todo el texto visible vive aquí: edítalo sin tocar el código.
// Los textos marcados con EDITAR son un borrador a partir de lo que ya está público en tu GitHub:
// sustitúyelos por los tuyos.
// ─────────────────────────────────────────────────────────────────────────────

export const profile = {
    name: 'Santi Cabrera',
    handle: 'whitepeeves',
    tagline: 'Creador de SeeYou · Desarrollo y ciberseguridad',
    links: {
        github: 'https://github.com/whitepeeves',
        instagram: 'https://www.instagram.com/soypeeves/',
        seeyou: 'https://seeyouonline.net',
        linkedin: 'https://www.linkedin.com/',
    },
}

export const identity = {
    title: 'Sobre mí',
    sections: [
        {
            id: 'quien',
            title: 'Quién soy',
            // EDITAR
            body: [
                'Soy Santi Cabrera, conocido en internet como whitepeeves. Me dedico a crear software y a construir proyectos propios desde cero.',
                'El más importante es SeeYou, mi red social: una aplicación real, con web propia, que he diseñado y desarrollado yo.',
            ],
        },
        {
            id: 'intereses',
            title: 'Qué me interesa',
            // EDITAR
            list: [
                'Desarrollo web y de aplicaciones',
                'Ciberseguridad y OSINT',
                'Gráficos 3D en el navegador',
                'Crear productos de principio a fin',
            ],
        },
        {
            id: 'tecnologias',
            title: 'Tecnologías',
            // EDITAR
            chips: ['JavaScript', 'Three.js', 'Java', 'PHP', 'Databricks', 'Git y GitHub'],
        },
        {
            id: 'trayectoria',
            title: 'Trayectoria',
            // EDITAR
            timeline: [
                { when: 'Ahora', what: 'Mejorando SeeYou y formándome en ciberseguridad en la plataforma Atenea del CCN-CERT.' },
                { when: 'Antes', what: 'Proyectos de formación y personales en GitHub: Java, PHP, Databricks y un proyecto OSINT.' },
                { when: 'Origen', what: 'Empecé a programar construyendo cosas que quería usar yo mismo.' },
            ],
        },
        {
            id: 'objetivos',
            title: 'Objetivos',
            // EDITAR
            list: [
                'Hacer crecer SeeYou y su comunidad',
                'Especializarme en ciberseguridad',
                'Publicar más proyectos y ampliar este mundo con nuevas zonas',
            ],
        },
    ],
}
