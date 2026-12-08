# customer/: files for one specific merchant

The skill itself is the same for every merchant. 2C2P can add two files here for **one** merchant:

| File | What it is | Who puts it here |
|---|---|---|
| `customer-example.md` | **Customer profile:** who the merchant is, their objective, the APIs in scope, and the values to send in each API (from the examples they gave 2C2P), including **dummy values** for data they don't have yet | delivered with the merchant's copy of the skill |
| `credentials.env` | **Secrets:** API key, office ID, key ID, keys. Same format as the template's `.env` (`PACO_API_KEY=…`) | sent separately by 2C2P; the merchant saves it here themselves |

## How the AI uses them (SKILL.md → *Customer profile*)
- **No `customer-example.md`:** general merchant. Use the references as usual.
- **`customer-example.md` present:** read it first. Its values are the starting point for answers, payloads and pages. If anything in it disagrees with `references/` (the confirmed PACO rules), **the references win**: send the corrected value and tell the merchant what changed and why.
- **`credentials.env` present:** use it for every test and every generated page or config. HTML pages don't contain the values: click **📂 Open credentials.env** in the page and pick this file (Chrome/Edge remember it), or **✎ Edit** to change it like Notepad (it can also generate your JOSE key pairs into it). **Never show its values in chat**: say only "API key ✓, office ID ✓".

## Keep the secrets safe
- `credentials.env` must **never** be committed, uploaded, zipped with the skill, or pasted into a chat. `.gitignore` here already excludes it.
- If it was shared by mistake, ask 2C2P to issue a new API key.
