# Field guide: how to fill the common fields

Recommendations for fields used across the APIs. Follow them and requests pass first time. [2C2P confirmed]
Per-API tables: `fields/<api>.md` (same rules, plus field-specific detail). Business meaning of fields: `business-concepts.md`.
Explain these to merchants as recommendations ("use …"). There's no need to explain why.

## General
- Copy field names exactly. Unknown names are ignored **with no error**, so a typo means the value isn't used. (Seen in UAT: a payment sent with `purchaseItems` instead of `purchaseItemize` passed even though its items didn't add up to the total: the items were simply dropped. A test that "works" with a misspelled block proves nothing about that block.)
- An empty string `""` counts as "not sent".
- A wrong format or length usually returns **`PC-B051800`**. The message names the field (JSON path).

## Request envelope
| Field | Do this |
|---|---|
| `apiRequest` | Send it on every payment and `transactionList` call. **Spell the keys exactly** `apiRequest` and `requestMessageID` (capital **ID**). `requestMessageId` is treated as missing (`PC-B050017`). Missing `apiRequest` → `PC-B050015`. |
| `apiRequest.requestMessageID` | A **new UUID/GUID for every call** (e.g. `crypto.randomUUID()`). |
| `apiRequest.requestDateTime` | Current time in **UTC**: `yyyy-MM-ddTHH:mm:ss.fffZ`, e.g. `2026-11-23T08:15:30.123Z`. An invalid date → `PC-B050016`. |
| `apiRequest.language` | `ll-CC` code, ≤ 20 characters: `en-US`, `th-TH`, … It sets the language of the Payment Page, `marketingDescription` messages and customer emails, falling back to English when a language isn't available. |

Don't use `apiResponse.responseToRequestMessageId` to match responses to your requests. Match on your own `orderNo`.

## Identifiers
| Field | Do this |
|---|---|
| `officeId` | Exactly the office code 2C2P gave you (≤ 20 characters). Copy it as-is. Don't change the case. |
| `orderNo` | **1–40 characters of `A–Z a–z 0–9 - _ +` only.** No spaces, dots or non-ASCII (`PC-B050004`). **Recurring payments: ≤ 35 characters** (`-0001` is added to the first charge). Treat it as case-sensitive: `ABC1` and `abc1` are different orders. Use the same spelling for inquiry, void and refund. |

A good `orderNo` pattern: your order ID plus an attempt suffix, e.g. `SO-20261123-0042` or `SO-20261123-0042-2` for a retry.

## Texts shown to people
| Field | Do this |
|---|---|
| `productDescription` | **≤ 50 characters, one line, no emoji.** Longer text is cut to 50. It's shown on the Payment Page and may reach the acquirer, so make it readable, e.g. `Order SO-0042: 2 items`. |
| `statementDescriptor` | **5–20 characters of `A–Z 0–9 . - &` and spaces**, e.g. `ACME SHOP`. Other characters are removed and values shorter than 5 characters are dropped. It may not appear on every card statement: depends on the acquirer and issuer. |
| `generalPayerDetails.personName.title` | ≤ 20 characters. |
| `personName.fullName` | **English letters only**, ≤ 50 recommended (Thai and other non-Latin letters are removed). |
| `personName.firstName` / `middleName` / `lastName` | ≤ 30 each. Thai allowed. |

## Phones and addresses
| Field | Do this |
|---|---|
| `mobilePhoneCountryCode` | digits only, no `+`: `66` |
| `mobilePhone` | national number **without** the country code: `0861234567` |
| Country codes (`billAddrCountry`, airline `countryCode`) | **ISO 3166-1 numeric**, 3 digits: `764` for Thailand. Not `TH`/`THA`. List: https://en.wikipedia.org/wiki/List_of_ISO_3166_country_codes (the numeric column). |
| `billAddrState` | ISO 3166-2 code without the country prefix: `10` Bangkok |
| Card holder / payer names (`/nonUi`) | English letters and spaces only (`PC-B050085`), not all digits (`PC-B050089`). |

## Your own data
| Field | Do this |
|---|---|
| `userDefined1`–`userDefined10` | ≤ 150 characters each (`PC-B054513`), any characters. **What goes in each one is agreed with your PO** (so 2C2P can process it): don't use them without that agreement. They come back unchanged in notifications and inquiry. Only `userDefined1` can be passed on to the acquirer, and only if 2C2P sets that up. Meaning: `business-concepts.md`. |

