# Piston Code Runner Adapter (`API-030`)

## 1. Arquitectura del Adaptador y Flujo de Ejecución

El módulo de ejecución de código sigue los principios de **Clean Architecture** (Arquitectura Hexagonal / Puertos y Adaptadores), desacoplando completamente la lógica de negocio del motor de ejecución subyacente (**Piston API v2 self-hosted**).

### Estructura de Capas

1. **Capa de Dominio (`src/domain/code-runner/code-runner.interface.ts`)**:
   - Define el puerto `CodeRunner` y los contratos puros de dominio (`CodeFile`, `ExecutionLimits`, `RunCodeInput`, `ExecutionStatus`, `StageResult`, `RunCodeResult`) sin dependencias externas de librerías ni protocolos HTTP.
2. **Capa de Configuración (`src/config/config-schema.ts` y `config/`)**:
   - Valida al inicio mediante **Zod** todas las variables de entorno y parámetros de Piston (`PISTON_URL`, `PISTON_TOKEN`, `PISTON_COMPILE_TIMEOUT_MS`, `PISTON_RUN_TIMEOUT_MS`, `PISTON_REQUEST_TIMEOUT_MS`, `PISTON_MEMORY_LIMIT_BYTES`, `PISTON_MAX_OUTPUT_SIZE_BYTES`, `PISTON_MAX_CODE_SIZE_BYTES` y `PISTON_LANGUAGE_MAP`).
   - El mapeo de lenguajes (`PISTON_LANGUAGE_MAP`) reside estrictamente en la configuración y nunca se hardcodea en el adaptador.
3. **Capa de Infraestructura (`src/infrastructure/code-runner/`)**:
   - `PistonCodeRunner` (`piston-code-runner.ts`): Adaptador HTTP que se comunica con `${PISTON_URL}/api/v2/execute` y `${PISTON_URL}/api/v2/runtimes` utilizando `fetch` nativo de Node.js.
   - `FakeCodeRunner` (`fake-code-runner.ts`): Doble de pruebas determinista en memoria para tests unitarios que permite configurar `mockResult`, inspeccionar `lastInput` y simular fallos en `validateRuntimes()`.
   - `PISTON_REQUIRED=false` (predeterminado) permite iniciar la API sin Piston y registra una advertencia. Con `PISTON_REQUIRED=true`, `src/index.ts` ejecuta `validateRuntimes()` antes de escuchar peticiones; si Piston no está disponible o falta un runtime, registra un error claro y termina con código distinto de cero.

### Flujo de Ejecución (`run`)

1. **Validación previa**:
   - Verifica que `input.files` contenga al menos un archivo y que la suma total en bytes UTF-8 no supere `PISTON_MAX_CODE_SIZE_BYTES` (64 KB, alineado con el límite de la SPA).
   - Verifica que `input.language` exista dentro de `PISTON_LANGUAGE_MAP`.
   - **Regla de Seguridad**: Jamás se construyen comandos de shell/terminal concatenando código del usuario. El código fuente viaja exclusivamente serializado dentro del arreglo JSON `files`.
2. **Invocación HTTP y Política de Reintentos**:
   - Envía `POST ${PISTON_URL}/api/v2/execute` incluyendo la cabecera `Authorization: Bearer <PISTON_TOKEN>` cuando el token está configurado.
   - Aplica un timeout HTTP con `AbortSignal.timeout()`, al menos igual a `PISTON_REQUEST_TIMEOUT_MS` y al tiempo combinado de compilación/ejecución más 5 segundos. Reintenta **máximo 2 veces** (hasta 3 intentos en total) con backoff exponencial **únicamente** ante errores de red o timeout del transporte (`fetch` rechazado/abortado) y respuestas HTTP `5xx` de Piston.
   - **Nunca reintenta** cuando el código del usuario falla en compilación, lanza excepciones en tiempo de ejecución o excede límites de tiempo/memoria (respuestas HTTP 200 con `code != 0` o señales).
   - Si tras agotar los reintentos Piston continúa inaccesible, no responde dentro del timeout o responde `5xx`, lanza `PistonInfrastructureError`.
3. **Normalización y Mapeo de Estado (`ExecutionStatus`)**:
   - Si `stdout`, `stderr` u `output` supera `PISTON_MAX_OUTPUT_SIZE_BYTES` (64 KB), se trunca exactamente a 64 KB y el estado se marca como `output_limit_exceeded`.
   - Si la señal del proceso es `SIGKILL`, `SIGTERM`, `SIGXCPU`, el estado Piston es `TO`, o el mensaje Piston indica timeout, el estado se mapea a `time_limit_exceeded`. `stderr` solo se usa como respaldo cuando `code !== 0`, porque es controlado por el código usuario.
   - Si la etapa `compile` retorna `code !== 0`, el estado se mapea a `compile_error`.
   - Si `stderr` reporta agotamiento de memoria (`MemoryError`, `std::bad_alloc`, `out of memory`), el estado se mapea a `memory_limit_exceeded`.
   - Si la etapa `run` retorna `code !== 0` sin ser timeout, el estado se mapea a `runtime_error`.
   - En ejecuciones limpias (`code === 0` y sin señales), el estado es `success`.

