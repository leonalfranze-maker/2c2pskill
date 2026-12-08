# Troubleshooting: symptom → cause → action

Full code list [DZ]: https://devzone.2c2p.com/docs/api-response-code. `PC-B…` = business errors, `PC-T…` = technical errors.
Codes and meanings are from the Dev Zone. The **Action / Usual fix** columns are practical guidance, not 2C2P wording.

## Before any HTTP response
| Symptom | Cause | Action |
|---|---|---|
| TLS handshake reset / `ECONNRESET` / curl `(35) Connection reset by peer` to `*.demo-paco.2c2p.com` | source IP not allowlisted for UAT [2C2P confirmed] | Not a code problem. Run from the allowlisted machine/network. Otherwise send the server's public IP to the PO (draft email). |
| Browser: `Failed to fetch` | the browser is calling PACO directly; the call failed on the network (often IP not allowlisted / VPN off) | Calling PACO from the browser is an architecture error anyway: the API key would be visible in the page, and production needs JOSE with private keys. Call PACO from the backend only. |
| DNS failure (`ENOTFOUND`) | typo in base URL, or no internet / proxy | Check `PACO_BASE_URL`. |

## HTTP errors
| Symptom | Cause | Action |
|---|---|---|
| HTTP 415 (no body, or a short `Unsupported Media Type` JSON) | sent `application/json` where JOSE is required: production, or a UAT account set up for JOSE only | use JOSE (`application/jose`). In the HTML tester: Message format → JOSE, load the four keys |
| HTTP 403 with no body | wrong API version in the URL | use `/api/2.0/...` |
| `/nonUi` HTTP 202 with an error code | the card was declined / payment failed (not a server problem) | read `responseCode` and `failedReason` (`responses/shared.md`) |
| `PC-B050088` invalid or missing API key · `PC-B050101` company is unavailable | `apiKey` header missing or wrong | check `.env` with `doctor`. The header name is exactly `apiKey`. |
| `application/json` error reply to a JOSE request · `PC-T051904` | PACO couldn't decrypt | see `jose.md` errors |
| `PC-T051905` missing mandatory fields · `PC-T051906` invalid field length · `PC-T051907` invalid field value | request shape | compare with `payment-apis.md` minimum request |
| `PC-T040010` / `PC-T050020` no payment flow / route | office not configured | ask the PO |
| `PC-T999999` generic error | on `transactionStatus`: `orderNo` empty or bad format (often a `+` not URL-encoded). On `transactionList`: a filter array too large. | URL-encode `orderNo`; keep filter arrays ≤ 100 items |
| `PC-T051903` on `transactionList` | `advSearchParams` missing | send it (may be `{}`) |

