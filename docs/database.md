# Base de datos y migraciones (Prisma)

## Reglas principales

1. **Nunca edites una migración que ya fue aplicada** en cualquier entorno (ppd, prod o una base compartida). Si te equivocaste, crea una migración nueva que lo corrija.
2. **Nunca uses `prisma db push` en ppd o prod.** Deja la base sin historial y hace que el historial no coincida con la base real.
3. **Lee siempre el SQL generado antes de hacer commit.** Busca especialmente `DROP TABLE`, `DROP COLUMN` y `ALTER ... TYPE`.
4. **Haz un backup antes de cualquier cambio en ppd o prod** y compara los conteos de filas antes y después.
5. **Ninguna migración debe borrar tablas que contengan datos.**
6. **Revisa la migración de otras ramas antes de integrarla.** Si dos ramas crean las mismas tablas, una base limpia falla con "table already exists".

## Cómo cambiar el esquema

1. Edita `prisma/schema.prisma`.
2. Genera la migración en local, con un nombre descriptivo:

   ```bash
   npm run prisma:migrate -- --name <nombre_descriptivo>
   ```

   (equivale a `npx prisma migrate dev --name <nombre_descriptivo>`).

3. Revisa el archivo `migration.sql` creado en `prisma/migrations/`.
4. Haz commit del cambio de `schema.prisma` y de la carpeta de la migración juntos.
5. En ppd y prod la migración se aplica con `npx prisma migrate deploy`. El `Dockerfile` lo ejecuta cada vez que arranca el contenedor.

## Cómo nombrar las migraciones

- Usa verbos en minúscula con guiones bajos que digan qué hace el cambio: `add_courses_and_enrollments`, `add_index_to_submissions`, `rename_user_email_column`.
- No uses nombres genéricos como `init`, `update` o `fix`, ni dejes la migración sin nombre.
- Un cambio lógico por migración.

## Historial actual: baseline

El historial anterior fue modificado a mano:

- Había tres migraciones con nombre `init` o equivalente (dos `init` y una sin nombre).
- `20251128214047_init_complete` empezaba con `DROP TABLE IF EXISTS` sobre `answers`, `submissions`, `test_sessions`, `questions`, `tests`, `companies` y `users`, y borraba los tipos `QuestionType` y `DifficultyLevel`.
- Otras migraciones creaban tablas con un nombre (`User`) y otras posteriores las borraban.

En una base nueva, un reset o una base a medio migrar, eso podía borrar datos.

Se reemplazó por **una sola migración baseline**, generada desde `schema.prisma`:

```bash
npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script
```

- `prisma/migrations/20261105000000_baseline/` crea el esquema completo (19 tablas) y no contiene ningún `DROP`.
- El historial anterior se conserva solo como referencia en `prisma/legacy_migrations/`. Prisma no lo lee y **no debe ejecutarse nunca**.

> Si regeneras un baseline, redirige solo la salida del comando al archivo y revisa que la primera línea sea `-- CreateTable`. Algunos mensajes de la herramienta pueden colarse en el archivo y romper la migración.

## Base nueva o reiniciada

```bash
npx prisma migrate deploy
```

Crea el esquema completo con el baseline. Para comprobarlo:

```bash
npx prisma migrate status
```

Debe decir `Database schema is up to date!`.

## Bases que ya existen (ppd y prod)

Estas bases ya tienen las tablas. **No ejecutes el baseline sobre ellas.** Primero se debe verificar que su estructura coincida con `schema.prisma` y luego marcar el baseline como aplicado.

Orden obligatorio:

1. Realizar un backup de la base.
2. Guardar el conteo de filas de las tablas principales.
3. Listar el historial actual:

   ```sql
   SELECT migration_name FROM _prisma_migrations;
   ```

4. Verificar que la estructura existente coincida con el esquema actual.
5. Ejecutar:

   ```bash
   npx prisma migrate resolve --applied 20261105000000_baseline
   ```

6. Ejecutar `npx prisma migrate status` y confirmar que no hay migraciones pendientes.
7. Volver a contar las filas y comparar con el paso 2.

**Importante:** el `Dockerfile` ejecuta `prisma migrate deploy` al iniciar el contenedor. Si se despliega este cambio en ppd o prod antes de marcar el baseline como aplicado, el contenedor intentará crear tablas que ya existen y no arrancará.

