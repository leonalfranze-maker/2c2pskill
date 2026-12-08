# customers/: per-merchant files (NOT part of the public skill)

Each folder holds the files for one merchant's copy of the skill.

| File | Goes to the merchant as | Notes |
|---|---|---|
| `<merchant>/customer-example.md` | `paco-integration/customer/customer-example.md` | customer profile: who, objective, APIs in scope, values per API (with dummies), corrections, to-agree list |
| `credentials.env` (never stored here) | `paco-integration/customer/credentials.env` | secrets; start from `_template/credentials.env.example`, fill in, send separately |

To package a merchant's skill: copy `paco-integration/`, put their `customer-example.md` into its `customer/` folder, zip, send. Send `credentials.env` separately and tell them to save it in `paco-integration/customer/`.
Start a new merchant from `_template/customer-example.md`.

`<merchant>/*.template.html`: a page built for that merchant with `__PACO_API_KEY__` / `__PACO_OFFICE_ID__` placeholders (no secrets). Fill them from their `credentials.env` (or leave them empty and use the page's *Load credentials.env* button) and send it as `*.local.html`.