## Common business errors (HTTP 400, `apiResponse.responseCode`)
| Code | Meaning | Usual fix |
|---|---|---|
| `PC-B050000` | Payment successful | n/a |
| `PC-B050001` / `PC-B050002` | pending / pending on external party | wait for the notification or inquire |
| `PC-B050004` | invalid order number | 1–40 of `A–Z a–z 0–9 - _ +` only, no spaces/dots (`field-guide.md`) |
| `PC-B050005` | invalid amount | `amount` > 0, matches `amountText` |
| `PC-B050006` | invalid currency code | use the ISO 4217 **alphabetic** code (`THB`, not `764`), uppercase. If it's already alphabetic, the currency doesn't match your office's currency: check which currency your office uses, or ask the PO. [2C2P confirmed] |
| `PC-B050093` | decimal places / currency mismatch | `decimalPlaces` = ISO 4217 exponent |
| `PC-B050007` / `08` / `09` | invalid card number / CVV / expiry | nonUi card fields |
| `PC-B050085` / `PC-B050089` | invalid cardholder name | English letters and spaces only, not all digits |
| `PC-B050015` / `16` / `17` | `apiRequest` missing / bad date-time / bad message ID (`17` also: a DCC/MCP rate-quote `messageId` that doesn't match the amounts, `fields/nonui.md`) | key names exactly `apiRequest` and `requestMessageID` (capital ID), a UUID, current UTC time (`field-guide.md`) |
| `PC-B050018` | invalid notification URLs | all 4 URLs present and valid |
| `PC-B050021` | invalid product description | non-empty, ≤ 50 |
| `PC-B050012` | invalid payment category | drop `paymentCategory` or use a valid value |
| `PC-B050064` | invalid channel code | check the channel list |
| `PC-B050010` / `35` / `36` / `92` | no route / PSP / channel for this payment | the method/currency isn't enabled on the office, or no channel matches your `request3dsFlag` (try without it) → ask the PO |
| `PC-B051402` | payment type not supported | the `paymentType` isn't available for this payment. Check `availablePaymentTypes`. |
| `PC-B052201` | inquiry: orderNo not valid or doesn't exist | check `orderNo`, environment (UAT vs PRD) and API key |
| `PC-B050076` | invalid 3DS version | `/nonUi` with external 3DS: send `authentication3DSVersion` with `dsTransID` |
| `PC-B050007` / `08` / `09` (nonUi) | card number / CVV / expiry | 13–19 digits; CVV 3–4 digits (or `-` only where allowed); `MMYY` not expired (`fields/nonui.md`) |
| `PC-B050010` (nonUi, external 3DS) | authenticated/attempted ECI sent without CAVV | send `cavvValue` with `eciValue` |
| `PC-B050019` | currency conversion type not supported | `DCC` or `MCP` only (not `MCC`) |
| `PC-B054201` / `PC-B054204` / `PC-B054205` / `PC-B054206` | DCC/MCP: missing quote ID / same-currency amounts differ / amounts don't match the quote / missing `originalTransactionAmount` | `fields/nonui.md` → Currency conversion |
| `PC-B055501` / `PC-B055502` / `PC-B055503` | merchant-initiated payment: bad or missing `previousPaymentId` / 3DS requested with `M` | `fields/nonui.md` → Merchant-initiated |
| `PC-B052010` | `terminalId` doesn't match your setup | leave `terminalId` out |
| `PC-B050035` | no payment routing on the office matches this payment (comes back as **HTTP 400** on `/nonUi`, seen in UAT) | The office's routing doesn't accept something in the request: payment type, card (BIN / issuing country), amount range, `request3dsFlag`, or **purchase items** (seen in UAT: with no item type set up, a `ticket` item failed; once the routing was set up for `ticket` items, a payment **without** an item failed). So check both ways: items the routing doesn't know, and items it requires but you didn't send. Find which: remove optional blocks one at a time (`purchaseItemize`, `airlineData` + `billingAddress`), then try another card / amount. Tell the PO which part fails so 2C2P can set up the routing. |
| `PC-B050033` | duplicate payment | this `orderNo` already has an approved/settled/voided payment, or one still in progress. See *orderNo reuse* in `payment-apis.md`. |
| `PC-B050030` | 3DS authentication failed | customer failed OTP. Show failed, allow retry. |
| `PC-B050031` / `PC-B050032` | authorization failed / call to acquirer failed | declined or acquirer down. Show failed. |
| `PC-B050059` | ACS timeout | 3DS page timed out. Retry. |
| `PC-B050061` / `PC-B050077` / `PC-B050091` | payment / link expired, or expiry set too close to now | create a new payment. Set expiry times at least a few minutes ahead, or omit them. |
| `PC-B054513` | a `userDefined` field is too long | ≤ 150 characters each |
| `PC-B051800` | a value has the wrong format or length. The message names the field. | fix that field (`field-guide.md`, `fields/<api>.md`). Common: country code not numeric (`764`), phone with country code, name too long. |
| `PC-B050410` | `officeId` not recognised | copy the office code exactly |
| `PC-B051401` / `PC-B051402` | `paymentType` unknown / not enabled on your office | check `availablePaymentTypes`. Don't mix a channel in `paymentType` with a different `channelCode`. |
| `PC-B054508` | `conversionType` missing while conversion is enabled | send `conversionType` |
| `PC-B056301`–`PC-B056309` | saved-card (`tokenizeDetails`) rule broken | in prePaymentUi: show saved cards with `profileRef` (flag `Y`), never `tokenRef`. Don't send `F` for a card that already has a token (`business-concepts.md` → Tokenization). |
| 3DS request rejected although you sent `Y` / `Y-Strict` | a 3DS setting in the PACO Portal (payment routing or PSP profile) is `N` | change it in the Portal, or ask your PO (`business-concepts.md` → 3DS) |
| `PC-B050014` / `PC-B051943` / `PC-B050411` | recurring: bad plan / end date in the past / office not on auto settlement | `fields/prepaymentui.md` → Recurring |
| `PC-B054504` / `PC-B054505` / `PC-B054512` | purchase items: sum ≠ amount / bad item price / not allowed with DCC | |
| `PC-B050041` / `PC-B050087` / `PC-B054405` | purchase item type not configured for you / used twice / missing | ask 2C2P which types you have. If none, don't send purchase items. |
| `PC-B054502` | unknown country code | ISO numeric (`764`) |
| `PC-B054514` / `PC-B054515` | airline data without the required billing address parts | send Line1, City, PostCode, Country |
| `PC-B050083` / `PC-B050085` | airline data: required field missing / bad format (also: bad card holder name) | `fields/prepaymentui.md` → Airline data |
| `PC-B050013` | payment not found (on `transactionList`: no results) | wrong `orderNo` / office / environment, or the filters/date range match nothing |
| `transactionList` returns too much, or unfiltered results | a filter value was wrong (ignored silently) or isn't supported | check spelling and case (`UpdatedDate`, `First6Digits`, uppercase `ECOM`), 12-digit amounts, dates with `Z` (`fields/inquiry-transactionlist.md`) |
| `transactionList` stops at 500 | max 500 per call, no paging | split by smaller date windows |
| `PC-B050055` | settlement called on an **auto**-settlement payment | don't call settlement. PACO captures automatically. |
| `PC-B050057` | settlement on an already settled payment | one settlement per payment; inquire before retrying |
| `PC-B050043` / `PC-B050074` | settlement above approved amount, or partial where not allowed (items, UATP / IPP) | `fields/settlement.md` |
| `PC-B054506` | settlement items don't add up (or `[]`) | leave `settlementItems` out for full settlement |
| `PC-B050039` | refund without a valid `localMakerChecker` | send `maker.username` (see `post-payment.md`) |
| `PC-B051939` | invalid email | fix `maker.email` or other email fields |
| `PC-B050047` | void on a settled payment | refund instead |
| `PC-B050025` on void | `paymentId` not found | send `controllerInternalID` unchanged (32 hex, no dashes), or void by `orderNo` (`fields/void.md`) |
| `PC-B050060` | void while settlement is running | retry later; if it got settled, refund |
| `PC-B050053` | refund not possible (e.g. not settled yet) | void instead |
| `PC-B050040` | refund amount wrong currency, ≤ 0, or more than what's left | `fields/refund.md` |
| `PC-B053558` | refund: `refundLinkExpiryDatetime` in the past | leave it out |
| `PC-B054514` (refund) | `refundNote` too long or has `; < > & / \ "` | ≤ 150, remove those characters |
| `PC-T999999` on refund | a wrong-format value, often `refundNotificationURLs` or a `bankId` that isn't a UUID | don't send `refundNotificationURLs`; `fields/refund.md` |
| Other void / settlement / refund errors | see `post-payment.md` | |
