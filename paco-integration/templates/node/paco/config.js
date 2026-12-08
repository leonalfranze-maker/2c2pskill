// All merchant-specific values come from the merchant's own .env. Nothing secret lives in the code.
import { readFileSync } from 'node:fs';
const ENVIRONMENTS = {
  UAT: 'https://core.demo-paco.2c2p.com',
  PRD: 'https://core.paco.2c2p.com',
};
// Public key IDs published on https://devzone.2c2p.com/docs/integration-1
const PACO_KEY_IDS = {
  UAT: '7664a2ed0dee4879bdfca0e8ce1ac313',
  PRD: '19f84b5655f04e25a99b09f1ee2fac78',
};

// PACO's UAT public keys, public download on the same page (2C2P-JOSE-Key-UAT.zip). Used when .env leaves them empty in UAT.
const PACO_UAT_PUBLIC_KEYS = {
  encryption: 'MIICIjANBgkqhkiG9w0BAQEFAAOCAg8AMIICCgKCAgEAviq4wrTmVMkRHouiHLUonJ1d6ss6nNreJ0JWpLwmTwAM7l35g8AFIvE8PqwWevtjuil9JZ1T1zwQTP8aM3s5/RzX5yFIhec/O14jib7Nmi4jACeJqDlHsnYzeCPw8WOhgmxWKHcORNLpn68jgnhLrKwh3Mooz/hXtIwGuNe/pYU7i/QaiuOjtmIcQ3yxJWjiHsllaogobZjbwMzwhp1fJ6ELmZp0FJvDrE8dn4UU9yzPFNzQ4gJzJAS/JKLXjfDw5mDQdw80vbzYuxksU0bc/3+DwY6hqaVJsP2AST7dCTR1wYzevzPxp0HMDmz1Ia/hSrmTPRhSa0qvxHMriVHUJvJeLTNI3cWM0RI9ukR7/v6vcf8ZwOZ+u7w4YfLpPCQFN7zGUN9Hho0pWBVYOstqsF5h/ZgBOlEHgSYY3CJdscV1+vKUvmFPiwkOdVxhc571RX56o+V71ZIGjXeYeqd3KNnND1JNsOn4hRPbk8Cl0e8CfZnEePfqtbFQGrzRU3GvSXscMb51TlvZu9i0toJdIJ4DiOCkUlB2sDI4x7N9ROOEbAD8uv68/jZqTM2paUNRN7Xvaa2LUCis3acadiyLt0tpuOT0sY2OejhLJshwNfTfc67gdtCJ3diddZWkXYpBgkMhuVj3TSx85sUklbGGJkzkwNsC0JhMSo7ZqbYxczECAwEAAQ==',
  signing: 'MIICIjANBgkqhkiG9w0BAQEFAAOCAg8AMIICCgKCAgEAkEOCDQxCbyv/n1jadyDDL9KLRddF7W2eVNf7GwVeqlq3CVor0QHiU+yweO3b622NZAPDBy/GFeJJH5lwdJUbYojFWtHUqYN7/HoTHF50KhAbLMhnllsULuyVgG1l3m9xSjRJtQSaIZP5jF4LSM+m69Xd7U2qoTczMOaNZ36yWZzxN/OUQMjb2cWeZCLhVPf6zJwA35kC57NK2n1DDvvyFvLnh9gBd8EOkJuT9us1r01Ya3XpFHhXy1fTg9bmWXDMwMm5stnhmGOF2d6Uv4rYGqk67nRzX0ZEGrWW6X0tzeQESkQShx0algKIXeM/2RBfit1QHDHhI70CYTqt1eG05Cpr5u7FdvD4pk8fqfW8xJsmoZisQNQnov0oriUqrB1wZvWL8+calfoX0nxWMVlP37LspA6O2+dlnjFxpDQSjnfWVFyS6fKvr8jXWI6KG6L11J+yAXY4KjqGK+wEnH2yf8tK8NLkIAWNstlUQrycEkk4mP6ElKwkOMpRND0ArG1cG0uMx+VXd1vrWG6UePa+GHmgHbgLSkjI3hpz3wbpE5cbp73dbIgryeC0AeLY7kKDt7pMQpkg3gNxcvTGXjZYc1TQ5siuD1RBJUR5Lv/P8jjyQnB4D67AEuL1pw5acKQ3tfOEF+iuzzzV5zeSj5T5rYR1GpuPOqTz97AWSxawDUsCAwEAAQ==',
};

