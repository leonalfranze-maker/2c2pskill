# UATP One: PACO integration kit

## 1. Where things are
This file is in `paco-integration/customer/`. After unzipping you have:

```
paco-integration/
├── SKILL.md                      ← the AI skill (give this whole folder to your AI assistant)
├── references/  templates/       ← PACO rules and templates the AI uses
└── customer/                     ← YOUR files (this folder)
    ├── START-HERE.md             ← this guide
    ├── customer-example.md       ← your profile: setup, values per API, known errors
    ├── uatp-integration-spec.html← the integration spec for your developers and QA (open in a browser)
    ├── uatp-tester.html          ← test page: send nonUi / Inquiry / Void / Refund in UAT
    └── credentials.env           ← ADD THIS: sent to you separately by 2C2P
```

## 2. Put your credentials file in place
2C2P sends you `credentials.env` separately (API key and office ID).
Save it **exactly here**: `paco-integration/customer/credentials.env`
(same folder as `customer-example.md` and `uatp-tester.html`). Keep the name `credentials.env`.
Never share, commit, upload or zip this file. If it leaks, ask 2C2P for a new API key.

## 3. Test in UAT with the test page
1. Double-click `paco-integration/customer/uatp-tester.html` (Chrome or Edge recommended).
2. Click **📂 Open credentials.env**, browse to `paco-integration/customer/` and pick `credentials.env`.
   The page shows *API key ✓ · Office ID ✓* (click **Show** to check the values). Chrome/Edge remember it: next time click **↻ Reload**.
3. Click **Send**. Run it on the computer / network whose IP 2C2P allowlisted for UAT.
4. Then use the **Inquiry**, **Void** and **Refund** tabs (the order number is filled in for you).

UAT uses plain JSON. Production uses JOSE: 2C2P will send you the setup when it's time.

## 4. Ask the AI
Give the `paco-integration` folder to your AI assistant (as a skill). It reads your profile first and answers with your setup and values.