**Registros de migraciones anteriores:** si `_prisma_migrations` todavía contiene registros de las migraciones antiguas, Prisma puede indicar que están aplicadas pero que sus carpetas ya no existen localmente. Estos registros pueden permanecer después de marcar el baseline como aplicado. No los elimines manualmente; cualquier limpieza o regularización del historial debe coordinarse con el responsable del entorno.

## Bases locales existentes

Si ya tienes una base de datos local creada con las migraciones antiguas, debes tener en cuenta que el nuevo baseline intenta crear el esquema completo.

Si quieres conservar tus datos, no ejecutes `migrate deploy` directamente. Primero marca el baseline como aplicado:

```bash
npx prisma migrate resolve --applied 20261105000000_baseline
```

Si no necesitas conservar los datos locales, puedes eliminar el volumen de Docker y levantar nuevamente la base de datos para que se cree desde cero con el baseline.

**Importante para el equipo:** antes de integrar este cambio, se debe comunicar que las bases locales existentes necesitan marcar el baseline como aplicado o recrearse si no se requieren sus datos. Esto evita que `prisma migrate deploy` intente crear tablas que ya existen.

## Migraciones de otras ramas

Antes de integrar una rama que agregue una migración:

1. Actualiza tu rama con `next`.
2. Lee el `migration.sql` nuevo. No debe crear tablas que ya existan en el baseline ni contener `DROP` sobre tablas con datos.
3. Prueba en una base limpia:

   ```bash
   npx prisma migrate deploy
   npx prisma migrate status
   ```

## API-015: migración de selecciones

La migración valida las definiciones MCQ antes del cambio y se revierte si
detecta claves mal formadas, opciones que no existen o colisiones tras
normalizar. Revisa cualquier pregunta que el SQL identifique antes de
reintentar. PostgreSQL y JavaScript eliminan el mismo conjunto de espacios
Unicode de los extremos y convierten solo las letras ASCII de a-z a A-Z.
Los demás caracteres se comparan de forma exacta, según su secuencia Unicode.
Por ejemplo, ß y SS siguen siendo IDs distintos. La comparación del SQL usa
la colación C y funciona igual con cualquier configuración regional.

Cada selección histórica no nula se copia como un arreglo de un elemento con
el texto original. NULL pasa a un arreglo vacío. Las preguntas de programación
conservan su código y lenguaje, con modo nulo. Los puntajes y el desglose
histórico se conservan.

La migración reemplaza la columna escalar y requiere una ventana coordinada.
Antes de ejecutarla, ensaya en una base limpia y una copia poblada. Detén el
tráfico y las instancias antiguas, toma un respaldo verificable y registra
conteos y resultados históricos. Aplica la migración con prisma migrate
deploy. La imagen del proyecto también ejecuta ese comando al iniciar.

Antes de reabrir el tráfico, confirma que prisma migrate status indica que
el esquema está al día, compara selecciones y resultados con el respaldo y
prueba una entrega de selección múltiple en el entorno aislado de ensayo.
Si la migración falla, su transacción revierte los cambios de esquema y datos.
Si se necesita volver a la versión anterior tras una migración exitosa, se
debe recuperar también el esquema escalar desde el respaldo o reconciliar el
estado con un plan de reversión. Después de reabrir el tráfico, un arreglo con
varias opciones no se puede representar íntegramente en el esquema escalar.

### Prueba con datos representativos

Con una base PostgreSQL vacía llamada «api015_fixture» en 127.0.0.1,
configura DATABASE_URL con su conexión. Desde la raíz del repositorio:

    npx prisma db execute --schema prisma/schema.prisma --file prisma/migrations/20261105000000_baseline/migration.sql
    npx prisma migrate resolve --applied 20261105000000_baseline
    npx prisma db execute --schema prisma/schema.prisma --file test/tests/infrastructure/fixtures/historical-selections.sql
    npx prisma migrate deploy
    npx prisma migrate status
    npx prisma generate
    $env:API015_FIXTURE_DATABASE_URL = $env:DATABASE_URL
    npm test -- test/tests/infrastructure/selection-persistence.test.ts

Estas pruebas comprueban el backfill, la conservación de los puntajes
históricos y el guardado y la recuperación de una selección múltiple.
