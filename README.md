# MODO — Catálogo mayorista (MVP)

Nombre provisional: MODO. Proyecto Next.js + Tailwind + TypeScript, preparado para Supabase y Vercel. Sin pagos en línea, sin registro de clientes. Las imágenes originales y los costos, marcas y existencias de demostración **no representan el inventario real del proveedor**.

## 1. Probar en tu computadora (Windows / VS Code)

1. Instala Node.js 24 LTS desde https://nodejs.org/ y Visual Studio Code.
2. Descomprime el ZIP en una carpeta, por ejemplo `C:\\Proyectos\\modo-mvp`.
3. Abre esa carpeta en VS Code (Archivo > Abrir carpeta).
4. Abre Terminal > Nueva terminal y ejecuta estos comandos, uno a la vez:

```bash
npm ci
npm run dev
```

5. Abre http://localhost:3000 en tu navegador.
6. En otra pestaña entra directamente a http://localhost:3000/admin. No existe enlace público de login.

Credenciales de demostración (solo localhost):
- Correo: `admin@demo.local`
- Contraseña: `modo-demo-2027`

El modo local persiste los productos, inventario, pedidos y fotos en la carpeta oculta `.demo/`, que nunca se sube a GitHub. Para recuperar los datos iniciales, detén el servidor y elimina esa carpeta (esto borra los pedidos y cambios locales). No uses las credenciales de demo en producción.

## 2. Qué puedes probar

- Elige Stock, Bajo pedido, Paq. emprendedor o Mayoreo.
- Filtra por marca/categoría; elige talla, color y cantidad.
- Confirma el pedido: obtendrás un código único.
- Entra a /admin, abre Pedidos y busca el código.
- Cotiza un pedido de mayoreo desde la ventana de detalle.
- Edita canales, productos, stock por variante y fotografías.
- Cancela un pedido de stock para liberar las piezas reservadas.

Los precios públicos son incrementos sobre el costo: con $200 de costo, Stock = $500, Bajo pedido = $450, Emprendedor = $420. En Mayoreo no se envía ningún campo monetario al visitante. El carrito envía solo identificadores y cantidades, y el servidor devuelve la vista de importes cuando corresponde. La cotización de mayoreo parte del costo congelado al crear el pedido y se registra una sola vez.

## 3. Conectar Supabase (siguiente fase)

El modo local es para probar. Para publicar, es obligatorio configurar Supabase; en Vercel el modo demo se desactiva.

1. Crea un proyecto nuevo y vacío en https://supabase.com.
2. Abre SQL Editor. Pega y ejecuta una única vez el contenido completo de `supabase/migrations/001_catalog.sql`.
3. En Authentication > Users crea el usuario administrador con tu correo y contraseña segura. Desactiva el registro público si no lo necesitas.
4. Copia el UUID del usuario y ejecuta en el SQL Editor, reemplazando el valor:

```sql
insert into public.admins(user_id) values ('UUID-DEL-USUARIO');
```

5. Copia `.env.example` a `.env.local` y proporciona las credenciales del proyecto:
   - SUPABASE_URL: URL del proyecto.
   - SUPABASE_ANON_KEY: clave anon de Supabase (legacy, si corresponde).
   - SUPABASE_SERVICE_ROLE_KEY: clave privada service_role (legacy, si corresponde).
   - WHATSAPP_NUMBER: número de tu negocio con código de país, sin espacios ni +.
6. Reinicia el servidor. Entra a /admin con las credenciales que creaste. La base de producción empieza sin productos; los puedes registrar en administración.
7. Antes de publicar, prueba la conexión real, permisos, bloqueo de acceso directo a las tablas, autenticación y generación simultánea de pedidos. Las migraciones SQL y el SDK están incluidos; todavía no se han conectado a un proyecto real de Supabase.

