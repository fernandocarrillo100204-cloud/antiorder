# Antiorder — Catálogo mayorista (MODO, marca provisional)

Next.js + Tailwind + Supabase. Catálogo sin cobros en línea, con pedido por código y seguimiento por WhatsApp. La interfaz pública no contiene enlace de acceso administrativo.

## 1. Actualizar y arrancar (Windows / VS Code)

Abre la carpeta del repositorio en VS Code. En Terminal ejecuta:

```powershell
git pull
npm.cmd ci
npm.cmd run dev
```

Abre http://localhost:3000; el panel de administración es http://localhost:3000/admin.
Si no agregas variables de Supabase, se ejecutará una **demo local**, con datos ficticios y sin conexión al proyecto real. Usuario de prueba `admin@demo.local`, contraseña `modo-demo-2027`. Nunca uses estas credenciales en producción. Los cambios de la demo se guardan en `.demo/` y no se sincronizan con Supabase.

## 2. Usar la base real

En el proyecto Supabase Antiorder ya creado, abre Settings > API Keys. Copia `.env.example` como `.env.local`:

```powershell
Copy-Item .env.example .env.local
```

Abre `.env.local` en VS Code y establece:

- `SUPABASE_URL`: URL HTTPS del proyecto.
- `SUPABASE_PUBLISHABLE_KEY`: clave pública/publishable del proyecto.
- `SUPABASE_SECRET_KEY`: clave secreta del proyecto (solo servidor).
- `WHATSAPP_NUMBER`: opcional, número comercial con código de país. Si no lo defines, la aplicación obtiene el número configurado en la tabla privada `catalog_settings`.

También se aceptan las claves legacy `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` si están habilitadas. No utilices NEXT_PUBLIC_, no subas `.env.local` a GitHub y nunca envíes claves secretas por chat. El modo demo se deshabilita si hay configuración Supabase parcial o si se despliega en Vercel.

Reinicia con Ctrl+C y `npm.cmd run dev`. En `/admin`, el propietario con invitación puede pulsar **Activar mi cuenta invitada**, introducir su correo autorizado y crear una contraseña privada de 12 a 72 caracteres. Mantén habilitado Confirm email en Supabase Authentication. Confirma el correo recibido y vuelve a iniciar sesión. Si el servicio de confirmación no permite enviar correo, invita al usuario desde Supabase Authentication > Users. Si creas manualmente una cuenta con auto-confirmación, un propietario del proyecto debe agregar su UUID verificado a la tabla privada admins; no se concederá acceso solo por coincidir un correo auto-confirmado. No otorgues privilegios a terceros. El primer login de un usuario con correo confirmado consume la invitación de la tabla privada `catalog_admin_invites` y agrega su ID a `admins`. Después puedes desactivar el registro público en Supabase.

El proyecto real tiene las migraciones `001_catalog.sql` y `20270101221026_antiorder_production.sql`, ya aplicadas al proyecto Antiorder. Para otra base nueva, aplica ambas en ese orden; **no vuelvas a ejecutar las migraciones sobre el proyecto existente**. Mantén RLS habilitado y no concedas acceso a las tablas comerciales ni los RPC a anon/authenticated. La clave secreta jamás llega al cliente.

## 3. Catálogo

- En **Productos**, revisa costos y disponibilidad antes de seleccionar y activar los borradores.
- En **Importar**, consulta Chunchi por páginas de hasta 20 productos. Permite buscar, seleccionar, guardar borradores y evitar SKU duplicados. Para variantes, obtiene únicamente identificadores y precios verificables en MXN. El importe publicado se toma como costo provisional; confirmar flete, gastos e impuestos con el proveedor.
- En **Productos**, selecciona hasta 5 borradores con referencias de Chunchi y pulsa **Traer fotos (hasta 5)**. Confirma que tienes autorización de uso. Las imágenes se descargan a Storage o a la demo, máximo 4 MB por foto. Si el proveedor bloquea la consulta o una foto no está disponible, no se eluden restricciones; puede subirse manualmente una foto autorizada.
- La opción de JSON admite hasta 100 registros por archivo. No permite publicar o asignar inventario ficticio. La vista previa de Chunchi permanece en el servidor/DB por 15 minutos.
- Los productos importados no habilitan Stock automáticamente; su inventario se inicia en cero.
- Activar o desactivar en lote hasta 100 productos. La tabla de administración muestra 30 registros a la vez; el catálogo público solicita páginas de 48 al servidor.

La base real se ha inicializado con una muestra de 20 referencias reales de consulta previa. Los productos están inactivos, stock cero, con rutas privadas de las fotografías para descargarlas cuando el proveedor permita acceso. No representa el catálogo completo ni disponibilidad actual. No se suben datos del proveedor o costos al repositorio.

## 4. Operación

1. El cliente elige un canal y agrega variantes/cantidades.
2. El servidor valida precios y mínimos, y registra un único pedido. Un reintento con el mismo identificador no reserva dos veces.
3. El cliente recibe un código MZ-XXXXX y puede abrir WhatsApp.
4. Busca el código en administración. Para Stock, pulsa **Confirmar recepción del pedido** cuando el cliente te contacte. La reserva pendiente vence a las 24 horas y se libera al consultar pedidos, Stock o preparar el carrito. No hay pago en línea.
5. Mayoreo se cotiza manualmente usando costos del pedido congelados. No viajan campos monetarios en sus respuestas públicas.

Los porcentajes son incrementos: costo de MXN 200 -> Stock 500, Bajo pedido 450, Paq. emprendedor 420. La confirmación normal de Stock no cambia el precio congelado. Cancelar libera las piezas reservadas.

## 5. Desplegar

En Vercel, importa el repositorio `fernandocarrillo100204-cloud/antiorder`, framework Next.js. Usa un plan con permiso de uso comercial; Hobby está reservado para proyectos personales/no comerciales. Antes de contratar un plan, revisa costos y límites. Configura las tres variables Supabase de la sección 2 como variables de servidor y, opcionalmente, WhatsApp. No publiques una demo ni subas secretos. En Supabase configura Authentication > URL Configuration, Site URL de la página desplegada para la confirmación del correo, y confirma el dominio. Prueba registro/admin, catálogo, reservas, pedidos, fotos y WhatsApp en el despliegue antes de anunciarlo a clientes.

## 6. Pruebas y límites

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

Solo en la demo, con el servidor iniciado puedes ejecutar `npm.cmd run test:api`. No ejecutes las pruebas que modifican datos contra producción.
El SQL se diseñó con funciones exclusivas del rol de servicio, RLS, control de idempotencia de pedidos, límites de solicitudes persistentes y expiración de reservas. No hay tareas de descarga masiva de todo el sitio del proveedor. El ritmo de importación se limita a peticiones pequeñas, con respeto a bloqueos HTTP y autorización del administrador.

Antes de operar comercialmente: verifica precios/datos/permiso de productos, completa las fotos autorizadas, crea el usuario administrador con correo confirmado, realiza la conexión real de la app y pruebas de carga, y verifica el plan/URL de Vercel. En la fase actual, el catálogo público está paginado en base de datos; el panel administra el conjunto de registros y pagina la presentación, por lo que con catálogos muy grandes requerirá paginación administrativa en base de datos.
