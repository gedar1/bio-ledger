---
inclusion: always
---

# BioLedger — Resumen del proyecto

Este documento describe el checkout actual de `bio-ledger`. El repositorio contiene una vertical contable construida sobre BioCore y conserva el motor dentro de `packages/core` junto con su aplicación web en `packages/ledger-web`.

## Qué es

BioLedger permite que un contador gestione clientes, gastos, soportes y estados de cuenta. Cada cliente es un tenant con una base SQLite propia. El contador trabaja sobre el conjunto de clientes que pertenecen a su cuenta.

La ejecución tiene dos rutas:

1. **Gate de cadenas con Jev.** `UnifiedCortex` puede resolver preguntas conocidas sin llamar al LLM. Las cadenas se declaran en `packages/core/src/config/ledgerProfiles.ts` y usan herramientas de `ledgerCells.ts`.
2. **LLM con herramientas.** Cuando no hay una cadena aplicable, el LLM recibe el perfil, el contexto autorizado y las herramientas disponibles para ese turno.

## Estructura actual

```
bio-ledger/
├── packages/
│   ├── core/
│   │   ├── src/atoms/       → extractores, reglas, vistas y transformaciones puras
│   │   ├── src/cells/       → células ledger y registro de herramientas
│   │   ├── src/config/      → perfiles, cadenas, ontología, agentes y contratos
│   │   ├── src/molecules/   → gastos, tenants y persistencia SQLite
│   │   ├── src/server/      → rutas HTTP, autenticación y servicios del contador
│   │   └── src/system/      → cortex, cadenas, extracción y proveedores LLM
│   └── ledger-web/          → React, Vite, Tailwind e i18n para cliente y contador
├── docs/                    → diseño, API, escenarios y guías operativas
├── .kiro/steering/          → reglas de arquitectura, ejecución y trabajo
└── scripts/                 → validadores y utilidades del proyecto
```

## Perfiles y cadenas

Los perfiles actuales son:

- `ledger-cliente`: herramientas y cadenas para el cliente autenticado.
- `ledger-contador`: herramientas y cadenas para el contador, con `tenantId` validado contra sus clientes.

Las cadenas actuales se encuentran en `ledgerProfiles.ts`. Entre ellas están `mis-gastos`, `gastos-por-estado`, `estado-de-cuenta`, `gasto-por-categoria-periodo`, `gasto-mas-caro`, `pendientes-de-cliente`, `pendientes-generales`, `gastos-de-cliente` y sus variantes anuales o agregadas.

Los nombres y contratos de las herramientas se mantienen sincronizados entre:

- `config/domain-registry.json`;
- `config/domain-tools.json`;
- `cells/ledgerCells.ts`;
- `config/ledgerProfiles.ts`.

El nombre registrado por el código es la fuente de verdad. Las descripciones no deben prometer filtros, periodos o permisos que la herramienta no pueda ejecutar.

## Aislamiento y autorización

- El token del cliente solo puede acceder a su propio `tenant_id`.
- El token del contador contiene `account_id` y solo puede acceder a los tenants de su cuenta.
- Las herramientas del contador que aceptan `tenantId` deben pasar por la validación de alcance.
- Las rutas de soportes, gastos y estados de cuenta validan el rol antes de abrir la base del tenant.
- El operador del despliegue queda limitado a las rutas de diagnóstico previstas.

La autorización se aplica en las rutas y en el contexto que recibe el chat. No se debe confiar en un `tenantId` enviado por el cliente sin comprobar su pertenencia.

## Soportes y extracción

El soporte de un gasto se almacena en la base SQLite del tenant. El flujo actual permite:

1. subir el PNG o JPEG original;
2. extraer un borrador estructurado con TypeSafe/Jev cuando está disponible;
3. revisar y editar los campos propuestos;
4. confirmar manualmente el borrador;
5. mantener el gasto pendiente hasta que el contador lo apruebe.

La extracción es una propuesta. Nunca aprueba un gasto por sí sola.

## Frontend

`packages/ledger-web` contiene:

- autenticación de cliente y contador;
- clientes y gastos;
- workspace del contador;
- pendientes y aprobados;
- estado de cuenta contextual;
- chat con tablas, tarjetas y gráficos;
- revisión de soportes;
- paneles de logs y evaluación de Jev;
- catálogos `nl`, `es` y `en`, con `nl` como idioma inicial.

Las interacciones iniciadas desde botones, paneles o acciones de revisión deben permanecer deterministas. El chat se usa para lenguaje natural y para las cadenas declaradas.

## Validación

Desde la raíz del repositorio:

```bash
pnpm install
pnpm run build
pnpm test
```

Para el frontend de forma aislada:

```bash
pnpm --dir packages/ledger-web typecheck
pnpm --dir packages/ledger-web build
```

No se deben versionar `data/`, bases SQLite, `.env`, `dist/` ni artefactos generados.

## Documentos relacionados

- `docs/DISENO-LEDGER.md`: alcance y reglas del producto.
- `docs/ESCENARIOS-CHAT.md`: capacidades del chat y estado de verificación.
- `docs/EXPENSE-SUPPORT-JEV.md`: soportes y extracción.
- `docs/ledger-gate-registro.md`: cómo declarar una cadena.
- `docs/PENDIENTES-BIO-TEMPLATE.md`: mejoras genéricas candidatas para el template, sin código contable.
- `.kiro/steering/biocore-jev-pre-routing.md`: gate de cadenas.
- `.kiro/steering/biocore-execution-flow.md`: ejecución completa de un mensaje.