---

## 2. Justificación y Funcionamiento de la Medición de `wallTimeMs`

El adaptador mide la duración de **cada intento** con el reloj monotónico de alta resolución `performance.now()` de Node.js (`perf_hooks`). Solo devuelve la duración del intento exitoso, incluyendo `fetch`, recepción y lectura de `response.json()`:

```ts
const { responsePayload, wallTimeMs } = await this.executeWithRetry(...);
// executeWithRetry mide el intento exitoso, no los fallidos ni el backoff.
```

### ¿Por qué medir `wallTimeMs` en el Runner?

1. **Reloj Monotónico (`performance.now()`)**: A diferencia de `Date.now()`, `performance.now()` no sufre ajustes de reloj del sistema (NTP clock drift) y ofrece precisión sub-milisegundo.
2. **Detección de Bloqueos de E/S y Sleep**: El tiempo de CPU (`cpu_time`) no contabiliza esperas pasivas (`sleep`, bloqueos de descriptores o contención). Medir `wallTimeMs` garantiza visibilidad real sobre cuánto tardó la ejecución de principio a fin.
3. **Observabilidad de Latencia Real del Worker**: `wallTimeMs` refleja la latencia del intento que produjo la respuesta utilizada. Los intentos fallidos y el backoff no se contabilizan; la métrica no es tiempo de CPU de Piston.

---

## 3. Matriz de Pruebas de Abuso de Seguridad (`CD-018`)

La siguiente matriz documenta los vectores de abuso de seguridad evaluados contra el sandbox de **Piston** (aislamiento mediante namespaces de Linux, `cgroups`, límites de recursos `rlimit` y jaula chroot/usuario sin privilegios) y el comportamiento garantizado por `PistonCodeRunner`:

| # | Vector de Abuso (`CD-018`) | Ejemplo de Payload | Mecanismo de Contención en Piston / Adaptador | Resultado Observado Real / Estado de la Verificación |
| :- | :--- | :--- | :--- | :--- |
| **1** | **Bucle infinito (`Infinite loop`)** | `while True: pass` | Piston aplicó `run_timeout=3000 ms` y terminó el proceso. | **PASS (local, 2026-12-09):** `time_limit_exceeded`, `SIGKILL`, `wallTimeMs=3174.74`, stdout `0` bytes. API antes/después: `200/200`; Piston siguió saludable. |
| **2** | **Salida masiva (`Huge output`)** | `print("x" * 1000000)` | Piston configurado con `PISTON_OUTPUT_MAX_SIZE=16384`; el adaptador limita cada stream a `16384` bytes. | **FAIL/limitación observada:** `time_limit_exceeded`, `SIGKILL`, stdout `0` bytes y stderr `39` bytes (`Sandbox keeper received fatal signal 6`); no se pudo atribuir el corte exclusivamente al límite de salida. API antes/después: `200/200`. |
| **3** | **Consumo masivo de memoria (`Big memory`)** | `bytearray(512 * 1024 * 1024)` | Piston aplicó `PISTON_RUN_MEMORY_LIMIT=268435456` bytes. | **PASS (local, 2026-12-09):** `runtime_error`, código `137`, `wallTimeMs=700.95`, stdout `0` bytes. API antes/después: `200/200`; Piston siguió saludable. |
| **4** | **Creación excesiva de procesos** | 100 procesos hijos acotados | Piston configurado con `PISTON_MAX_PROCESS_COUNT=64`. | **PASS (local, 2026-12-09):** `runtime_error`, código `1`, `wallTimeMs=416.08`; el intento fue contenido sin afectar API/Piston. API antes/después: `200/200`. |
| **5** | **Llamadas a red (`Network calls`)** | `socket.connect(("8.8.8.8", 53))` | Piston configurado con `PISTON_DISABLE_NETWORKING=true`. | **PASS (local, 2026-12-09):** ejecución controlada terminó sin conexión (`success`, código `0`, stdout `8` bytes, `wallTimeMs=132.03`). API antes/después: `200/200`. |
| **6** | **Lectura de archivos del sistema** | Leer un archivo señuelo exclusivo del host | Piston ejecutó en su sandbox; el archivo señuelo no se montó en el contenedor. | **PASS (local, 2026-12-09):** `runtime_error`, código `1`, `wallTimeMs=150.99`, stdout `0` bytes; el contenido del señuelo no fue expuesto. API antes/después: `200/200`. |

