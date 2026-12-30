# Escenarios del chat: qué resuelve cada perfil

Esta matriz compara preguntas reales con las cadenas y herramientas actuales. No sustituye una prueba en vivo. Cuando una capacidad existe en el código pero aún no tiene evidencia de ejecución reciente, se marca como `implementado-no-verificado`.

## Estados

- `implementado-verificado`: existe código y hay una prueba en vivo registrada.
- `implementado-no-verificado`: la cadena o herramienta existe, pero falta repetir la prueba con la versión actual.
- `implementado-con-limitacion`: existe, pero el contrato actual no cubre toda la pregunta.
- `modelo`: debe resolverse con el LLM o con una herramienta que el LLM seleccione.
- `no-implementado`: todavía no existe la capacidad.
- `fuera-de-alcance`: requiere una decisión de producto antes de entrar al chat.

## Contador

| ID  | Pregunta                                       | Estado actual               | Cadena o herramienta                                       | Falta / limitación                                                                                            |
| --- | ---------------------------------------------- | --------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| C1  | ¿Qué gastos tiene el cliente Juan?             | implementado-verificado     | `gastos-de-cliente` / `list_client_expenses`               | —                                                                                                             |
| C2  | ¿Qué gastos tengo pendientes de revisión?      | implementado-verificado     | `pendientes-de-cliente` / `list_pending_expenses`          | Requiere cliente cuando la pregunta no lo identifica.                                                         |
| C3  | ¿Qué gastos están pendientes de aprobación?    | implementado-verificado     | `pendientes-de-cliente`                                    | Es la misma intención que C2.                                                                                 |
| C4  | ¿Qué gastos pendientes hay en noviembre?       | implementado-con-limitacion | `list_pending_expenses`                                    | La herramienta de pendientes por cliente no recibe periodo. Requiere ampliar contrato o declarar otra cadena. |
| C5  | Dame el estado de cuenta de marzo del cliente  | implementado-no-verificado  | `estado-de-cuenta-de-cliente` / `get_client_statement`     | Repetir prueba con cliente y periodo.                                                                         |
| C6  | Dile al cliente que suba sus recibos           | fuera-de-alcance            | —                                                          | Requiere una acción de comunicación y confirmación explícita.                                                 |
| C7  | Muéstrame un gráfico de los gastos del cliente | implementado-con-limitacion | herramientas de agregación y vistas `chart`                | Verificar qué agregación y tipo de gráfico debe seleccionar el chat.                                          |
| C8  | ¿Cuál es el gasto más caro del cliente?        | implementado-no-verificado  | `gasto-mas-caro-de-cliente` / `get_client_largest_expense` | Repetir prueba con cliente y periodo cuando aplique.                                                          |

## Cliente

| ID  | Pregunta                                                    | Estado actual               | Cadena o herramienta                                     | Falta / limitación                                                                 |
| --- | ----------------------------------------------------------- | --------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| L1  | ¿Cuáles son mis gastos?                                     | implementado-no-verificado  | `mis-gastos` / `list_my_expenses`                        | Repetir prueba con la versión actual.                                              |
| L2  | ¿Cuáles son mis gastos aprobados?                           | implementado-no-verificado  | `gastos-por-estado` / `list_my_expenses`                 | Repetir prueba con filtro de estado.                                               |
| L3  | ¿Cuánto llevo gastado este mes?                             | implementado-no-verificado  | `estado-de-cuenta-mes` / `get_my_month_statement`        | Verificar que la fecha actual y el texto de respuesta sean correctos.              |
| L4  | ¿Cuánto gasté en marzo?                                     | implementado-no-verificado  | `estado-de-cuenta` / `get_my_statement`                  | Repetir prueba con extracción de periodo.                                          |
| L5  | ¿En qué categoría gasté más este mes?                       | implementado-no-verificado  | `gasto-por-categoria-periodo` / `get_my_category_totals` | Repetir prueba y confirmar la vista tabular.                                       |
| L6  | ¿Cuál fue mi gasto más caro en noviembre?                   | implementado-no-verificado  | `gasto-mas-caro` / `get_my_largest_expense`              | Repetir prueba con periodo explícito.                                              |
| L7  | ¿Qué categorías tengo?                                      | implementado-no-verificado  | `mis-categorias` / `list_my_categories`                  | Repetir prueba.                                                                    |
| L8  | ¿Cuántos gastos tengo rechazados?                           | implementado-con-limitacion | `gastos-por-estado` / `list_my_expenses`                 | La herramienta lista filas; todavía no existe una operación específica de conteo.  |
| L9  | ¿Cuáles son mis gastos de la categoría Transporte?          | implementado-no-verificado  | herramienta de gastos y filtro de categoría              | Confirmar si el filtro de categoría está disponible en la cadena o solo en el LLM. |
| L10 | ¿Cuáles fueron mis gastos aprobados en el primer trimestre? | implementado-no-verificado  | `gastos-por-estado` y requisitos de cadena               | Verificar el comportamiento combinado de estado y periodo.                         |
| L11 | Compara mis gastos de octubre con los de noviembre          | no-implementado             | —                                                        | Requiere dos periodos y una vista comparativa.                                     |
| L12 | Muéstrame un gráfico de mis gastos por mes                  | implementado-con-limitacion | `gasto-por-mes` / `get_my_monthly_totals`                | Verificar el contrato de vista y el render del gráfico en el chat.                 |

## Criterio de verificación

Para pasar un escenario a `implementado-verificado`, registrar:

1. perfil utilizado;
2. mensaje enviado;
3. confianza y decisión de Jev;
4. cadena resuelta;
5. datos solicitados por la cadena;
6. herramienta ejecutada;
7. vista y texto recibidos;
8. ausencia de acceso a otro tenant.

Las acciones de escritura, como aprobar, rechazar, anular o confirmar un soporte, permanecen fuera del gate de lectura y deben ejecutarse desde rutas deterministas con autorización explícita.