**Nunca** añadas las claves de servicio a una variable con prefijo NEXT_PUBLIC_, scripts de navegador, capturas de pantalla o commits. El servidor es el único que accede a la base y calcula precios. Las tablas tienen RLS y no se conceden permisos a clientes anónimos o autenticados. El administrador autorizado ve sus costos en pantalla y puede introducirlos. Las imágenes son públicas; no subas información privada al bucket.

Sesión admin: cookie HttpOnly, SameSite Strict, Secure en producción, comprobación de usuario y lista privada de administradores; duración máxima de una hora en esta versión, sin renovación automática. Cierra sesión al terminar.

## 4. Catálogo de Chunchi Mayorista

Revisamos públicamente las colecciones de camisetas y gorras y recopilamos una pequeña muestra de SKU y precios publicados. Consulta `scripts/supplier-sample.json`.

El importador opcional consulta la API pública WooCommerce Store API (si el proveedor permite el acceso):

```bash
npm run import:catalog -- --limit=20
```

Se genera `catalog-import.json` con las referencias públicas, moneda, precio publicado, categoría y atributos disponibles; no descarga ni publica las fotos ni considera el precio publicado como tu costo. El acceso directo al endpoint estuvo bloqueado desde el entorno de construcción, así que la ejecución contra el sitio aún no está validada. No se intentan eludir restricciones. Debes comprobar tus costos en MXN, existencias y disponer de permiso para usar fotos antes de cargar el catálogo. La carga masiva automática a Supabase queda para una fase posterior, después de validar los datos.

## 5. GitHub y Vercel

No se creó ni se modificó ningún repositorio existente. Para continuar, crea un repo privado nuevo y sube esta carpeta desde VS Code o GitHub Desktop; la carpeta ya incluye `.gitignore`. No subas `.env.local`, `.demo`, `node_modules` ni `.next`.

En Vercel, importa el repo, selecciona Next.js y configura las variables de Supabase/WhatsApp en Settings > Environment Variables. No publiques la demo. Primero confirma la conexión de Supabase y revisa los controles de producción.

## 6. Pruebas

```bash
npm run typecheck
npm test
npm run build
```

Con el servidor local iniciado puedes ejecutar también `npm run test:api` para probar el flujo de una base de demostración. El script crea, cotiza y cancela pedidos de prueba, carga una fotografía, crea/desactiva un producto y cambia/restaura el mínimo de Stock; no lo ejecutes en producción.

Verificación realizada: compilación y TypeScript correctos; 7 pruebas unitarias, prueba de API local y recorrido de navegador (inicio, catálogo, carrito, pedido, login, búsqueda administrativa, mayoreo y vista móvil). La migración se ensayó con PostgreSQL embebido, incluyendo reserva, bloqueo de edición de stock desactualizado, cotización y cancelación. No es una conexión a Supabase alojado.

Decisiones MVP:
- Un pedido pertenece a un solo canal; mínimo sobre todas las piezas.
- Stock reserva existencias en cuanto se genera el código; cancelar desde administración devuelve las piezas. Bajo pedido, emprendedor y mayoreo no descuentan inventario de Stock.
- Los precios y costos unitarios, nombres y SKU se congelan en los pedidos. Las cotizaciones mayoreo quedan irreversiblemente registradas.
- El catálogo usa fotografías originales de ejemplo y marcas ficticias, con un importe ilustrativo en pesos mexicanos.
- No hay cobro, envíos, creación de cuentas de clientes, ni catálogo masivo automático.
- Sin número de WhatsApp configurado se abre compartir por WhatsApp, no un chat dirigido a tu número.
- En demo local, los archivos JSON son adecuados solo para una instancia de prueba. Supabase usa operaciones SQL atómicas y validaciones de stock/precio concurrentes.
- Antes del uso comercial: establecer limitación de solicitudes y caducidad de reservas abandonadas para evitar pedidos automatizados, añadir paginación de catálogo y pedidos para volúmenes grandes, y verificar despliegue real. No es todavía una tienda lista para producción a gran escala.
