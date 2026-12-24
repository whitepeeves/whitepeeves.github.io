// Pantalla completa en el móvil: al darle a jugar se entra sola, y el botón la recupera si se sale (gesto de atrás).
// Va aparte del mundo para que funcione ya en la bienvenida. En iPhone el navegador no deja y el botón no sale.
const boton = document.getElementById('completa'), raiz = document.documentElement
const tactil = matchMedia('(pointer: coarse)'), instalada = matchMedia('(display-mode: fullscreen)')

if(tactil.matches && document.fullscreenEnabled)
{
    const pon = () => { boton.hidden = !!document.fullscreenElement || instalada.matches }
    const entra = () => { if(!document.fullscreenElement && !instalada.matches) raiz.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}) }
    boton.addEventListener('click', entra)
    document.getElementById('enter').addEventListener('click', entra)
    document.addEventListener('fullscreenchange', pon)
    pon()
}
