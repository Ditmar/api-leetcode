# PistonCodeRunner: pruebas locales

La prueba reproducible usa la implementación real de `PistonCodeRunner` compilada en `dist/`, no un doble ni respuestas HTTP simuladas.

## Preparación

Usar la configuración X-004 de `leetcode-spa`, rama `feature/leetcode-x-004`: `docs/poc/piston/compose.yaml`, `poc.mjs`, `runtimes.json` y los reportes de esa rama. La imagen está fijada por digest y Piston se publica solo en `127.0.0.1:2000` con red de código desactivada.

```powershell
docker info
docker compose -f ..\leetcode-spa\docs\poc\piston\compose.yaml up -d
docker compose -f ..\leetcode-spa\docs\poc\piston\compose.yaml ps
node ..\leetcode-spa\docs\poc\piston\poc.mjs install
node ..\leetcode-spa\docs\poc\piston\poc.mjs check
npx prisma generate
npm run build
$env:API_HEALTH_URL = "http://127.0.0.1:3000/health/live"
$env:PISTON_URL = "http://127.0.0.1:2000"
node scripts/piston-integration.mjs
```

El script valida runtimes y JavaScript/Python, consulta `/health/live` antes y después de cada prueba y escribe `docs/evidence/piston-integration.local.json`. Sus seis categorías de abuso son bucle infinito, salida excesiva, memoria, procesos acotados, red y filesystem. El archivo señuelo del host es temporal y no contiene datos sensibles.

Los límites efectivos observados del contenedor X-004 fueron: compilación 10 s, ejecución 3 s, CPU de ejecución 3 s, memoria de ejecución 256 MiB, memoria de compilación 512 MiB, salida del servidor 16 KiB por stream, 64 procesos, 256 archivos abiertos, 10 MiB por archivo, red deshabilitada y un trabajo concurrente. El adaptador además limitó el código a 64 KiB y el timeout HTTP a 20 s. La imagen fue `ghcr.io/engineer-man/piston@sha256:2f66b7456189c4d713aa986d98eccd0b6ee16d26c7ec5f21b30e942756fd127a`; runtimes observados: JavaScript `20.11.1` y Python `3.12.0`.

La ejecución local no certifica el futuro entorno CD-018. En particular, la prueba de salida masiva produjo `time_limit_exceeded`/`SIGKILL` antes de stdout; se conserva como resultado no concluyente y no se presenta como cumplimiento demostrado del límite de salida.
