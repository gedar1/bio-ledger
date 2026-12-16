#!/usr/bin/env bash
set -euo pipefail

: "${GOOGLE_API_KEY:?Define GOOGLE_API_KEY in this terminal before running the script}"

curl -sS --fail-with-body -X POST \
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GOOGLE_API_KEY}" \
  -H "Content-Type: application/json" \
  --data-raw '{
    "contents": [
      {
        "role": "user",
        "parts": [
          {
            "text": "Consulta los gastos del cliente cliente-vivo para saber cuál sería su posible balance."
          }
        ]
      }
    ],
    "tools": [
      {
        "function_declarations": [
          {
            "name": "list_client_expenses",
            "description": "Lista los gastos de un cliente.",
            "parameters": {
              "type": "object",
              "properties": {
                "tenantId": {
                  "type": "string",
                  "description": "ID exacto del cliente."
                }
              },
              "required": ["tenantId"]
            }
          }
        ]
      }
    ],
    "tool_config": {
      "function_calling_config": {
        "mode": "ANY",
        "allowed_function_names": ["list_client_expenses"]
      }
    }
  }'
