# customers/: per-merchant files (NOT part of the public skill)

Each folder holds the files for one merchant's copy of the skill.

| File | Goes to the merchant as | Notes |
|---|---|---|
| `<merchant>/customer-example.md` | `paco-integration/customer/customer-example.md` | customer profile: who, objective, APIs in scope, values per API (with dummies), corrections, to-agree list |
| `credentials.env` (never stored here) | `paco-integration/customer/credentials.env` | secrets; start from `_template/credentials.env.example`, fill in, send separately |

To package a merchant's skill: copy `paco-integration/`, put their `customer-example.md` into its `customer/` folder, zip, send. Send `credentials.env` separately and tell them to save it in `paco-integration/customer/`.
Start a new merchant from `_template/customer-example.md`.

`<merchant>/*.html`: pages built for that merchant. They hold no secrets: the merchant clicks *📂 Open credentials.env* in the page to load their file. Send them as they are.

**Isolation rule:** everything specific to one merchant lives only in `paco-integration/customer/` of their kit (profile, START-HERE, their pages). The rest of the skill, the kit's root and the zip name stay generic. Findings from a merchant's UAT tests go into their profile, not into `references/`.