## Amounts
- `amount` > 0 (`PC-B050005` for 0 or negative). Maximum: 12-digit `amountText`, i.e. 999,999,999,999 minor units (THB 9,999,999,999.99).
- `amount`, `amountText` and `decimalPlaces` must agree: `currencies.md`.
- A payment method may have its own amount range on your office. Outside it the method is missing from `availablePaymentTypes`, or you get `PC-B050035`.
- Settlement and refund can't exceed the original amount (settlement `PC-B050043`, refund `PC-B050040`).

## Dates
**Rule for every API: send every date-time as UTC with `Z`** (`2026-11-23T08:15:30Z`). **One exception: flight departure and arrival times** (`airlineData.flightSegments[].departure.dateTime` / `arrival.dateTime`): send them as the **local time at that airport**, as the flight is scheduled, **without** `Z` or an offset (`2026-12-01T08:30:00`). Departure = local time at the departure airport, arrival = local time at the arrival airport. Don't convert them to UTC, and **if you only have UTC, convert it to the airport's local time before sending**. [2C2P confirmed]
Invalid values may be ignored, so always send valid ISO 8601.

| API | Date-time fields you send | Format |
|---|---|---|
| every call with a body | `apiRequest.requestDateTime` | UTC `Z`, current time |
| `/prePaymentUi`, `/nonUi` | `paymentExpiryDateTime`, `linkExpiryDateTime` | UTC `Z` |
| `/prePaymentUi`, `/nonUi` | `recurringPaymentDetails.recurringEndDate` | date, not in the past |
| `/prePaymentUi`, `/nonUi` | `airlineData.bookingReference.bookingDateTime`, `airlineData.tickets[].ticketIssueDate` | UTC `Z` |
| `/prePaymentUi`, `/nonUi` | `airlineData.flightSegments[].departure.dateTime` / `arrival.dateTime` | **local airport time, no offset** (the exception) |
| `transactionList` | `advSearchParams.fromDate` / `toDate` | UTC `Z` |
| Refund | `refundLinkExpiryDatetime` (better left out) | UTC `Z` |
| `transactionStatus`, void, settlement | only `requestDateTime` (void/settlement), none (transactionStatus) | – |

**Responses and notifications:** every date-time PACO returns is UTC, even when the `Z` is missing (e.g. `validTillDateTime`): `responses/shared.md`.

| Field | Do this |
|---|---|
| `paymentExpiryDateTime`, `linkExpiryDateTime` | At least a few minutes in the future (too soon → `PC-B050061`, payment rejected). Omit them to use your account's defaults. Ask your PO what those are if it matters. |
| `recurringEndDate` | Required unless the plan is one-time. Not in the past. |
| `refundLinkExpiryDatetime` | **Leave it out** (account default). If sent it must be in the future, or every refund fails (`PC-B053558`). |
| `transactionList` `fromDate` / `toDate` | ISO 8601 with `Z` or an offset (none = UTC), both inclusive. Invalid values are ignored and the default is used, so check the results. Whole day: `…T00:00:00Z` to `…T23:59:59Z` (`fields/inquiry-transactionlist.md`). |

## URLs
| Field | Do this |
|---|---|
| `notificationUrls.backendUrl` | Absolute `https://` URL (http works, but use https), or `"-"` to use your office's configured URL. |
| `confirmationUrl`, `failedUrl`, `cancellationUrl` | Absolute URL (`https://` or an app deeplink), or `"-"` for PACO's result page. **≤ 1,000 characters each**, because PACO adds up to ~800 characters of query parameters. |

## Refund-specific
| Field | Do this |
|---|---|
| `localMakerChecker.*.username` | ≤ 80 characters (≤ 50 recommended): your admin user's login, or your system's name for automated refunds. |
| Emails (`maker.email`, `refundToBankAccount.clientEmail`) | Plain ASCII address, e.g. `ops@shop.example`, ≤ 100 recommended. |
| `refundToBankAccount.bankId` | A **2C2P bank ID in UUID form**, not a bank code like `002`. Get the list from 2C2P. |
| `refundToBankAccount.accountName` / `accountNumber` | ≤ 150 (Thai OK) / ≤ 30, digits only. |
| `refundNote` | ≤ 150, none of `; < > & / \ "`. |

## Leave out
- `issuerApprovalCode` on settlement, refund and void: not used. Leave it out.
- Refund: `refundNotificationURLs` (not used, and an invalid URL fails the refund), `pspMakerChecker`, `customFieldList`.
