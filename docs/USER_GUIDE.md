# ISO 8583 Playground &mdash; User Guide

This guide walks through common payment testing tasks with real examples. It assumes you have the app running locally &mdash; see the [Quick Start](../README.md#quick-start) in the README if you haven't set it up yet.

- [Build and Send Your First Message](#build-and-send-your-first-message)
- [Parse an Incoming Message](#parse-an-incoming-message)
- [Test an Authorization-to-Financial Flow](#test-an-authorization-to-financial-flow)
- [Run a Load Test](#run-a-load-test)
- [Create a Custom Specification](#create-a-custom-specification)
- [Convert Between ISO 8583 and ISO 20022](#convert-between-iso-8583-and-iso-20022)
- [Reference](#reference)
- [Troubleshooting](#troubleshooting)

---

## Build and Send Your First Message

This walkthrough builds a POS purchase authorization (0100), sends it to a test endpoint, and inspects the response.

### 1. Build the message

Open the **Create Message** tab. Set the MTI to `0100`, then add these data elements:

| DE | Name | Example Value |
|----|------|---------------|
| 2 | Primary Account Number | `4532015112830366` |
| 3 | Processing Code | `000000` |
| 4 | Transaction Amount | `000000010000` |
| 11 | System Trace Audit Number | `000001` |
| 14 | Expiration Date | `2812` |
| 22 | POS Entry Mode | `051` |
| 41 | Terminal ID | `TERM0001` |
| 42 | Merchant ID | `MERCHANT000001` |
| 49 | Currency Code | `840` |

For each element: select it from the dropdown, type the value, and press Enter (or click "Add DE").

Click **Create ISO 8583 Message**. You'll see:
- The raw hex message string
- A bitmap visualization highlighting the active data elements (DE 2, 3, 4, 11, 14, 22, 41, 42, 49)

### 2. Send it

Click **Use in Send Message** above the raw message. This transfers the hex to the Send tab automatically.

On the Send tab:
1. Enter the **host** and **port** of your test endpoint (e.g. `127.0.0.1:4634`)
2. Set the **RTT** timeout (increase to `5000` ms if your endpoint is slow)
3. Click **Send Message**

### 3. Inspect the response

The response panel shows two views:

- **Parsed Response** &mdash; MTI, response time, and every data element decoded. Look for DE 39 (Response Code): `00` means approved.
- **Raw Response** &mdash; The full hex string for debugging.

Click **Compare with Sent** to see a diff view:
- **New** (green) &mdash; elements only in the response (e.g. DE 38 Authorization ID, DE 39 Response Code)
- **Changed** (yellow) &mdash; elements with different values
- **Similar** (gray) &mdash; elements echoed back unchanged

---

## Parse an Incoming Message

When you receive a raw ISO 8583 hex string (from a log, packet capture, or another system), use the **Parse Message** tab to decode it.

### 1. Paste and parse

Paste the hex string into the text area. If the message includes a 4-byte ASCII length prefix, set **Message Length Header** to "4-digit"; otherwise leave it on "None".

Click **Parse Message**. If you don't have a message handy, click **Load Sample** to use a built-in example with 15 data elements.

### 2. Read the results

- **MTI** &mdash; shown with a human-readable breakdown (e.g. "ISO 8583:1987 / Financial / Request / Acquirer")
- **Bitmap** &mdash; toggle between a visual grid and hex/binary details
- **Data Elements** &mdash; every decoded field listed with ID, name, and value

### 3. Edit and re-send

Click any value to edit it inline. The raw message regenerates in real time as you make changes. For example, change DE 4 (Amount) from `000000010000` to `000000050000` to test a different amount.

For TLV elements (e.g. DE 114), expand the row to edit each sub-tag on its own. Typing re-encodes the field with the value's actual length; leaving the input pads it to the tag's defined length (`n` left-pads with `0`, `an` right-pads with spaces). You can also add a defined tag (it starts empty) or remove one. If the raw value doesn't parse as TLV, only the raw value is editable.

When ready, click **Send** to transfer the modified message to the Send tab.

---

## Test an Authorization-to-Financial Flow

A typical card payment involves two message pairs, and often a third:
1. **Authorization**: `0100` (request) &rarr; `0110` (response)
2. **Financial**: `0200` (request) &rarr; `0210` (response)
3. **Reversal** (optional): `0420` (request) &rarr; `0430` (response)

The **Flow Test** tab executes these exchanges in sequence. Each one inherits the
previous request and applies rules that read the previous response, so identifying
fields such as DE11 (STAN), DE37 (RRN) and DE4 (amount) carry forward automatically.

### 1. Set up the connection

Enter the host, port, and RTT timeout for your test endpoint.

### 2. Build the authorization request

The request MTI defaults to `0100` and the expected response to `0110`; both are
editable. Leave **Expect Response** blank to accept whatever MTI comes back.

Add elements manually or click **Parse & Import** to paste an existing hex message. A typical authorization request:

| DE | Name | Value |
|----|------|-------|
| 2 | PAN | `4532015112830366` |
| 3 | Processing Code | `000000` |
| 4 | Amount | `000000010000` |
| 11 | STAN | `000001` |
| 14 | Expiration Date | `2812` |
| 41 | Terminal ID | `TERM0001` |
| 42 | Merchant ID | `MERCHANT000001` |
| 49 | Currency Code | `840` |

### 3. Define the financial rules

The rules transform the authorization response into the financial request. Fields no
rule touches are inherited from the authorization unchanged. Common patterns:

**Copy the authorization ID into the financial request:**
- When: Always
- Set: DE 38 &rarr; Copy from response, source DE 38

**Carry forward the response code conditionally:**
- When: DE 39 == `00`
- Set: DE 39 &rarr; Set to `00`

**Override the MTI:**
- When: Always
- Set: MTI &rarr; Set to `0200`

Rules execute top to bottom. The UI shows warning badges for:
- **Dead rules** &mdash; unconditionally overwritten by a later "Always" rule
- **Overlapping rules** &mdash; same target field set by multiple rules (last one wins)

### 4. Add a reversal (optional)

Open **Reversal** and tick *Send a reversal after the financial transaction*. The
reversal inherits the financial request, so DE4, DE11 and DE37 already reference the
transaction being reversed.

**When it fires** &mdash; the *Send reversal* dropdown:

| Trigger | Fires when |
|---------|-----------|
| Always | After every financial transaction, whatever came back |
| On decline | DE39 differs from the **Approved DE39** code (default `00`) |
| On timeout | The financial transaction got no usable response |
| Never | Never &mdash; compare runs without changing the rest of the setup |

**Build DE90 from the original** stamps the 42-character Original Data Elements field
(original MTI + DE11 + DE7 + DE32 + DE33, each zero-filled to width). This is what
identifies the transaction being reversed; leave it on unless your host expects DE90 in
a different layout.

### 5. Run and review

Click **Run Flow Test**. The results panel shows:
- **Flow strip** &mdash; every exchange at a glance with its request MTI, response MTI, verdict and RTT. A reversal that did not fire is shown dashed with the reason.
- **Stats** &mdash; total time, per-exchange RTTs, and total delay
- **Rules Applied** &mdash; which rules matched during execution
- **Steps** &mdash; expand any step to see the raw message and parsed data elements

Each response carries a verdict: **OK**, **Declined** (DE39 is not the approved code),
**Wrong MTI** (the response MTI is not the expected one), or **No response** (nothing
usable came back).

---

## Run a Load Test

The **Simulator** tab sends high volumes of transactions with real-time metrics. Use it to stress-test endpoints, measure latency under load, and validate response code distribution.

### 1. Design the simulation

On the **Design** sub-tab:

1. Name the simulation (e.g. "POS Auth 100 TPS")
2. Set parameters:
   - **TPS**: `100` (transactions per second)
   - **Duration**: `5` (minutes)
   - **RTT Timeout**: `5000` (ms)
   - **Load Profile**: "Ramp Up" to start at 1 TPS and gradually increase
3. Build the request template with MTI `0100` and your data elements

### 2. Enable auto-generation

For realistic test data, enable auto-generation on individual elements:

| Strategy | Use for | Example |
|----------|---------|---------|
| `sequential` | STAN, RRN | DE 11 base `000000` &rarr; `000001`, `000002`, ... |
| `random` | Random amounts | DE 4 generates random numeric values |
| `timestamp` | Date/time fields | DE 7, 12, 13 generate current `MMDDhhmmss` |
| `luhn-pan` | Valid card numbers | DE 2 with BIN `453201` &rarr; valid PANs with Luhn check |

### 3. Enable response flow (optional)

Toggle **Response Flow** to chain `0100 &rarr; 0110 &rarr; 0200`:
- Set the expected response MTI (`0110`)
- Set the follow-up MTI (`0200`)
- Add or change elements on the follow-up (e.g. copy DE 38 from the 0110)

### 4. Save and run

Click **Save Definition** to export the config as JSON for reuse.

Switch to the **Run** sub-tab, enter the target host and port, and click **Start**.

### 5. Monitor in real time

The dashboard streams live metrics via SSE:

- **TPS / Sent / Received / Error Rate** &mdash; summary cards at the top
- **Response Time** &mdash; min, mean, median, P95, P99, max latency
- **TPS Over Time** &mdash; area chart showing throughput per second
- **Response Code Distribution** &mdash; table of response codes with counts (code `00` highlighted green)
- **RTT Distribution** &mdash; histogram buckets (&lt;50ms, 50-100ms, 100-200ms, 200-500ms, 500ms+)
- **Error Breakdown** &mdash; per-category error counts (RTT exceeded, connection reset, timeout)
- **Transaction Log** &mdash; scrolling table of the last 50 transactions

### 6. Download the report

After the simulation completes, click **Download Report** to get a ZIP containing:
- `report.json` &mdash; full structured data (config, summary, latency analysis, TPS history)
- `transactions.csv` &mdash; every transaction record
- `summary.txt` &mdash; human-readable text report

---

## Create a Custom Specification

If your environment uses a non-standard ISO 8583 variant (custom DEs, different lengths, proprietary TLV tags), define a custom specification so all tabs use your definitions.

### 1. Define elements

On the **Custom Spec** tab, enter a specification title (e.g. "ACME Payment Network v2.1").

For each custom element, fill in:
- **Element ID** (1-128)
- **Name**
- **Format**: `n` (numeric), `an` (alphanumeric), `ans` (alphanumeric + special), `b` (binary), `z` (track)
- **Length Type**: `fixed`, `llvar` (2-digit prefix), `lllvar` (3-digit prefix)
- **Max Length**

Use **Import from base** to start from a built-in definition and modify it.

### 2. Add TLV tags (optional)

For composite elements like DE 48 or DE 55, toggle **TLV Field** and add sub-tags:
- Tag ID (3 digits; `17` is padded to `017`)
- Name, type (`n` or `an`), length (1&ndash;999), and an optional description

Click the pencil on an existing tag to edit it, or ✕ to remove it.

### 3. Apply and export

- Click **Apply Specification** to activate for the current session. All tabs (Create, Parse, Send, Flow Test, Simulator) will use the merged definitions.
- Click **Export as JSON** to save for later reuse.
- Load it anytime from the header's **Load Spec** button without visiting the Custom Spec tab.

Custom specs are session-only &mdash; reloading the page reverts to built-in definitions unless you re-load the JSON file. The editor auto-saves drafts to `localStorage`.

---

## Convert Between ISO 8583 and ISO 20022

Use this when you're testing interoperability with a counterparty that has migrated to ISO 20022, validating field-by-field mappings before a certification, or generating sample XML to share with a partner. The converter handles both directions and reports which data elements survive the round-trip intact, which lose detail, and which have no equivalent in the target standard.

### 1. Pick a direction and family

Open the **ISO 20022 Converter** tab (under "Tools" in the sidebar).

- Set **Conversion Direction** to "ISO 8583 &rarr; ISO 20022" or the reverse.
- Set **ISO 20022 Family**:
  - **cain** &mdash; Acquirer &harr; Issuer (interbank interchange leg)
  - **caaa** &mdash; Acceptor &harr; Acquirer (POS terminal traffic)
  - **catp** &mdash; ATM (cash withdrawal cycle)

On the reverse direction, the family is auto-detected from the XML namespace and root element &mdash; the selector only controls which **Load Sample** you get.

### 2. Load a sample or paste your message

Click **Load Sample** to populate the input with a realistic example for the selected family:

| Family | Sample | Highlights |
|---|---|---|
| cain | $42.99 Visa coffee-shop authorization (MCC 5814, chip+PIN) | 17 data elements, attended POS, Brooklyn US |
| caaa | $89.50 Mastercard contactless hardware-store auth (MCC 5251) | `Hdr`/`Body` envelope, contactless capability, Los Angeles US |
| catp | $200.00 Visa ATM cash withdrawal from savings (MCC 6011) | `ATMId` block, unattended, processing code `011000` |

Or paste your own raw hex (forward direction) or XML (reverse direction).

### 3. Convert

Click **Convert**. The right column populates with:

- The output message &mdash; ISO 20022 XML or ISO 8583 raw hex
- A **Mapping Report** with three categories
- Any errors or warnings the converter raised

### 4. Read the mapping report

Every data element falls into one of three buckets:

- **Mapped** (green) &mdash; fully converted, no information lost. DE 2 (PAN), DE 4 (Amount), DE 11 (STAN) are typical.
- **Partial** (yellow) &mdash; converted, but the target format can't carry everything. DE 22 (POS Entry Mode) and DE 43 (Merchant Name/Location) are typical: their composite structure is split across multiple ISO 20022 elements with some detail dropped on the floor.
- **Unmapped** (gray) &mdash; no equivalent in the target standard. DE 52 (PIN Data) and DE 60-63 (private/network-specific) are typical; the converter explains why each one was skipped.

A clean round-trip across cain looks like ~12-14 mapped, 2-3 partial, and 0-3 unmapped depending on which DEs your message uses.

### 5. Copy or download the output

Use **Copy** to put the output on your clipboard. Use **Download** to save it as a file:

- ISO 20022 output &rarr; `.xml` named after the message type (e.g. `cain.001.xml`)
- ISO 8583 output &rarr; `.txt` named `iso8583-<family>-<mti>.txt` (e.g. `iso8583-caaa-0100.txt`)

### A note on the catp family

The published catp catalog handles ATM reversals differently from the rest of the withdrawal cycle. The converter uses `catp.018` / `catp.019` for the 0400 / 0410 reversal pair to keep all three families symmetric (six messages each); these names follow the withdrawal pattern but are not part of the official ISO 20022 catp catalog. Cain and caaa use real published message numbers throughout.

---

## Reference

### Message format

```
MTI (4 digits) + Bitmap (16 or 32 hex chars) + Data Elements
```

- Optional 4-digit ASCII length prefix (`messageLengthType: "4"` or `"none"`)
- Primary bitmap covers DE 1-64; secondary bitmap (if DE 1 bit is set) extends to DE 65-128
- Variable-length fields: `LLVAR` (2-digit length) or `LLLVAR` (3-digit length)
- TLV sub-fields: `TAG(3) + LENGTH(3) + VALUE` for EMV and composite data
- Wire protocol: 4-byte ASCII length header on every TCP message

### Common MTI values

| MTI | Description |
|-----|-------------|
| `0100` | Authorization request |
| `0110` | Authorization response |
| `0200` | Financial request (purchase) |
| `0210` | Financial response |
| `0400` | Reversal request |
| `0410` | Reversal response |
| `0420` | Reversal advice (Flow Test default) |
| `0430` | Reversal advice response |
| `0800` | Network management request |
| `0810` | Network management response |

### ISO 20022 message families

The converter maps each ISO 8583 MTI to one message type per family:

| MTI | cain | caaa | catp |
|-----|------|------|------|
| `0100` | `cain.001` | `caaa.001` | `catp.014` |
| `0110` | `cain.002` | `caaa.002` | `catp.015` |
| `0200` | `cain.003` | `caaa.003` | `catp.016` |
| `0210` | `cain.004` | `caaa.004` | `catp.017` |
| `0400` | `cain.005` | `caaa.009` | `catp.018` &dagger; |
| `0410` | `cain.006` | `caaa.010` | `catp.019` &dagger; |

&dagger; `catp.018` / `catp.019` are not part of the published ISO 20022 catp catalog &mdash; see the [Convert Between ISO 8583 and ISO 20022](#convert-between-iso-8583-and-iso-20022) section for context.

### Common response codes (DE 39)

| Code | Meaning |
|------|---------|
| `00` | Approved |
| `01` | Refer to issuer |
| `05` | Do not honor |
| `12` | Invalid transaction |
| `14` | Invalid card number |
| `51` | Insufficient funds |
| `54` | Expired card |
| `91` | Issuer unavailable |

### Cross-tab transfers

Messages can flow between tabs without copy-pasting:
- **Create &rarr; Send**: Click "Use in Send Message" on the generated message
- **Parse &rarr; Send**: Click "Send" after parsing/editing

### Bitmap visualization

The 16&times;8 grid shows all 128 data element positions. Active bits are highlighted and clickable &mdash; clicking scrolls to that element in the data elements table.

### Configuration

For all environment variables (feature flags, TCP tuning, worker limits), see the [Configuration](../README.md#configuration) section in the README.

---

## Troubleshooting

**Simulator returns "Worker not built" errors.** Run `npm run build:workers` to bundle the simulator worker. The `npm run dev` command does this automatically, but `nuxt dev` alone does not.

**Messages fail to parse with length header errors.** Toggle the "Message Length Header" selector between "None" and "4-digit" and re-parse. The parser offers a "Re-parse without header" button when it detects a mismatch.

**Send / Flow Test / Simulator tabs are missing.** Check the feature flags in `.env`. Set `NUXT_PUBLIC_ENABLE_SEND`, `NUXT_PUBLIC_ENABLE_SIMULATOR`, and `NUXT_PUBLIC_ENABLE_FLOW_TEST` to `true`.

**Connection timeouts.** Verify the host and port are correct and the endpoint is reachable. Increase the RTT timeout for high-latency endpoints. The simulator connection pool is automatically capped at `min(TPS, 50)`.

**Custom spec not taking effect.** Click "Apply Specification" on the Custom Spec tab. Specs are session-only &mdash; reload the page reverts to built-in definitions.

**Dark mode not persisting.** Theme preference is stored in `localStorage`. Clearing browser data resets to light mode.
