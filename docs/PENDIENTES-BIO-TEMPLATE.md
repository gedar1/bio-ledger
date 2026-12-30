# Mejoras candidatas para bio-template

Este documento registra mejoras que aparecieron o se validaron durante el desarrollo de `bio-ledger` y que podrían pertenecer a la base `bio-template`.

No es una orden de portabilidad. Antes de implementar una mejora en `bio-template` hay que verificar el estado actual del template, diseñar una entrega pequeña y excluir cualquier regla específica del negocio contable.

## Cómo usar esta lista

Cada candidato debe pasar por estas etapas:

1. confirmar que no existe ya en `bio-template`;
2. separar la parte genérica de la parte contable;
3. definir una rama y un PR independiente;
4. añadir pruebas y documentación del template;
5. validar que no se introduzcan nombres, tablas o reglas de ledger en el motor base.

## Candidatos iniciales

| Candidato                                          | Origen en bio-ledger                                                | Parte reutilizable                                                                                     | Parte que no debe portarse                                 | Estado                                                             |
| -------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- | ------------------------------------------------------------------ |
| Cadenas con varios datos requeridos                | `chainRequirements.ts`, `chainSchema.ts`, `ledgerProfiles.ts`       | Contrato genérico para pedir hasta varios datos, conservar el estado y ejecutar cuando estén completos | `cliente`, `periodo`, `estado` y sus extractores contables | Ya existe en `bio-template`; no portar                             |
| Reintento de datos pendientes                      | `DefaultPendingChainStore`, `chainExtraction`, cambios de noviembre | Política genérica para no perder una cadena cuando el usuario responde con un dato inválido            | Mensajes y extractores de ledger                           | Ya existe en `bio-template`; no portar                             |
| Extracción temporal segura                         | `periodExtraction.ts`, `temporalToolGuard.ts`                       | Resolver periodos expresados en lenguaje natural y evitar que el modelo invente fechas                 | Meses, estados de cuenta y herramientas contables          | Candidato prioritario                                              |
| Catálogo y contrato de herramientas de dominio     | `domain-tools.json`, `domain-registry.json`, `ledger-ontology.md`   | Separar nombres, esquemas, descripciones y catálogo permitido por perfil                               | Herramientas de gastos, clientes y soportes                | Existe parcialmente; diseñar solo la brecha genérica               |
| Respuestas estructuradas                           | `ledgerViews.ts`, `chatView.ts`, tipos de tabla y gráfico           | Contrato común para texto, tabla, tarjeta, serie y gráfico                                             | Etiquetas y agregaciones contables                         | Candidato de plataforma                                            |
| Tabla como fuente y gráfico como vista             | `packages/ledger-web/src/shared/components/table`, `chart`          | Patrón frontend para mostrar datos completos y derivar gráficos sin ocultar filas                      | Métricas y categorías de ledger                            | Existe parcialmente en dashboard; falta contrato de chat           |
| Contexto autorizado para herramientas multi-tenant | `accountantScope.ts`, `BaseOrchestrator`, `DashboardRoutes`         | Pasar contexto de alcance y comprobar identificadores antes de ejecutar herramientas                   | Relación contador-cliente y `tenantId` de ledger           | Existe aislamiento por tenant; falta alcance multi-tenant genérico |
| Observabilidad de Jev y del chat                   | `ledgerJevEvaluation.ts`, logs y paneles de desarrollador           | Logs estructurados, evaluación de decisiones y stream de diagnóstico                                   | Preguntas y herramientas de contabilidad                   | Logs y stream ya existen; falta evaluación genérica de Jev         |
| Componentes de datos reutilizables                 | tarjetas, tablas, estadísticas y gráficos de `ledger-web`           | Componentes visuales con contratos tipados y localización                                              | Textos, estados y colores de gastos                        | Existe parcialmente; evaluar componente de resultados de chat      |
| Extracción de imágenes como propuesta              | `expenseImageExtraction.ts`, `expenseSupport.ts`                    | Adaptador opcional para extracción tipada con revisión humana                                          | Soportes de facturas y campos de gastos                    | No portar todavía; requiere decisión de arquitectura               |

## Resultado de la validación contra bio-template

Validación realizada sobre el checkout actual de `bio-template`:

- `chainSchema.ts` admite hasta tres requisitos, requisitos opcionales y referencias `$requires.*`.
- `DefaultPendingChainStore` mantiene el estado pendiente con TTL y contador de intentos.
- `UnifiedCortex` implementa el reintento configurado por `requirement.retry`.
- Las pruebas específicas de cadenas pasaron: 24 pruebas en `chainSchema`, `UnifiedCortex` y `PendingChainStore`.
- No existe una extracción genérica de periodos. Solo está disponible `$now`.
- El catálogo actual se construye desde `tools.json` y los registries. No existe un `domain-tools.json` separado.
- El dashboard tiene tablas y gráficos operativos, pero no un contrato genérico de vistas estructuradas para respuestas del chat.
- El aislamiento por `tenant_id`, la autenticación tenant y la autorización de rutas ya existen.
- Existen logs, `LogBuffer`, SSE y métricas. La evaluación genérica de decisiones de Jev todavía no existe.
- No existe un adaptador genérico de extracción de imágenes.

La primera entrega recomendada para `bio-template` es la extracción temporal segura. No se debe implementar dentro de esta validación ni mezclarla con reglas de contabilidad.

## Criterios para decidir qué entra en el template

Una mejora puede entrar en `bio-template` si:

- resuelve un problema de infraestructura o de composición, no una regla contable;
- funciona con más de una vertical;
- tiene un contrato estable y pruebas aisladas;
- no requiere nombres de clientes, gastos, categorías o estados del ledger;
- no rompe el flujo existente de cadenas ni la separación core/dominio.

Una mejora debe permanecer en `bio-ledger` si depende de:

- estados de gastos;
- clientes del contador;
- deducibilidad, BTW o estados de cuenta;
- soportes de recibos;
- perfiles `ledger-cliente` o `ledger-contador`;
- textos, tablas o rutas específicas de contabilidad.

## Registro de portabilidad

| Fecha | Candidato | Verificación contra bio-template | Decisión | PR  |
| ----- | --------- | -------------------------------- | -------- | --- |
| —     | —         | —                                | —        | —   |

La implementación en `bio-template` se hará después de cerrar y estabilizar la documentación y el comportamiento de `bio-ledger`.
