# Customer profile: UATP One

As of 2026-12-08 (first UAT tests done). Based on UATP's integration spec and the sample data they gave 2C2P (ARC Visa sample), **checked against the skill's confirmed PACO rules**. Where UATP's spec disagreed with the confirmed rules, this profile already uses the corrected value and says why (*Corrections* below). The AI follows this profile first and the skill's references for everything else.

## Who and what
| Item | Value |
|---|---|
| Merchant | **UATP One** |
| Objective | Send live airline card payments to 2C2P **server to server** (no customer browser, no 3DS), then void, refund and check status for those payments. |
| Phase now | **Get connected first.** Some data isn't available yet: send the **dummy values** below so the calls work, then agree with 2C2P which real fields matter most (*To agree later*). |
| APIs in scope | `/Payment/nonUi`, `/void`, `/Refund/refund`, `/Inquiry/transactionStatus` |
| Not in scope | `/prePaymentUi` (no payment page), `/settlement` (no capture call: see office setup) |
| Cards | Visa (`CC-VI`) and Mastercard (`CC-CA`) only |
| Name clash | "UATP" here is the **merchant**, not the UATP airline card scheme. Their payments are Visa/Mastercard, so rules the references give for "UATP cards" (e.g. no partial settlement) **don't apply** to them. |
| Currency | THB only (2 decimals) |
| Office ID, API key, keys | in `customer/credentials.env` (never in this file or in chat) |
| Ready-made files in `customer/` | `uatp-tester.html` (UAT test page: *📂 Open credentials.env* from this same folder), `uatp-integration-spec.html` (spec for UATP's developers and QA). Point them there instead of building new ones; if they need changes, edit these. |
| Card data and PCI DSS | `/nonUi` sends full card numbers from UATP's server, so UATP is in **full PCI DSS scope**: agree it with 2C2P before go-live; never log or store card number or CVV (SKILL.md rule 8). |
| Message format | **UAT: plain JSON** (agreed with 2C2P for now). **Production: JOSE**, required. If UATP asks how to do JOSE: say production needs it, and **2C2P will send the JOSE setup when it's time**. Don't walk them through key generation or the Portal upload yet. |
| How to talk to them | Developer level, business reason first (SKILL.md rule 12). Reply in their language. |

## ⚠️ Known errors found in UAT (read first)
| You get | Cause | Do |
|---|---|---|
| `PC-B050035` "No payment routings found that matches payment conditions" on `/nonUi` | **no `purchaseItemize`** in the request. UATP's office routing is set up for `ticket` items, so **every payment must carry at least one `ticket` item** (confirmed in UAT 2026-12-08: same payment fails without the item, passes with it) | add `purchaseItemize` with one `ticket` item per ticket, adding up to the total (see *Values to send*) |
| `PC-B050035` although the item is there | something else the routing doesn't accept: card, amount, `request3dsFlag` | remove one part at a time and resend; tell 2C2P which part fails (`references/troubleshooting.md`) |
| Postman / old code "works" with `purchaseItems` | wrong field name: PACO **ignores unknown names without an error**, so no item was sent | use exactly `purchaseItemize` |

## Office setup 2C2P must confirm (before the first test)
UATP's flow only works if the office is set up for it. Put any unconfirmed item on the PO list.
| Needed for | Setting on the office | If missing |
|---|---|---|
| Payments **without a real CVV** | **CVV bypass** enabled: the office doesn't check the CVV, but `cvvCode` must still be sent (UATP sends the dummy `123`) | `PC-B050008`; an empty / missing `cvvCode` fails |
| No 3DS | 3DS settings in the PACO Portal (payment routing, PSP profile) allow `N` | `PC-B050035` / `PC-B050036` |
| **No capture call** | **Auto settlement** | payments stay at `A` / `PA` (approved, never captured) |
| Ticket items | purchase item type `ticket` set up on the office | `PC-B050041` |
| Ticket items | the office's **payment routing accepts payments with purchase items** (UAT 2026-12-08: before the item type was set up, a `ticket` item gave `PC-B050035`; after it was set up, a payment **without** an item gives `PC-B050035`. Always send the item) | `PC-B050035` (no payment routing) |
| Refunds by API | **enabled** (off by default) | every refund fails with `PC-B050096` |
| Refund maker | a `localMakerChecker.maker.username` value (UATP's system name) | `PC-B050039` |
| Cards | Visa and Mastercard enabled | `PC-B051402` |
| JOSE (**production**, later) | UATP's signing + encryption public keys uploaded in the PACO Portal. 2C2P tells UATP when and how | `PC-T051908` (no public key set) |

## Connection
- Base URL: UAT `https://core.demo-paco.2c2p.com/api/2.0`, production `https://core.paco.2c2p.com/api/2.0` (2C2P confirms at onboarding).
- Header `apiKey` from `credentials.env`. Production: **JOSE** on every call with a body (`Content-Type: application/jose`, `Accept: application/jose`). **UAT: plain JSON** (`Content-Type: application/json`; `credentials.env` has `PACO_UAT_PLAIN_JSON=true`). JOSE is for production: 2C2P will send the setup steps when it's time.
- Call from UATP's server whose IP 2C2P allowlisted.
- `requestMessageID`: a new UUID for every request, retries included. `requestDateTime`: current UTC time with `Z`.

## 1. Payment: `POST /Payment/nonUi`
### Values to send
| Field | Value | Source |
|---|---|---|
| `officeId` | `PACO_OFFICE_ID` from `credentials.env` | credentials |
| `orderNo` | unique per payment, never reused, 1–40 of `A–Z a–z 0–9 - _ +`, e.g. `UATP-20261201-000123` | UATP |
| `productDescription` | pseudo PNR (approval code + date), ≤ 50, e.g. `01338C20240626` | UATP |
| `paymentCategory` | `ECOM` | fixed |
| `paymentType` | `CC-VI` (Visa) or `CC-CA` (Mastercard) | from the card |
| `request3dsFlag` | `N` | fixed |
| `creditCardDetails.cardNumber` | full card number, digits only | UATP |
| `creditCardDetails.cardExpiryMMYY` | real expiry `MMYY`. **Dummy if unknown:** request month + 4 years (Dec 2026 → `1230`) | UATP / dummy |
| `creditCardDetails.cvvCode` | **`123` (dummy, always)**. UATP has no CVV; the office doesn't check it (CVV bypass), but the field must be there and not empty, or the payment fails. [2C2P confirmed for UATP] | fixed / dummy |
| `transactionAmount` | THB, 2 decimals, 12-digit `amountText` | UATP |
| `notificationUrls.*` | four HTTPS URLs on UATP's domain. No browser is involved, so the three redirect URLs only need to be valid; `backendUrl` must answer HTTP 200 at once (JOSE body in production) | UATP |
| `purchaseItemize[]` | **Required on every payment**: the office's payment routing is set up for `ticket` items, so a payment without an item gets `PC-B050035`. **Exactly one `ticket` item** for the whole payment (each item type may appear only once, else `PC-B050087`): `purchaseItemType` `ticket`, `purchaseItemDescription` `Ticket <ticket no>` (several tickets: list all the numbers in this one description, ≤ the description limit: agreed with 2C2P), `purchaseItemPrice` = the total (THB) | UATP |
| `airlineData.bookingReference.pnrCode` | exactly 6 letters/digits. **Dummy:** `TBD001` | dummy |
| `airlineData.bookingReference.bookingDateTime` | ticket issue date, **UTC with `Z`**: `2026-12-01T00:00:00Z` | UATP |
| `airlineData.agency.name` / `code` | ≤ 50 / ≤ 20, optional | UATP |
| `airlineData.flightSegments[]` | per leg: `sequenceNo` (1, 2…), `marketingAirlineCode` (2 letters), `marketingFlightNo` (**1–4 digits; dummy `0000` if unknown**), `departure` / `arrival` each with `airportCode` (3 IATA letters), **`countryCode` (3-digit ISO numeric: TLV `376`, JFK `840`)**, `dateTime` (**local airport time, no `Z`**). Optional: `flightType`, `isStopOver`, `fareClass` (1 letter), `fareBasisCode` | UATP |
| `airlineData.tickets[]` | optional: `ticketNo`, `ticketIssueDate` (**UTC with `Z`**). UATP's spec also had `passengerSequenceNo`: it isn't in PACO's confirmed field list, so leave it out (an unknown name is ignored silently) until 2C2P confirms it | UATP |
| `airlineData.passengers[]` | `sequenceNo`, `firstName` and `lastName`: **the same full ticket name `LASTNAME/ FIRSTNAME` in both** (UATP can't split it and 2C2P won't either: agreed), cut to 64, `email` (**dummy if unknown:** `passenger1@example.invalid`) | UATP / dummy |
| `billingAddress` | **required with `airlineData`.** **Dummy:** `billAddrLine1` `N/A`, `billAddrCity` `Bangkok`, `billAddrPostCode` `10110`, `billAddrCountry` `764` | dummy |

**Don't send:** any 3DS field, `userDefined1`–`10` (not agreed yet), `passengers[].title`, `deviceDetails` (no browser), and any field not listed here.

### Example (JSON before JOSE)
```json
{
  "apiRequest": { "requestMessageID": "<new UUID>", "requestDateTime": "2026-12-01T09:00:00Z", "language": "en-US" },
  "officeId": "<PACO_OFFICE_ID>",
  "orderNo": "UATP-20261201-000123",
  "productDescription": "01338C20240626",
  "paymentCategory": "ECOM",
  "paymentType": "CC-VI",
  "request3dsFlag": "N",
  "creditCardDetails": { "cardNumber": "4111111111111111", "cardExpiryMMYY": "1230", "cvvCode": "123" },
  "transactionAmount": { "amount": 3500.00, "amountText": "000000350000", "currencyCode": "THB", "decimalPlaces": 2 },
  "notificationUrls": {
    "confirmationUrl": "https://uatp.example/2c2p/confirm",
    "failedUrl": "https://uatp.example/2c2p/failed",
    "cancellationUrl": "https://uatp.example/2c2p/cancel",
    "backendUrl": "https://uatp.example/2c2p/notify"
  },
  "purchaseItemize": [
    { "purchaseItemType": "ticket", "purchaseItemDescription": "Ticket 1111111111111",
      "purchaseItemPrice": { "amount": 3500.00, "amountText": "000000350000", "currencyCode": "THB", "decimalPlaces": 2 } }
  ],
  "billingAddress": { "billAddrLine1": "N/A", "billAddrCity": "Bangkok", "billAddrPostCode": "10110", "billAddrCountry": "764" },
  "airlineData": {
    "bookingReference": { "pnrCode": "TBD001", "bookingDateTime": "2026-12-01T00:00:00Z" },
    "agency": { "name": "Agency Name", "code": "33333333" },
    "flightSegments": [
      { "sequenceNo": 1, "marketingAirlineCode": "LY", "marketingFlightNo": "0011",
        "departure": { "airportCode": "TLV", "countryCode": "376", "dateTime": "2026-12-20T16:55:00" },
        "arrival": { "airportCode": "JFK", "countryCode": "840", "dateTime": "2026-12-20T19:55:00" },
        "isStopOver": true, "fareClass": "H", "fareBasisCode": "HJMIUS" }
    ],
    "tickets": [ { "ticketNo": "1111111111111", "ticketIssueDate": "2026-12-01T00:00:00Z" } ],
    "passengers": [ { "sequenceNo": 1, "firstName": "LASTNAME/ NAME", "lastName": "LASTNAME/ NAME", "email": "passenger1@example.invalid" } ]
  }
}
```
Dummy values in this example: `cardExpiryMMYY`, `pnrCode`, `billingAddress`, passenger `email`. The card number is a public test number (UAT only).

### Reading the result
| Response | Means | UATP does |
|---|---|---|
| HTTP 200, `PC-B050000`, `paymentStatus` `A` / `PA` | **approved** | store `orderNo`, `controllerInternalID`, `invoiceNo2C2P`, `approvalCode`, masked card. Approved. **Confirm with Inquiry** before treating it as final (ticketing, reconciliation): the golden rule |
| **HTTP 202** with an error code and `failedReason` | **declined / failed** (a decline comes back as 202, not 4xx) | not approved. Store `responseCode` and `failedReason` |
| HTTP 202 with `PC-B050001` / `PC-B050002` | should not happen with `request3dsFlag` `N` | not approved; contact 2C2P |
| HTTP 400 / 401 / 415 | request rejected (field, API key, format). **`PC-B050035` = the `ticket` item is missing** (see *Known errors*) | fix and resend with a new `requestMessageID` (same `orderNo` is fine after a 400) |
| timeout / no answer | unknown | **run Inquiry** before retrying |
Decide from `apiResponse.responseCode`, never from the HTTP status alone. Common codes: `PC-B050008` CVV (CVV bypass missing), `PC-B050033` duplicate payment, `PC-B050031` authorization failed, `PC-B050032` acquirer call failed, `PC-B051800` field format (the message names the field). Full list: `references/troubleshooting.md`.

## 2. Void: `POST /void`
Cancels the **whole** payment **before it is settled**. With auto settlement the void window ends at the settlement cut-off; after that, use Refund.
```json
{ "apiRequest": { "requestMessageID": "<new UUID>", "requestDateTime": "2026-12-01T09:30:00Z" },
  "orderNo": "UATP-20261201-000123" }
```
- `officeId` isn't needed (PACO uses the payment's office); sending it does no harm.
- **Success = HTTP 200, `PC-B050000`, status `V` / step `VD`.** It's final.
- Declined: HTTP 400 (e.g. `PC-B050032`). `PC-B050047` = already settled → refund. On a 400 or timeout, run Inquiry before retrying.
- `controllerInternalID` comes back `null` here: identify the payment by `orderNo`.

## 3. Refund: `POST /Refund/refund`
Only after the payment is **settled**. Partial refunds allowed, up to the settled amount, max 99 per payment.
```json
{ "apiRequest": { "requestMessageID": "<new UUID>", "requestDateTime": "2026-12-05T10:00:00Z" },
  "officeId": "<PACO_OFFICE_ID>",
  "orderNo": "UATP-20261201-000123",
  "refundAmount": { "amount": 3500.00, "amountText": "000000350000", "currencyCode": "THB", "decimalPlaces": 2 },
  "localMakerChecker": { "maker": { "username": "uatp-one-system" } } }
```
- **Full refund: leave `refundItems` out.** Partial refund of a payment with ticket items: send `refundItems` with **one** `ticket` entry whose `purchaseItemPriceBase` = the refund amount.
- `maker.username` **dummy** `uatp-one-system` until 2C2P confirms the value.
- **Read the result from `data.paymentStatusInfo.paymentStep`, not the HTTP status** (200 or 202): `RF` / `RS` = refunded; `RP` / `RP2` / `RI` = pending (approval or review). A failed refund is HTTP 400.
- **Store `data.refundNo`** (`<orderNo>-R01`): the inquiry APIs don't return it.
- `failedReason` is filled **even on success**: never use it to detect a failure.
- Don't send `refundNotificationURLs` (unused; an invalid URL fails the refund) or `refundLinkExpiryDatetime`.

## 4. Status: `GET /Inquiry/transactionStatus?orderNo=<orderNo>`
- Plain JSON GET, no body, header `apiKey`, `Accept: application/json`. URL-encode `orderNo`.
- `data` is an array: payment attempts and refunds. **The payment's status = the first entry whose `paymentStep` is not a refund step** (`RI`, `RP…`, `RF`, `RS`, `RR`, `RE`, `RX`).
- Field names here: `controllerInternalId`, `paymentStatusInfo.lastUpdatedDttm`. Not found: HTTP 400 `PC-B052201`.
- `A` / `S` = paid. `F`, `C`, `E`, `V` = not paid (final). Others = pending: check again later.

## Corrections made to UATP's spec (tell UATP when it comes up)
| UATP's spec said | Corrected to | Why |
|---|---|---|
| don't send `cvvCode`, `paymentCategory` `ECOM` | `cvvCode` **`123`** (dummy) on every payment; the office has **CVV bypass** | the field is required; the office doesn't check its value |
| `airlineData` without `countryCode` | `departure` / `arrival.countryCode` (ISO numeric) | required in each segment |
| no `billingAddress` | `billingAddress` (dummy for now) | required whenever `airlineData` is sent |
| `marketingFlightNo` `TBD` | real number, or dummy `0000` | must be 1–4 digits |
| `bookingDateTime` / `ticketIssueDate` without `Z` | UTC with `Z` | every date-time is UTC `Z` except flight departure/arrival |
| 202 "should not happen" | 202 also = **declined** | PACO returns declines as 202 with the error code |
| void success `PC-B052353` | `PC-B050000`, status `V` / `VD` | confirmed void response |
| duplicate payment `PC-B050023` | `PC-B050033` | confirmed code |
| refund 200 processed / 202 pending, pending code `PC-B054042` | decide by `paymentStep` | the HTTP status isn't reliable for refunds |
| refund always with `refundItems` | leave out for a full refund | items are needed only for a partial refund of an itemized payment |
| status fields `lastUpdatedDateTime`, `Accept: application/jose` | `lastUpdatedDttm`, plain JSON | confirmed inquiry response |
| capture not needed | true only with **auto settlement** on the office | otherwise payments stay at `A` / `PA` |

## To agree later (after the first successful connection)
- Replace dummies: real `pnrCode` (2C2P to confirm the final value), card expiry, flight numbers, passenger email, billing address, refund `maker.username`.
- Which extra fields matter most for 2C2P / the acquirer (e.g. passenger details, tickets, `userDefined` fields).
- Production: JOSE (2C2P sends the steps: UATP's key pairs, public keys uploaded to the Portal, test JOSE in UAT first), production IP allowlisted, production domain and API key.
