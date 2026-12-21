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

