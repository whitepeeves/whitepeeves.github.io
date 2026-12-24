// Todo lo de Santi: lo leen los cuadros de su casa (world/CasaSanti.js) y la ventana del portfolio (Portfolio.js).
export const SANTI = {
    nombre: 'Santi Cabrera', completo: 'Santiago Cabrera Gutiérrez', alias: 'whitepeeves', lugar: 'Madrid, España',
    titular: 'Desarrollador · Hacker ético · OSINT · Fundador de SeeYou',
}
const GH = 'https://github.com/whitepeeves'

// enlaces: [título, explicación, dirección]
export const SECCIONES = [
    { id: 'sobre', titulo: 'Sobre mí', lema: 'Quién soy',
        parrafos: ['Soy Santi Cabrera, desarrollador y fundador de SeeYou. Construyo productos digitales y exploro la ciberseguridad, el OSINT y la privacidad digital. Me gusta convertir ideas en proyectos reales: aplicaciones, webs, videojuegos y herramientas de investigación.'],
        ingles: 'I\'m Santi Cabrera, a developer and the founder of SeeYou. I build digital products and explore cybersecurity, OSINT and digital privacy, turning ideas into real applications, websites, games and research tools.' },
    { id: 'seeyou', titulo: 'SeeYou', lema: 'Más libre, más tú', logo: true,
        parrafos: ['«Una nueva forma de conectar. SeeYou, más libre, más tú».',
            'Red social creada y fundada por mí. Gira alrededor de los Tics: publicaciones de foto y vídeo acompañadas de su historia, lugar y música.',
            'Publicada en App Store como «SeeYou Online» y en Google Play como «SeeYou».',
            'Por dentro: cliente web, cliente para iOS con Capacitor, compilación con GitHub Actions y un backend en repositorio privado.'],
        enlaces: [['seeyouonline.net', 'La web de SeeYou', 'https://seeyouonline.net']] },
    { id: 'proyectos', titulo: 'Proyectos', lema: 'En GitHub',
        enlaces: [
            ['SeeYou', 'La red social', GH + '/SeeYou'], ['SeeYou-web', 'Interfaz web de SeeYou · JavaScript', GH + '/SeeYou-web'],
            ['SeeYou-iOS-Build', 'Capacitor y GitHub Actions para compilar en iOS', GH + '/SeeYou-iOS-Build'],
            ['Proyecto-OSINT-DI', 'Proyecto educativo de OSINT y privacidad · HTML', GH + '/Proyecto-OSINT-DI'],
            ['EscapeRoom-PHP', 'Un escape room en PHP', GH + '/EscapeRoom-PHP'], ['BrawlStars', 'Proyecto en Java sobre Brawl Stars', GH + '/BrawlStars'],
            ['DI_JAVA', 'Proyecto en Java', GH + '/DI_JAVA'], ['ODOO-en-Linux', 'Odoo en Linux · Shell', GH + '/ODOO-en-Linux'], ['Databricks', 'Repositorio de Databricks', GH + '/Databricks'],
            ['Todos mis repositorios', 'También las prácticas de clase', GH]],
        parrafos: ['Y este mundo que estás pisando también es un juego mío.'] },
    { id: 'habilidades', titulo: 'Habilidades', lema: 'Lo que sé hacer',
        grupos: [['Desarrollo web', ['HTML', 'CSS', 'JavaScript', 'PHP']], ['Apps y producto', ['SeeYou web y móvil', 'Capacitor', 'Compilación iOS']],
            ['Lenguajes y sistemas', ['Java', 'Shell', 'Linux']], ['Herramientas', ['Git', 'GitHub', 'GitHub Actions', 'Despliegue web']],
            ['Seguridad', ['Ciberseguridad', 'Hacking ético', 'OSINT', 'Privacidad digital', 'Darkint']], ['3D y juegos', ['Videojuegos', 'Experiencias 3D interactivas']]] },
    { id: 'osint', titulo: 'OSINT', lema: 'Con consentimiento',
        parrafos: ['Investigación con fuentes públicas y siempre con consentimiento:'],
        grupos: [['Qué hago', ['Comparación de huella digital', 'Verificación de identidad', 'Dossiers visuales con enlaces a las fuentes']],
            ['Cómo lo presento', ['Confirmado', 'Probable', 'Descartado']]] },
    { id: 'contacto', titulo: 'Contacto', lema: 'Escríbeme',
        enlaces: [['Correo', 'santicg@proton.me', 'mailto:santicg@proton.me'], ['LinkedIn', 'in/santiicg', 'https://www.linkedin.com/in/santiicg/'],
            ['GitHub', 'whitepeeves', GH], ['SeeYou', 'seeyouonline.net', 'https://seeyouonline.net'], ['Instagram', '@soypeeves', 'https://www.instagram.com/soypeeves']] },
]
