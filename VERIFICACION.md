# Verificación de la entrega · Happy Wok v1

## Comprobado en esta entrega
- Compilación Node/Nitro correcta y comprobación de tipos sin errores.
- 44 pruebas aprobadas: carta completa (46 platos, 13 arroces, sin Punta Gorda, ids únicos), precios Medio/Grande, opciones del Ejecutivo, mensaje de WhatsApp, Dashboard, ingeniería de menú, roles, sincronización de carta, QR y persistencia del carrito.
- Base MariaDB temporal: `import.sql` en base vacía y `update.sql` ejecutado dos veces sin errores. La suscripción de ejemplo queda creada y no hay pagos heredados.
- Pedido completo en Chromium móvil (390 px): Costeño Grande desde el carrusel, Ejecutivo (Antioqueño + Pollo Mielmostaza) desde la tarjeta, Limonada cerezada desde la carta, domicilio y Nequi. Se guardó en MySQL antes de salir a WhatsApp ($78.000), con el tamaño y las elecciones correctas. La salida a WhatsApp fue interceptada: no se envió ningún mensaje real.
- El servidor rechaza carritos alterados: Ejecutivo sin arroz, acompañante inexistente, precio cambiado y plato con tamaño sin indicar. Ninguno se guardó.
- Panel: ingreso con contraseña de prueba, Editar menú en vista de tarjetas y vista clásica, edición de precio y costo Grande guardada en MySQL, temas Happy Wok, oscuro y claro, Dashboard con el pedido de prueba (Medio y Grande como platos separados), Equipo y accesos, y Suscripción. Sin errores de JavaScript.
- Sitio público revisado a 1280 px y 390 px: sin desborde horizontal ni errores de consola. Animaciones de scroll comprobadas (parallax, sección fija de 3 pasos, foto que crece, carrusel horizontal, apariciones) y tema oscuro.
- Los datos de prueba (base, contraseña, pedido) no se incluyen en el ZIP.

## Pendiente de comprobar en destino
- Instalación en Hestia, certificado, DNS/Cloudflare, SMTP y salida real a la aplicación WhatsApp desde un iPhone y un Android físicos.
- Fechas reales de la suscripción (la de `import.sql` es de ejemplo) y credenciales Wompi.
- Fotos reales de cada plato: hoy solo 4 fotos son del restaurante; el resto usa ilustraciones de la marca.
- Límite de peticiones propio no implementado: configurar protección de intentos repetidos en Cloudflare/Hestia antes de publicar.
- No garantiza invulnerabilidad, indexación, posiciones en buscadores ni menciones de IA.

## v2 · Comprobado
- 49 pruebas aprobadas (nuevas: datos de prueba reproducibles, horario 10 a. m. – 8 p. m., totales, precios y elecciones del Ejecutivo; QR por defecto a /carta; precios de planes). Tipos sin errores y compilación correcta.
- `update.sql` ejecutado dos veces sobre la base de v1: agrega `orders.is_demo` y conserva cuentas, carta y pedidos.
- Super Admin en MariaDB temporal: carga de 829 y 845 pedidos de prueba (60 días), borrado solo de prueba (el pedido real se conservó), borrado total rechazado con contraseña incorrecta. La pestaña no aparece para otros roles y el servidor exige rol SuperAdmin en cada acción.
- Dashboard lleno con datos de prueba, incluida la ingeniería de menú (usa el costo registrado en cada venta cuando el plato no tiene costo en la carta) y aviso de datos de prueba.
- /carta en escritorio y celular (390 px) sin desborde ni errores; enlace directo a categoría abre la categoría; «Ver la carta» navega a /carta.
- Pagos y Suscripción revisados en tema Happy Wok a 1280 y 390 px.

## v2.1 · Comprobado
- 53 pruebas automáticas, TypeScript y compilación sin errores.
- Con MariaDB y navegador: Menú + Landing normal; Solo menú → `/` abre `/carta` sin enlaces de landing; Solo landing (Esencial) → `/carta` vuelve a `/`, sin carrito ni botones de agregar, 5 botones de WhatsApp; Pro con «landing» queda como Menú + Landing.
- Guardar desde Super Admin actualiza la base y la pestaña Suscripción (modalidad, precio, insignia de regalo, catálogo con $1.150.000 / $2.150.000 / $2.650.000).