// A key can be given inline (NAME=...) or as a file path (NAME_FILE=keys/xxx.pem).
function keyValue(env, name) {
  if (env[name]) return env[name];
  const file = env[`${name}_FILE`];
  if (!file) return undefined;
  try { return readFileSync(file, 'utf8'); } catch {
    // In UAT plain-JSON mode keys aren't needed yet: treat a missing file as "not set".
    if (/^(1|true|yes)$/i.test(env.PACO_UAT_PLAIN_JSON || '')) return undefined;
    throw new Error(`${name}_FILE: cannot read ${file} (run \`npm run keys\` first)`);
  }
}

export function loadConfig(env = process.env) {
  const pacoEnv = (env.PACO_ENV || 'UAT').toUpperCase();
  const cfg = {
    pacoEnv,
    pacoBaseUrl: env.PACO_BASE_URL || ENVIRONMENTS[pacoEnv],
    pacoKeyId: env.PACO_KEY_ID || PACO_KEY_IDS[pacoEnv],
    apiKey: env.PACO_API_KEY,
    plainJson: /^(1|true|yes)$/i.test(env.PACO_UAT_PLAIN_JSON || ''),
    officeId: env.PACO_OFFICE_ID,
    currencyCode: env.PACO_CURRENCY || 'THB',
    publicBaseUrl: env.PUBLIC_BASE_URL || `http://localhost:${env.PORT || 3000}`,
    port: Number(env.PORT || 3000),
    // Own card form (/nonUi) only: "N", "Y" or "Y-Strict" (case-sensitive). Empty = the office's setting.
    request3dsFlag: env.PACO_REQUEST_3DS_FLAG || undefined,
    // Own card form (/nonUi with raw card data = PCI DSS scope). On by default in UAT, off in PRD unless you
    // set PACO_NONUI_CARD_FORM=true after agreeing /nonUi with 2C2P and being PCI DSS compliant.
    cardFormEnabled: env.PACO_NONUI_CARD_FORM ? /^(1|true|yes)$/i.test(env.PACO_NONUI_CARD_FORM) : pacoEnv !== 'PRD',
    merchantSigningPrivateKey: keyValue(env, 'MERCHANT_SIGNING_PRIVATE_KEY'),
    merchantEncryptionPrivateKey: keyValue(env, 'MERCHANT_ENCRYPTION_PRIVATE_KEY'),
    pacoEncryptionPublicKey: keyValue(env, 'PACO_ENCRYPTION_PUBLIC_KEY') || (pacoEnv === 'UAT' ? PACO_UAT_PUBLIC_KEYS.encryption : undefined),
    pacoSigningPublicKey: keyValue(env, 'PACO_SIGNING_PUBLIC_KEY') || (pacoEnv === 'UAT' ? PACO_UAT_PUBLIC_KEYS.signing : undefined),
  };

  if (!['UAT', 'PRD'].includes(pacoEnv) && !env.PACO_BASE_URL) throw new Error(`PACO_ENV must be UAT or PRD (got ${pacoEnv}).`);
  if (cfg.request3dsFlag && !['N', 'Y', 'Y-Strict'].includes(cfg.request3dsFlag)) {
    throw new Error(`PACO_REQUEST_3DS_FLAG must be exactly N, Y or Y-Strict (got "${cfg.request3dsFlag}"), or empty for the office setting.`);
  }
  if (cfg.plainJson && pacoEnv === 'PRD') {
    throw new Error('PACO_UAT_PLAIN_JSON is for test environments only. Production rejects plain JSON (HTTP 415).');
  }
  const required = { PACO_API_KEY: cfg.apiKey, PACO_OFFICE_ID: cfg.officeId };
  if (!cfg.plainJson) {
    Object.assign(required, {
      MERCHANT_SIGNING_PRIVATE_KEY: cfg.merchantSigningPrivateKey,
      MERCHANT_ENCRYPTION_PRIVATE_KEY: cfg.merchantEncryptionPrivateKey,
      PACO_ENCRYPTION_PUBLIC_KEY: cfg.pacoEncryptionPublicKey,
      PACO_SIGNING_PUBLIC_KEY: cfg.pacoSigningPublicKey,
    });
  }
  const missing = Object.entries(required).filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) throw new Error(`Missing in .env: ${missing.join(', ')} (see .env.example)`);
  if (pacoEnv === 'PRD' && !cfg.publicBaseUrl.startsWith('https://')) {
    throw new Error('PUBLIC_BASE_URL must be https in production');
  }
  return cfg;
}

/** True when all 4 JOSE keys are configured. */
export const hasJoseKeys = (cfg) => Boolean(cfg.merchantSigningPrivateKey && cfg.merchantEncryptionPrivateKey
  && cfg.pacoEncryptionPublicKey && cfg.pacoSigningPublicKey);
