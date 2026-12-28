// El Gran Ferrocarril: la línea que el jugador va construyendo, tramo a tramo, por todas las tierras nuevas. Aquí están el trazado, las
// estaciones y las cuentas de cada tramo; la obra va en Ferrocarril.js y los trenes en Lanzaderas.js. Lo usan el juego y el horneado del terreno.
import * as THREE from 'three'

// trazado buscado con A* por donde menos hay que cavar, siempre a nivel. Abierto por las dos puntas, que dan a la Línea de la Isla
// en la isla enorme se empieza por el Ramal del Valle: del Refugio a la bahía de Iron Bay, a ras de suelo, con un túnel por excavar (TUNEL)
const ISLA = !!globalThis.__ISLA
const POINTS = ISLA ? [
    [-46, 48.5], [-28, 48.5], [-6, 48.5], [18, 48.5], [38, 47.6], [62, 45], [96, 36.5], [130, 36], [170, 41], [212, 47.6], [256, 50], [302, 47], [350, 44], [400, 45], [446, 40], [478, 25], [502, 2], [520, -22], [537, -42.5], [556, -55.5], [580, -62.5],
    [600, -67.1], [620, -71.7], [640, -76.3], [660, -80.9], [680, -85.5], [698, -89], [716, -90.6], [740, -91], [770, -91], [801, -91],
] : [
    [1084, -178], [1084, -207.3], [1084, -236.7], [1084, -266], [1095.4, -290.7], [1120.1, -307.7], [1143.6, -315.1], [1169.3, -318.2], [1195.8, -317.4], [1222.4, -313.1], [1248.6, -305.8], [1274.2, -296.1], [1299.4, -284.6], [1324.2, -271.8], [1348.7, -258.2], [1373.3, -244],
    [1397.9, -229.7], [1422.6, -215.6], [1447.3, -202.3], [1472, -190.8], [1496.3, -182.4], [1519.6, -178.7], [1548, -184.2], [1571.7, -203.7], [1588.7, -220.7], [1605.7, -237.7], [1622.6, -254.6], [1639.6, -271.6], [1651.5, -298.4], [1651.5, -321.6], [1646.1, -346.3], [1636.8, -371.6],
    [1625.3, -396.7], [1613.2, -421.2], [1602.2, -444.4], [1593.1, -466.6], [1583.9, -488.8], [1573.9, -510.6], [1558.3, -529.5], [1537.4, -545.5], [1512.8, -559.4], [1485.9, -571.9], [1458.5, -584], [1432.6, -596.9], [1410.9, -611.7], [1396.2, -629.7], [1392, -660], [1392, -684],
    [1392, -708], [1392, -732], [1392, -756], [1387.1, -780.2], [1377.5, -804.6], [1366.6, -829], [1356.6, -853.4], [1348.5, -877.7], [1342.7, -901.9], [1338.8, -926], [1336.7, -950.1], [1336.1, -974.1], [1336.7, -998.1], [1338.8, -1022], [1342.4, -1045.9], [1347.9, -1069.8],
    [1355.3, -1093.7], [1364.5, -1117.5], [1375.3, -1141.4], [1387.1, -1165.4], [1399.8, -1189.5], [1413.1, -1213.9], [1426.5, -1238.6], [1439.9, -1263.9], [1452.8, -1289.9], [1464.4, -1316.4], [1473.9, -1343.4], [1480.3, -1370.3], [1482.4, -1396.2], [1479.2, -1419.5], [1465, -1442.5], [1438, -1450],
    [1414, -1450], [1390, -1450], [1366, -1450], [1342, -1450], [1318.4, -1447.8], [1295.4, -1440.6], [1272.7, -1430.9], [1249.9, -1421], [1226.8, -1412.3], [1203.5, -1405.6], [1179.9, -1400.9], [1156.2, -1398.1], [1132.3, -1396.6], [1108.3, -1396.1], [1084.3, -1396.1], [1060.3, -1396.5],
    [1036.2, -1396.9], [1012.1, -1397.3], [988, -1397.5], [963.8, -1397.6], [939.6, -1397.5], [915.3, -1397.3], [890.9, -1396.9], [866.5, -1396.5], [842.1, -1396.1], [818, -1396], [794, -1396], [770, -1396], [746, -1396], [722, -1396], [698.1, -1397.4], [674.5, -1401.5],
    [650.9, -1406.6], [627.3, -1411.3], [603.6, -1415.3], [579.8, -1418.6], [556, -1421.7], [532.1, -1425.1], [508.1, -1429.4], [484.1, -1435.1], [460.1, -1442.1], [436.1, -1450.1], [412, -1458.2], [388, -1465.2], [364, -1470.2], [340, -1472.4], [316, -1471.4], [292, -1467.6],
    [268, -1462.1], [244, -1456.3], [220, -1451.3], [196, -1448.2], [172, -1447.3], [148, -1448.3], [124, -1449.8], [100, -1450], [76, -1450], [52, -1450], [28, -1450], [4, -1450], [-20, -1449.9], [-44, -1450.2], [-68, -1451.6], [-92, -1454.7],
    [-116.1, -1459.7], [-140.1, -1466.4], [-164.1, -1474], [-188.2, -1481.8], [-212.2, -1488.9], [-236.1, -1494.6], [-260, -1498.6], [-283.8, -1501], [-307.4, -1502.2], [-330.8, -1502.4], [-354.1, -1502], [-377.2, -1501.2], [-400.4, -1500.4], [-424, -1500], [-448, -1500], [-472, -1500],
    [-496, -1500], [-520, -1500], [-544, -1499.9], [-567.8, -1499.6], [-591.7, -1499.3], [-615.7, -1499.4], [-639.7, -1500.7], [-663.4, -1503.7], [-686.4, -1509.4], [-708, -1518.3], [-727.5, -1530.8], [-744.3, -1546.9], [-757.6, -1566], [-767.6, -1587.5], [-774.2, -1610.6], [-778.2, -1634.7],
    [-780.3, -1659.3], [-781.5, -1684.2], [-782.8, -1709.1], [-785, -1733.9], [-788.9, -1758.7], [-794.9, -1783.3], [-803.2, -1807.7], [-813.7, -1831.8], [-826.6, -1855.3], [-841.8, -1878], [-859.7, -1899.4], [-880.1, -1919.3], [-903, -1937.3], [-927.9, -1953.4], [-954.3, -1967.2], [-981.2, -1978.2],
    [-1007.7, -1985.3], [-1032.2, -1987], [-1058, -1978.4], [-1070, -1955], [-1070, -1930], [-1070, -1905], [-1070, -1880], [-1070, -1855], [-1066.4, -1830.3], [-1058.7, -1805.8], [-1048.1, -1781.6], [-1036.1, -1757.6], [-1023.7, -1733.6], [-1012, -1709.7], [-1001.7, -1685.8], [-993.2, -1661.9],
    [-987, -1637.9], [-982.7, -1614], [-980, -1590], [-978.2, -1566], [-976.7, -1542], [-974.8, -1518], [-972.3, -1494], [-968.9, -1470], [-964.9, -1446], [-961, -1422], [-958.3, -1397.9], [-957.8, -1373.9], [-960.6, -1349.9], [-967.3, -1325.9], [-978.7, -1302], [-994.6, -1278.1],
    [-1014.4, -1254.3], [-1036.4, -1230.6], [-1058.6, -1207], [-1078.5, -1183.4], [-1093.2, -1159.8], [-1100, -1136], [-1100, -1112], [-1100, -1088], [-1100, -1064], [-1100, -1040], [-1100, -1016], [-1099.9, -991.6], [-1100.4, -967.1], [-1101.9, -942.6], [-1104.9, -918.2], [-1109.8, -893.9],
    [-1116.8, -869.7], [-1125.8, -845.7], [-1136.2, -822], [-1147.4, -798.5], [-1159.1, -775.4], [-1170.5, -752.7], [-1181.2, -730.4], [-1190.8, -708.2], [-1200, -686], [-1209.2, -663.8], [-1219.8, -641.6], [-1233.5, -619.2], [-1248.6, -596.5], [-1263.2, -573.4], [-1276.2, -549.9], [-1286.7, -526.2],
    [-1294.2, -502.4], [-1298.7, -478.4], [-1300.4, -454.5], [-1299.8, -430.7], [-1297.2, -406.9], [-1292.9, -383.2], [-1287.5, -359.5], [-1281.9, -335.6], [-1277.4, -311.4], [-1276, -286.7], [-1276, -261.7], [-1276, -236.7], [-1276, -211.7], [-1274.5, -187.4], [-1256.9, -164.7], [-1235.4, -155.3],
    [-1210.3, -152.2], [-1184.1, -155.3], [-1158.6, -164.1], [-1135.1, -178.1], [-1114.1, -196.3], [-1095.9, -217.5], [-1080.1, -240.8], [-1066.2, -265.2], [-1053.6, -290.3], [-1041.9, -315.6], [-1030.6, -340.9], [-1019.5, -366.2], [-1008.5, -391.4], [-997.2, -416.5], [-985.6, -441.4], [-973.4, -465.8],
    [-960.1, -489.4], [-945.5, -511.7], [-929.1, -531.9], [-910.7, -549.2], [-890.3, -563], [-868.2, -573], [-844.9, -579.4], [-820.7, -583.1], [-796, -584.7], [-771, -585.2], [-746.3, -585.1], [-722, -585], [-698, -585], [-674, -585], [-650, -585],
]
export const ESTACIONES = ISLA ? [
    { name: 'El Refugio', donde: 'tu pueblo', x: 2, z: 48.5 },
    { name: 'Villa del Lago', donde: 'la orilla del lago', x: 256, z: 50 },
    { name: 'Iron Bay', donde: 'la bahía, al otro lado del monte', x: 751, z: -91 },
] : [
    { name: 'Eastgate', donde: 'la Línea de la Isla, al este', x: 1084, z: -222 },
    { name: 'Open Plains', donde: 'Los Llanos', x: 1600, z: -232 },
    { name: 'Copper Bend', donde: 'la Sierra Rubia', x: 1392, z: -700 },
    { name: 'Canyon Rim', donde: 'el Gran Cañón', x: 1390, z: -1450 },
    { name: 'North Neck', donde: 'el Istmo del Norte', x: 770, z: -1396 },
    { name: 'White Peak', donde: 'Nevada Alta', x: 60, z: -1450 },
    { name: 'Timber Bay', donde: 'la Bahía de la Madera', x: -480, z: -1500 },
    { name: 'Redwood', donde: 'Secuoya', x: -1070, z: -1905 },
    { name: 'Westwind', donde: 'las praderas de Poniente', x: -1100, z: -1080 },
    { name: 'Heron Swamp', donde: 'La Ciénaga', x: -1276, z: -245 },
    { name: 'Westgate', donde: 'la Línea de la Isla, al oeste', x: -690, z: -585 },
]
// en cada estación la vía se parte en dos, para que se crucen los trenes: PLANO metros rectos a cada lado y otros tantos de cambio
export const LADO = 2.3, PLANO = 42, CAMBIO = 24, PATIO = 46

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
export const TRAZA = (() => { const c = new THREE.CatmullRomCurve3(POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'); c.arcLengthDivisions = 9000; const n = Math.round(c.getLength()); return c.getSpacedPoints(n) })()
TRAZA.open = true // no es un circuito
export const LARGO = TRAZA.length - 1
// a qué metro queda cada estación
for(const e of ESTACIONES) { let d = 1e9; TRAZA.forEach((p, i) => { const q = Math.hypot(p.x - e.x, p.z - e.z); if(q < d) { d = q; e.s = i } }) }
export const TRAMOS = ESTACIONES.slice(0, -1).map((a, i) => ({ i, a, b: ESTACIONES[i + 1], largo: ESTACIONES[i + 1].s - a.s }))

// punto del eje y su dirección a s metros del principio
export function eje(s, out = {})
{
    const k = Math.min(LARGO - 1e-4, Math.max(0, s)), i = Math.floor(k), t = k - i, a = TRAZA[i], b = TRAZA[i + 1], p = TRAZA[Math.max(0, i - 1)], q = TRAZA[Math.min(LARGO, i + 2)]
    let tx = (b.x - p.x) * (1 - t) + (q.x - a.x) * t, tz = (b.z - p.z) * (1 - t) + (q.z - a.z) * t; const l = Math.hypot(tx, tz); tx /= l; tz /= l
    out.x = a.x + (b.x - a.x) * t + (s - k) * tx; out.z = a.z + (b.z - a.z) * t + (s - k) * tz; out.tx = tx; out.tz = tz; return out
}
// la estación más próxima a ese metro, y lo que se aparta allí cada vía del eje
export function cerca(s) { let best = 0; for(let i = 1; i < ESTACIONES.length; i++) if(Math.abs(ESTACIONES[i].s - s) < Math.abs(ESTACIONES[best].s - s)) best = i; return best }
export function aparta(s) { const i = cerca(s), u = s - ESTACIONES[i].s; return (i === 0 && u < 0) || (i === ESTACIONES.length - 1 && u > 0) ? LADO : LADO * (1 - smooth(PLANO, PLANO + CAMBIO, Math.abs(u))) }
// punto de una de las dos vías. lado: 1 (a la derecha de la marcha hacia la última estación) o -1
export function via(s, lado, out = {}) { eje(s, out); const o = aparta(s) * lado; out.x -= out.tz * o; out.z += out.tx * o; return out }

// las dos vías, metro a metro
export const PISTAS = [1, -1].map(lado => { const l = TRAZA.map((_, i) => { const p = via(i, lado); return new THREE.Vector3(p.x, 0, p.z) }); l.open = true; return l })

// ── lo que pide cada metro de vía y lo que cuesta
export const MATERIAL = { grava: 0.4, viga: 0.22, carril: 0.08, clavos: 0.5 }, PERMISO = ISLA ? 40 : 80, BILLETES = 30 // balasto, traviesas, carril y escarpias
export const pedido = (t) => Object.fromEntries(Object.entries(MATERIAL).map(([k, v]) => [k, Math.round(t.largo * v)]))
// tender un metro lleva lo suyo: la cuadrilla cobra a destajo (DESTAJO $ el metro), tarde lo que tarde
export const DESTAJO = ISLA ? 0.5 : 0.9, turnosDe = (t) => Math.round(t.largo * 0.45)