### Condición de ejecución pendiente

La ejecución real se realizó el 2026-12-09 en un entorno local autorizado con Docker Desktop Linux, Piston en `http://127.0.0.1:2000` y la API en `http://127.0.0.1:3000`. Se utilizó `PistonCodeRunner` compilado desde este repositorio, no llamadas HTTP simuladas. La evidencia completa está en [`docs/evidence/piston-integration.local.json`](./evidence/piston-integration.local.json). El único resultado no satisfactorio fue la prueba de salida masiva: el proceso fue terminado por el sandbox antes de producir stdout, por lo que requiere una verificación adicional en CD-018 para demostrar específicamente el límite de salida.

### Ejecuciones válidas y salud observada

| Lenguaje | Runtime | Resultado | Código | `wallTimeMs` | stdout | Health API antes/después |
| :--- | :--- | :--- | :--- | ---: | ---: | :--- |
| JavaScript | `javascript@20.11.1` | `success` | `0` | `918.08` | `3` bytes (`hi\n`) | `200 / 200` |
| Python | `python@3.12.0` | `success` | `0` | `342.81` | `3` bytes (`hi\n`) | `200 / 200` |

La validación de runtimes devolvió `PASS` y Piston continuó saludable después de todas las ejecuciones. Los valores completos, incluyendo señales, stderr, límites efectivos y timestamps, están en el JSON de evidencia.

# Sandboxed Docker Code Runner (`API-045`)

## Architecture Overview

`DockerCodeRunner` (`src/worker/executor/docker-code-runner.ts`) implements the `CodeRunner` interface to execute untrusted user submissions inside ephemeral, isolated Docker containers without relying on external execution services.

```text
Submission Request (language, code, testCases, limits)
        │
        ▼
┌───────────────────┐
│ DockerCodeRunner  │  (Routes by language: Python, JavaScript, C++)
└─────────┬─────────┘
          │
          ├──► PythonExecutor     (executor-python:latest)
          ├──► JavaScriptExecutor (executor-javascript:latest)
          └──► CppExecutor        (executor-cpp:latest)
                    │
                    ▼
          ┌───────────────────┐
          │   DockerRunner    │  (Spawns isolated container + guaranteed cleanup)
          └───────────────────┘
```

## Supported Language Images

| Language | Runner Image | Execution Command |
| :--- | :--- | :--- |
| **Python** (`python`, `py`) | `executor-python:latest` | `python3 /workspace/solution.py` |
| **JavaScript** (`javascript`, `js`, `node`) | `executor-javascript:latest` | `node /workspace/solution.js` |
| **C++** (`cpp`, `c++`) | `executor-cpp:latest` | `g++ -O2 -std=c++20 /workspace/solution.cpp -o /tmp/solution && /tmp/solution` |

### Building Runner Images Locally

```bash
docker build -t executor-python:latest ./docker/executor.python
docker build -t executor-javascript:latest ./docker/executor-javascript
docker build -t executor-cpp:latest ./docker/executor-cpp
```

## Security & Resource Isolation Controls

Every container spawned by `DockerRunner` enforces strict defense-in-depth flags:

* **No Network Access (`--network none`):** Blocks all outbound and inbound socket connections.
* **Read-Only Root Filesystem (`--read-only` + `-v <tmpDir>:/workspace:ro`):** Prevents modifying system binaries or source files. Only an ephemeral in-memory `/tmp` (`--tmpfs /tmp:rw,noexec,nosuid,size=64m`) is writable (used for C++ compilation output).
* **CPU & Memory Ceilings (`--memory`, `--memory-swap`, `--cpus`):** Prevents memory exhaustion and swap thrashing.
* **Process Limit (`--pids-limit`):** Mitigates fork bombs by capping the maximum number of processes/threads inside the container.
* **Dropped Capabilities & Non-Root User (`--cap-drop=ALL`, `--security-opt=no-new-privileges`, `--user`):** Runs unprivileged (`node` / `sandbox`) with zero Linux capabilities.
* **Guaranteed Container & Tempfile Cleanup:** Assigns a unique container name (`leetcode-sandbox-<uuid>`), triggers `docker rm -f <name>` immediately on timeout or process error, and removes host temporary directories inside a `finally` block.

## Known Limitations & Threat Model

* **Shared Host Kernel:** Standard Docker containers share the host Linux kernel (`runc`). While capabilities, network, filesystem, and cgroups are restricted, kernel-level exploits remain theoretically possible compared to microVM isolation (such as Firecracker or gVisor).
* **Docker Daemon Access:** The worker service requires access to the Docker socket/daemon to launch sibling containers; in production, the worker pool should run on dedicated, isolated runner nodes separate from the primary database and API servers.
* **Cold-Start Overhead:** Spawning a fresh container per test case adds ~50–150 ms of container startup latency.
*
