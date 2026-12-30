# Traspaso: BioLedger

Documento para retomar el trabajo en otra sesión. Describe el estado actual del proyecto y los pendientes que siguen abiertos. Las decisiones de implementación deben contrastarse con el código actual y con `docs/DISENO-LEDGER.md`.

## Estado actual

`bio-ledger` es una aplicación multi-tenant para que un contador gestione clientes, gastos, soportes y estados de cuenta. La base técnica proviene de `bio-template`, pero este repositorio contiene una vertical contable propia.

La rama de desarrollo actual es `develop`. Las entregas se realizan en ramas `feature/*`, con PR hacia `develop`, y después se promocionan hacia `pre-prod` y `main`.

## Capacidades implementadas

- Autenticación de contador y cliente.
- Cambio y restablecimiento de contraseña.
- Un tenant SQLite por cliente.
- Validación de pertenencia del cliente a la cuenta del contador.
- Alta, edición, aprobación, rechazo y anulación de gastos.
- Estado de cuenta mensual y trimestral.
- Chat separado para `ledger-cliente` y `ledger-contador`.
- Cadenas con cliente, periodo, estado y otros datos requeridos.
- Workspace del contador con overview, pendientes, aprobados y estado de cuenta contextual.
- Captura de gastos por el contador.
- Soportes PNG/JPEG almacenados en la base del tenant.
- Extracción asistida de campos del soporte y confirmación manual.
- Tablas, tarjetas y gráficos para respuestas estructuradas.
- Catálogos de interfaz en `nl`, `es` y `en`.
- Paneles de logs, herramientas de BioCore y evaluación de Jev para desarrollo.

## Reglas funcionales importantes

- El contador solo puede acceder a clientes de su cuenta.
- El cliente solo puede acceder a su propio tenant.
- Ninguna extracción automática aprueba un gasto.
- Un gasto con soporte extraído permanece pendiente hasta su confirmación y aprobación por el contador.
- Las acciones de escritura iniciadas desde la interfaz deben usar rutas deterministas y validaciones de autorización.
- Las respuestas del chat deben respetar el filtro de periodo, estado y cliente pedido por el usuario.
- Las tablas son la fuente completa de los datos filtrados. Un gráfico es una vista adicional, no un sustituto de la tabla.

## Archivos de referencia

- `packages/core/src/config/ledgerProfiles.ts`: cadenas y requisitos.
- `packages/core/src/config/domain-tools.json`: descripciones de herramientas.
- `packages/core/src/config/ledger-ontology.md`: vocabulario y orientación del dominio.
- `packages/core/src/cells/ledgerCells.ts`: herramientas registradas.
- `packages/core/src/server/routes/LedgerRoutes.ts`: gastos, soportes y estados de cuenta.
- `packages/core/src/server/routes/DashboardRoutes.ts`: chat y datos del workspace del contador.
- `packages/core/src/server/services/AccountantOverviewService.ts`: agregados del contador.
- `packages/ledger-web/src/pages/accountant/ChatPage.tsx`: workspace del contador.
- `packages/ledger-web/src/components/ExpenseSupportReview.tsx`: revisión de extracción.

## Pendientes actuales

### Producto

- Confirmar con el contador la deducibilidad por categoría.
- Confirmar si existe saldo inicial distinto de cero.
- Confirmar reglas definitivas para el idioma por cliente.
- Decidir si se necesita invitación por correo.
- Definir exportación y reportes fuera del MVP.

### Verificación

- Completar pruebas en vivo de todos los escenarios de `docs/ESCENARIOS-CHAT.md`.
- Mantener separadas las pruebas del gate, del LLM y de las rutas deterministas.
- Verificar en cada cambio de herramienta que la descripción, el esquema, la célula y el perfil coincidan.

### Documentación

- Mantener actualizados los contratos de soportes y del workspace del contador.
- Actualizar el steering de ejecución cuando cambie el comportamiento del gate.
- Registrar en `docs/PENDIENTES-BIO-TEMPLATE.md` únicamente mejoras reutilizables del motor o del frontend base.

## Validación mínima

```bash
pnpm run build
pnpm test
pnpm --dir packages/ledger-web typecheck
pnpm --dir packages/ledger-web build
```

No se deben versionar secretos, bases SQLite, `data/`, `dist/` ni resultados temporales.