## v2 · Pendiente
- Verificación en dos pasos (2FA) para «Borrar todos los pedidos».
- Imágenes hiperrealistas (se integran cuando estén generadas).

## v3 · Fase 1 · Comprobado
- 69 pruebas automáticas (códigos, propina, cobro mixto, resumen de caja, estados de cocina, tickets y bytes ESC/POS), TypeScript y compilación sin errores.
- `update.sql` ejecutado dos veces sobre una base existente e instalación nueva con `import.sql`.
- Recorrido completo en navegador con MariaDB: pedido a domicilio con propina 10 % (código y propina en el WhatsApp) y pedido en mesa; caja abre con base, confirma por código y por tarjeta, envía comandas, cobra mixto (efectivo contra entrega + tarjeta) y efectivo con cambio; cocina mueve estados; domiciliario ve lo que debe cobrar y entrega; liquidación; cierre con sobrante $0.
- Conector probado con impresoras de red simuladas: 7 tickets correctos (2 comandas en la impresora de cocina; comprobantes, despacho, liquidación y cierre en la de caja), con corte y apertura de cajón. Rechaza sitios no autorizados.
- Pendiente de probar en el sitio real: el `.exe` en un Windows con la impresora térmica del cliente.

## v5.4 · Cobros y contacto · Comprobado
- 122 pruebas automáticas. TypeScript y compilación sin errores.
- Navegador (Edge): guardar contacto y cuentas y verlos en Suscripción, Pagos y el aviso de WhatsApp; método oculto rechazado por el servidor; guardar sin sesión rechazado; WhatsApp inválido rechazado; frase corta de Pro; restaurar valores de fábrica. Sin desborde a 1280, 390 y 360 px.
- Sin comprobar en navegador: el nombre del proveedor dentro del PDF descargado.

## v5.3 · Menú lateral y Marca · Comprobado
- 116 pruebas automáticas. TypeScript y compilación sin errores.
- Navegador (Edge): las 8 secciones del menú; cambiar toda la marca y verla en web, carta, panel y títulos; tema oscuro; guardar sin sesión es rechazado; restaurar valores de fábrica. Sin desborde a 1280, 390 y 360 px.

## v5.2 · Precios y descripciones de los planes · Comprobado
- 109 pruebas automáticas. TypeScript y compilación sin errores.
- Navegador (Edge): Suscripción, Módulos y Pagos con los precios nuevos, sin desborde a 1280, 390 y 360 px. En Digital Esencial los módulos salen bloqueados y el servidor también los rechaza.

## v5.1 · Planes y precios · Comprobado
- 108 pruebas automáticas (+ valores de fábrica, datos inválidos, cobro con precios guardados, paquete, avisos e historial). TypeScript y compilación sin errores.
- `update.sql` dos veces sobre la base con collations mezcladas (`pricing_log.changed_by` queda igual a `accounts.id`) y `schema.sql`/`import.sql` en bases nuevas.
- Navegador (WebKit): cambiar mensualidad de Pro, precio del paquete y descuento anual; Pagos muestra $200.000/mes y $1.920.000 por 12 meses; un pago por Nequi queda registrado por $1.920.000; Suscripción y Módulos con los valores nuevos; historial; restaurar valores de fábrica. Sin desborde a 1280, 360 y 390 px.

## v5.0 · Fase 3 · Facturación electrónica · Comprobado
- 101 pruebas automáticas (+ impuesto incluido y totales, documento para Factus, cliente con NIT/CC, nota crédito, resolución y avisos, bloque del comprobante con CUFE y QR en ESC/POS y navegador, cifrado de credenciales). TypeScript y compilación sin errores.
- `update.sql` dos veces sobre la base de prueba y `schema.sql`/`import.sql` en bases nuevas; `einvoices` con la collation de `receipts`.
- Navegador (WebKit, escritorio y 360 px, sin desborde) contra un servidor local que imita la API V2 de Factus: credenciales cifradas en la base, probar conexión y elegir rangos, pedido facturado como consumidor final, mesa con NIT y correo, proveedor caído (pendiente, cola en Caja, reintento), cliente rechazado (motivo visible, la venta sigue), anulación con nota crédito.
- Pendiente: probar contra el sandbox real de Factus con credenciales (confirmar la ubicación del QR y el formato de los errores en sus respuestas) y en la impresora térmica real.

## v4.3 · Comprobado
- 89 pruebas automáticas (+ límites por rol y límites editados). TypeScript y compilación sin errores.
- Navegador (WebKit/iPhone 360 px y escritorio, sin desborde): Super Admin guarda los límites; Equipo muestra el uso por rol y marca «(completo)»; el servidor rechaza una cajera de más aunque se fuerce la petición; ya no aparecen los avisos del nombre.

## v4.2 · Comprobado
- 88 pruebas automáticas (+ propinas del cierre, firma y ajuste del ticket al papel, permisos de la cajera). TypeScript y compilación sin errores.
- `update.sql` ejecutado dos veces sobre una base como la de producción que ya tenía cuentas de mesero (antes fallaba) y sobre una v3.2; `schema.sql` e `import.sql` en bases nuevas. Collations: `display_name` y `kitchen_alerts.created_by/seen_by` como `accounts.id`; el resto como sus tablas.
- Navegador (Chromium y WebKit/iPhone, 320-390 px y escritorio, sin desborde en ninguna pestaña de ningún rol): carrito vacío y Landing tras enviar; nombres en Equipo y Mi cuenta; cajera solo «Hoy» y sin QR; Cobrar → Entregado del domiciliario (con y sin comprobante); prellenado del medio en caja; ventana de liquidación e impresión; alerta de cocina en caja y mesero, «Marcar agotado»; mesas 7 + 8 unidas; carta con fotos, detalles y aviso al agregar; vista clásica; cierre con bitácora y propinas, ticket con firma que cabe en 80 mm.
- Pendiente: probar en la impresora térmica real del cliente.

## v4 · Fase 2 · Mesero · Comprobado
- 84 pruebas automáticas (69 anteriores + zonas de mesas, estado del mapa, rondas, saldo, partes iguales, cobro por platos, rol mesero, QR con `?mesa=`, tickets de comanda, precuenta y comprobante por partes, logo solo en el comprobante e identificadores sin https). TypeScript y compilación sin errores.
- `update.sql` ejecutado dos veces sobre una base que imita producción (MariaDB 11.4 con collations mezcladas: cuentas en uca1400, pedidos y caja en unicode_ci) y sobre una instalación nueva. `table_tabs.waiter_id` y `orders.waiter_id` quedan con la collation de `accounts.id`.
- Recorrido en navegador con MariaDB 11.4:
  - SuperAdmin configura las zonas.
  - El mesero, en celular de 360 y 390 px, abre una mesa, arma la ronda con tamaño, arroz, acompañante y nota, y la envía. La comanda se imprime sola en caja.
  - Caja marca la ronda terminada y el mesero recibe «plato listo». Después: segunda ronda, «pidió la cuenta», cambio de mesa, unión de mesas y liberar mesa.
  - Caja imprime la precuenta y cobra en 2 partes iguales (efectivo con propina y tarjeta). Los comprobantes muestran «Parte n» y el saldo. La mesa queda libre.
  - Anular un comprobante reabre la mesa.
  - Con pantalla de cocina: la ronda aparece como «MESA 20 · R1» y el aviso llega al mesero.
  - Cliente desde el QR de la mesa 20: la mesa ya está marcada y aparece en el WhatsApp. Caja lo suma a la cuenta de la mesa.
  - Sin desborde horizontal a 360/390 px y sin errores en consola.
- Probado también desde un celular real en la red local por http (sin https): el panel del mesero y el carrito funcionan sin `crypto.randomUUID`.
- Pendiente en destino: probar con los celulares reales de los meseros y con la impresora de cocina del cliente (incluido el logo del comprobante en la térmica).
