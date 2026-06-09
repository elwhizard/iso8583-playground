import { describe, it, expect } from "vitest";
import {
  iso8583ToCain,
  cainToIso8583,
  iso8583ToIso20022,
  iso20022ToIso8583,
} from "./converter";
import {
  numericCurrencyToAlpha,
  alphaCurrencyToNumeric,
  amountToXml,
  xmlToAmount,
  transmissionDateTimeToIso,
  isoToTransmissionDateTime,
  localDateTimeToIso,
  isoToLocalDateTime,
  expiryToIso,
  isoToExpiry,
  processingCodeToTxType,
  txTypeToProcessingCode,
  responseCodeToIso20022,
  iso20022ToResponseCode,
  posEntryModeToCapability,
  capabilityToPosEntryMode,
  merchantNameToStructured,
  structuredToMerchantName,
  posConditionToAttendance,
  attendanceToPosCondition,
} from "./value-transforms";
import { createNode, insertAtPath, serializeXml, applyInsertions, findElement, getElementText } from "./xml-builder";

describe("cain-value-transforms", () => {
  describe("currency", () => {
    it("converts numeric to alpha", () => {
      expect(numericCurrencyToAlpha("840")).toBe("USD");
      expect(numericCurrencyToAlpha("978")).toBe("EUR");
      expect(numericCurrencyToAlpha("392")).toBe("JPY");
    });

    it("passes through unknown codes", () => {
      expect(numericCurrencyToAlpha("001")).toBe("001");
    });

    it("converts alpha to numeric", () => {
      expect(alphaCurrencyToNumeric("USD")).toBe("840");
      expect(alphaCurrencyToNumeric("EUR")).toBe("978");
    });

    it("passes through unknown alpha codes", () => {
      expect(alphaCurrencyToNumeric("XYZ")).toBe("XYZ");
    });
  });

  describe("amount", () => {
    it("converts DE4 with 2-decimal currency", () => {
      expect(amountToXml("000000001000", "840")).toEqual({ amount: "10.00", currency: "USD" });
    });

    it("converts DE4 with 0-decimal currency", () => {
      expect(amountToXml("000000001000", "392")).toEqual({ amount: "1000", currency: "JPY" });
    });

    it("converts zero amount", () => {
      expect(amountToXml("000000000000", "840")).toEqual({ amount: "0.00", currency: "USD" });
    });

    it("converts back from XML", () => {
      expect(xmlToAmount("10.00", "USD")).toEqual({ de4: "000000001000", de49: "840" });
    });

    it("converts back zero-decimal currency", () => {
      expect(xmlToAmount("1000", "JPY")).toEqual({ de4: "000000001000", de49: "392" });
    });

    it("round-trips large amounts", () => {
      const { amount, currency } = amountToXml("000123456789", "978");
      const { de4, de49 } = xmlToAmount(amount, currency);
      expect(de4).toBe("000123456789");
      expect(de49).toBe("978");
    });
  });

  describe("transmissionDateTime", () => {
    it("converts MMDDhhmmss to ISO 8601", () => {
      expect(transmissionDateTimeToIso("0615143022")).toBe("2025-06-15T14:30:22");
    });

    it("converts back from ISO 8601", () => {
      expect(isoToTransmissionDateTime("2025-06-15T14:30:22")).toBe("0615143022");
    });

    it("passes through invalid input", () => {
      expect(transmissionDateTimeToIso("short")).toBe("short");
    });
  });

  describe("localDateTime", () => {
    it("converts DE12+DE13 to ISO 8601", () => {
      expect(localDateTimeToIso("143022", "0615")).toBe("2025-06-15T14:30:22");
    });

    it("converts back", () => {
      expect(isoToLocalDateTime("2025-06-15T14:30:22")).toEqual({ de12: "143022", de13: "0615" });
    });
  });

  describe("expiry", () => {
    it("converts YYMM to YYYY-MM", () => {
      expect(expiryToIso("2512")).toBe("2025-12");
    });

    it("handles 1900s", () => {
      expect(expiryToIso("9903")).toBe("1999-03");
    });

    it("converts back", () => {
      expect(isoToExpiry("2025-12")).toBe("2512");
    });
  });

  describe("processingCode", () => {
    it("converts purchase", () => {
      expect(processingCodeToTxType("000000")).toEqual({ txType: "CRDP", fromAcct: "DFLT", toAcct: "DFLT" });
    });

    it("converts cash advance from savings", () => {
      expect(processingCodeToTxType("011000")).toEqual({ txType: "CSHW", fromAcct: "SVGS", toAcct: "DFLT" });
    });

    it("converts refund", () => {
      expect(processingCodeToTxType("200000")).toEqual({ txType: "RFND", fromAcct: "DFLT", toAcct: "DFLT" });
    });

    it("converts back", () => {
      expect(txTypeToProcessingCode("CRDP", "DFLT", "DFLT")).toBe("000000");
      expect(txTypeToProcessingCode("CSHW", "SVGS", "DFLT")).toBe("011000");
    });
  });

  describe("responseCode", () => {
    it("converts approved", () => {
      expect(responseCodeToIso20022("00")).toBe("APPR");
    });

    it("converts decline", () => {
      expect(responseCodeToIso20022("05")).toBe("DECL");
      expect(responseCodeToIso20022("51")).toBe("DECL");
    });

    it("converts technical error", () => {
      expect(responseCodeToIso20022("96")).toBe("TECH");
    });

    it("converts back", () => {
      expect(iso20022ToResponseCode("APPR")).toBe("00");
      expect(iso20022ToResponseCode("DECL")).toBe("05");
      expect(iso20022ToResponseCode("TECH")).toBe("96");
    });
  });

  describe("posEntryMode", () => {
    it("converts magnetic stripe with PIN", () => {
      expect(posEntryModeToCapability("021")).toEqual({ panEntry: "MGST", pinEntry: "PINP" });
    });

    it("converts chip without PIN", () => {
      expect(posEntryModeToCapability("052")).toEqual({ panEntry: "CICC", pinEntry: "NPIN" });
    });

    it("converts contactless", () => {
      expect(posEntryModeToCapability("070")).toEqual({ panEntry: "CTLS", pinEntry: "UNKN" });
    });

    it("converts back", () => {
      expect(capabilityToPosEntryMode("MGST", "PINP")).toBe("021");
      expect(capabilityToPosEntryMode("CICC", "NPIN")).toBe("052");
    });
  });

  describe("posCondition", () => {
    it("converts attended", () => {
      expect(posConditionToAttendance("00")).toBe("ATTD");
    });

    it("converts unattended", () => {
      expect(posConditionToAttendance("02")).toBe("UATT");
    });

    it("converts back", () => {
      expect(attendanceToPosCondition("ATTD")).toBe("00");
      expect(attendanceToPosCondition("UATT")).toBe("02");
    });
  });

  describe("merchantName", () => {
    it("parses fixed-width DE43", () => {
      const de43 = "Test Merchant            New York     US";
      expect(merchantNameToStructured(de43)).toEqual({
        name: "Test Merchant",
        city: "New York",
        country: "US",
      });
    });

    it("builds fixed-width DE43", () => {
      const result = structuredToMerchantName("Test Merchant", "New York", "US");
      expect(result.length).toBe(40);
      expect(result.substring(0, 25).trim()).toBe("Test Merchant");
      expect(result.substring(25, 38).trim()).toBe("New York");
      expect(result.substring(38, 40)).toBe("US");
    });

    it("handles short input", () => {
      const result = merchantNameToStructured("Short");
      expect(result.name).toBe("Short");
      expect(result.city).toBe("");
      expect(result.country).toBe("");
    });
  });
});

describe("cain-xml-builder", () => {
  it("inserts at nested path", () => {
    const root = createNode("root");
    insertAtPath(root, "A.B.C", "hello");
    expect(root.children[0].tag).toBe("A");
    expect(root.children[0].children[0].tag).toBe("B");
    expect(root.children[0].children[0].children[0].tag).toBe("C");
    expect(root.children[0].children[0].children[0].text).toBe("hello");
  });

  it("merges paths with common prefix", () => {
    const root = createNode("root");
    insertAtPath(root, "A.B", "first");
    insertAtPath(root, "A.C", "second");
    expect(root.children.length).toBe(1);
    expect(root.children[0].tag).toBe("A");
    expect(root.children[0].children.length).toBe(2);
  });

  it("serializes to XML string", () => {
    const root = createNode("root");
    insertAtPath(root, "Child", "value");
    const xml = serializeXml(root);
    expect(xml).toContain("<root>");
    expect(xml).toContain("<Child>value</Child>");
    expect(xml).toContain("</root>");
  });

  it("escapes special characters", () => {
    const root = createNode("root");
    insertAtPath(root, "Val", "a<b&c");
    const xml = serializeXml(root);
    expect(xml).toContain("a&lt;b&amp;c");
  });

  it("applies multiple insertions", () => {
    const root = createNode("root");
    applyInsertions(root, [
      { path: "A.X", value: "1" },
      { path: "A.Y", value: "2" },
      { path: "B", value: "3" },
    ]);
    expect(root.children.length).toBe(2);
    expect(root.children[0].children.length).toBe(2);
  });

  it("handles attributes", () => {
    const root = createNode("root");
    insertAtPath(root, "Amt", "10.00", { Ccy: "USD" });
    const xml = serializeXml(root);
    expect(xml).toContain('Ccy="USD"');
    expect(xml).toContain("10.00");
  });
});

describe("xml parsing helpers", () => {
  function parseXml(xmlStr: string): Element {
    const doc = new DOMParser().parseFromString(xmlStr, "text/xml");
    return doc.documentElement;
  }

  it("finds nested elements", () => {
    const root = parseXml("<Root><A><B><C>val</C></B></A></Root>");
    const el = findElement(root, "A.B.C");
    expect(el).not.toBeNull();
    expect(el!.textContent).toBe("val");
  });

  it("returns null for missing path", () => {
    const root = parseXml("<Root><A>val</A></Root>");
    expect(findElement(root, "A.B.C")).toBeNull();
  });

  it("gets element text", () => {
    const root = parseXml("<Root><A><B>hello</B></A></Root>");
    expect(getElementText(root, "A.B")).toBe("hello");
  });
});

describe("iso8583ToCain", () => {
  it("converts 0100 authorization request", () => {
    const result = iso8583ToCain("0100", {
      2: "4111111111111111",
      3: "000000",
      4: "000000001000",
      11: "123456",
      41: "TERM0001",
      42: "MERCHANT123456 ",
      49: "840",
    });

    expect(result.errors).toEqual([]);
    expect(result.messageType).toBe("cain.001");
    expect(result.messageDescription).toBe("Acquirer Authorisation Initiation");
    expect(result.xml).toContain('xmlns="urn:iso:std:iso:20022:tech:xsd:cain.001.001.03"');
    expect(result.xml).toContain("<AcqrAuthstnInitn>");
    expect(result.xml).toContain("<PAN>4111111111111111</PAN>");
    expect(result.xml).toContain("<TxTp>CRDP</TxTp>");
    expect(result.xml).toContain('Ccy="USD"');
    expect(result.xml).toContain("10.00");
    expect(result.xml).toContain("<SysTracAudtNb>123456</SysTracAudtNb>");
    expect(result.xml).toContain("<Id>TERM0001</Id>");
    expect(result.mappedFields.length).toBeGreaterThan(0);
  });

  it("converts 0110 authorization response", () => {
    const result = iso8583ToCain("0110", {
      2: "4111111111111111",
      4: "000000001000",
      38: "ABC123",
      39: "00",
      49: "840",
    });

    expect(result.errors).toEqual([]);
    expect(result.messageType).toBe("cain.002");
    expect(result.xml).toContain("<AcqrAuthstnRspn>");
    expect(result.xml).toContain("<AuthstnCd>ABC123</AuthstnCd>");
    expect(result.xml).toContain("<Rslt>APPR</Rslt>");
  });

  it("converts 0200 financial request", () => {
    const result = iso8583ToCain("0200", {
      2: "4111111111111111",
      4: "000000005000",
      49: "978",
    });

    expect(result.messageType).toBe("cain.003");
    expect(result.xml).toContain("<AcqrFinInitn>");
    expect(result.xml).toContain('Ccy="EUR"');
    expect(result.xml).toContain("50.00");
  });

  it("converts 0400 reversal", () => {
    const result = iso8583ToCain("0400", {
      2: "4111111111111111",
      4: "000000001000",
      49: "840",
      90: "010000000100000000000100000000060100123456",
    });

    expect(result.messageType).toBe("cain.005");
    expect(result.xml).toContain("<AcqrRvslInitn>");
    expect(result.xml).toContain("<OrgnlTxData>");
  });

  it("rejects unsupported MTI", () => {
    const result = iso8583ToCain("0800", {});
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0]).toContain("0800");
  });

  it("reports unmapped private DEs", () => {
    const result = iso8583ToCain("0100", {
      2: "4111111111111111",
      49: "840",
      62: "private data",
      63: "more private",
    });

    const unmappedIds = result.unmappedFields.map((f) => f.deId);
    expect(unmappedIds).toContain(62);
    expect(unmappedIds).toContain(63);
  });

  it("reports partial mappings as warnings", () => {
    const result = iso8583ToCain("0100", {
      22: "051",
      43: "Test Merchant             New York     US",
    });

    expect(result.partialFields.length).toBeGreaterThan(0);
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it("handles merchant name mapping", () => {
    const result = iso8583ToCain("0100", {
      43: "Test Merchant            New York     US",
    });

    expect(result.xml).toContain("<CmonNm>Test Merchant</CmonNm>");
    expect(result.xml).toContain("<TwnNm>New York</TwnNm>");
    expect(result.xml).toContain("<Ctry>US</Ctry>");
  });

  it("handles date/time conversion", () => {
    const result = iso8583ToCain("0100", {
      7: "0615143022",
      12: "143022",
      13: "0615",
      14: "2512",
    });

    expect(result.xml).toContain("2025-06-15T14:30:22");
    expect(result.xml).toContain("<XpryDt>2025-12</XpryDt>");
  });
});

describe("cainToIso8583", () => {
  it("converts cain.001 to 0100", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:cain.001.001.03">
  <AcqrAuthstnInitn>
    <Envt>
      <Card>
        <PlainCardData>
          <PAN>4111111111111111</PAN>
        </PlainCardData>
      </Card>
      <POI>
        <Id><Id>TERM0001</Id></Id>
      </POI>
    </Envt>
    <Tx>
      <TxTp>CRDP</TxTp>
      <TxId>
        <SysTracAudtNb>123456</SysTracAudtNb>
      </TxId>
      <TxAmts>
        <TtlAmt Ccy="USD">10.00</TtlAmt>
      </TxAmts>
    </Tx>
  </AcqrAuthstnInitn>
</Document>`;

    const result = cainToIso8583(xml);
    expect(result.errors).toEqual([]);
    expect(result.mti).toBe("0100");
    expect(result.dataElements[2]).toBe("4111111111111111");
    expect(result.dataElements[3]).toBe("000000");
    expect(result.dataElements[4]).toBe("000000001000");
    expect(result.dataElements[11]).toBe("123456");
    expect(result.dataElements[41]).toBe("TERM0001");
    expect(result.dataElements[49]).toBe("840");
    expect(result.raw.length).toBeGreaterThan(0);
  });

  it("converts cain.002 response", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:cain.002.001.03">
  <AcqrAuthstnRspn>
    <Envt>
      <Card>
        <PlainCardData>
          <PAN>4111111111111111</PAN>
        </PlainCardData>
      </Card>
    </Envt>
    <Tx>
      <TxAmts>
        <TtlAmt Ccy="USD">10.00</TtlAmt>
      </TxAmts>
      <AuthstnRslt>
        <AuthstnCd>ABC123</AuthstnCd>
        <RspnToAuthstn>
          <Rslt>APPR</Rslt>
        </RspnToAuthstn>
      </AuthstnRslt>
    </Tx>
  </AcqrAuthstnRspn>
</Document>`;

    const result = cainToIso8583(xml);
    expect(result.mti).toBe("0110");
    expect(result.dataElements[38]).toBe("ABC123");
    expect(result.dataElements[39]).toBe("00");
  });

  it("rejects invalid XML", () => {
    const result = cainToIso8583("not xml at all");
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it("rejects unknown message type", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:cain.099.001.01">
  <UnknownMsg></UnknownMsg>
</Document>`;
    const result = cainToIso8583(xml);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it("handles empty document", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?><Document xmlns="urn:iso:std:iso:20022:tech:xsd:cain.001.001.03"></Document>`;
    const result = cainToIso8583(xml);
    expect(result.errors.length).toBeGreaterThan(0);
  });
});

describe("round-trip conversion", () => {
  const testCases: { mti: string; des: Record<number, string>; label: string }[] = [
    {
      label: "0100 auth request",
      mti: "0100",
      des: {
        2: "4111111111111111",
        3: "000000",
        4: "000000001000",
        11: "123456",
        37: "123456789012",
        41: "TERM0001",
        42: "MERCHANT123456 ",
        49: "840",
      },
    },
    {
      label: "0110 auth response",
      mti: "0110",
      des: {
        2: "4111111111111111",
        4: "000000005000",
        38: "ABC123",
        39: "00",
        49: "978",
      },
    },
    {
      label: "0200 financial request",
      mti: "0200",
      des: {
        2: "5500000000000004",
        3: "000000",
        4: "000000100000",
        11: "654321",
        49: "826",
      },
    },
    {
      label: "0400 reversal",
      mti: "0400",
      des: {
        2: "4111111111111111",
        4: "000000001000",
        11: "999999",
        49: "840",
      },
    },
  ];

  for (const tc of testCases) {
    it(`round-trips ${tc.label}`, () => {
      const forward = iso8583ToCain(tc.mti, tc.des);
      expect(forward.errors).toEqual([]);

      const back = cainToIso8583(forward.xml);
      expect(back.errors).toEqual([]);
      expect(back.mti).toBe(tc.mti);

      for (const [deId, value] of Object.entries(tc.des)) {
        const id = parseInt(deId, 10);
        if (id === 49 || id === 50) continue;
        // DE41/42 get trimmed in XML (ISO 20022 doesn't pad)
        if (id === 41 || id === 42) {
          expect(back.dataElements[id]).toBe(value.trim());
        } else {
          expect(back.dataElements[id]).toBe(value);
        }
      }
    });
  }
});

describe("caaa family", () => {
  it("converts 0100 to caaa.001 with Hdr/Body structure", () => {
    const result = iso8583ToIso20022(
      "0100",
      {
        2: "5555555555554444",
        3: "000000",
        4: "000000008950",
        7: "0607143015",
        11: "124589",
        41: "POSA1201",
        49: "840",
      },
      "caaa",
    );

    expect(result.errors).toEqual([]);
    expect(result.family).toBe("caaa");
    expect(result.messageType).toBe("caaa.001");
    expect(result.messageDescription).toBe("Acceptor Authorisation Request");
    expect(result.xml).toContain('xmlns="urn:iso:std:iso:20022:tech:xsd:caaa.001.001.11"');
    expect(result.xml).toContain("<AccptrAuthstnReq>");
    expect(result.xml).toContain("<Hdr>");
    expect(result.xml).toContain("<MsgFctn>AUTQ</MsgFctn>");
    expect(result.xml).toContain("<XchgId>124589</XchgId>");
    expect(result.xml).toContain("<Body>");
    expect(result.xml).toContain("<PAN>5555555555554444</PAN>");
    expect(result.xml).toContain('Ccy="USD"');
    expect(result.xml).toContain("89.50");
  });

  it("converts 0110 to caaa.002 with response code", () => {
    const result = iso8583ToIso20022(
      "0110",
      {
        2: "5555555555554444",
        4: "000000008950",
        38: "AUTH99",
        39: "00",
        49: "840",
      },
      "caaa",
    );

    expect(result.errors).toEqual([]);
    expect(result.messageType).toBe("caaa.002");
    expect(result.xml).toContain("<AccptrAuthstnRspn>");
    expect(result.xml).toContain("<MsgFctn>AUTP</MsgFctn>");
    expect(result.xml).toContain("<AuthstnCd>AUTH99</AuthstnCd>");
    expect(result.xml).toContain("<Rslt>APPR</Rslt>");
  });

  it("converts 0400 to caaa.009 reversal advice", () => {
    const result = iso8583ToIso20022(
      "0400",
      { 2: "5555555555554444", 4: "000000008950", 11: "999888", 49: "840" },
      "caaa",
    );

    expect(result.messageType).toBe("caaa.009");
    expect(result.xml).toContain("<AccptrRvslAdvc>");
    expect(result.xml).toContain("<MsgFctn>RVRA</MsgFctn>");
  });

  it("auto-detects caaa on reverse direction", () => {
    const forward = iso8583ToIso20022(
      "0100",
      { 2: "5555555555554444", 4: "000000008950", 11: "124589", 49: "840" },
      "caaa",
    );
    const back = iso20022ToIso8583(forward.xml);
    expect(back.errors).toEqual([]);
    expect(back.family).toBe("caaa");
    expect(back.mti).toBe("0100");
    expect(back.dataElements[2]).toBe("5555555555554444");
    expect(back.dataElements[4]).toBe("000000008950");
  });

  it("round-trips caaa.003 completion advice", () => {
    const des = {
      2: "5555555555554444",
      3: "000000",
      4: "000000008950",
      11: "124589",
      37: "614014124589",
      41: "POSA1201",
      49: "840",
    };
    const forward = iso8583ToIso20022("0200", des, "caaa");
    expect(forward.errors).toEqual([]);
    expect(forward.messageType).toBe("caaa.003");

    const back = iso20022ToIso8583(forward.xml);
    expect(back.errors).toEqual([]);
    expect(back.family).toBe("caaa");
    expect(back.mti).toBe("0200");
    for (const [id, v] of Object.entries(des)) {
      if (id === "49" || id === "41") continue;
      expect(back.dataElements[parseInt(id, 10)]).toBe(v);
    }
    expect(back.dataElements[41]).toBe("POSA1201");
  });
});

describe("catp family", () => {
  it("converts 0200 to catp.016 with ATM structure", () => {
    const result = iso8583ToIso20022(
      "0200",
      {
        2: "4012888888881881",
        3: "011000",
        4: "000000020000",
        11: "778234",
        25: "02",
        41: "ATMNYC23",
        43: "Chase Branch ATM         New York     US",
        49: "840",
      },
      "catp",
    );

    expect(result.errors).toEqual([]);
    expect(result.family).toBe("catp");
    expect(result.messageType).toBe("catp.016");
    expect(result.messageDescription).toBe("ATM Withdrawal Completion Advice");
    expect(result.xml).toContain('xmlns="urn:iso:std:iso:20022:tech:xsd:catp.016.001.06"');
    expect(result.xml).toContain("<ATMWdrwlCmpltnAdvc>");
    expect(result.xml).toContain("<MsgFctn>WCAV</MsgFctn>");
    expect(result.xml).toContain("<ATMId>");
    expect(result.xml).toContain("<Id>ATMNYC23</Id>");
    expect(result.xml).toContain("<PAN>4012888888881881</PAN>");
    expect(result.xml).toContain("<ReqdAmt>");
    expect(result.xml).toContain("<Amt Ccy=\"USD\">200.00</Amt>");
    expect(result.xml).toContain("<TxTp>CSHW</TxTp>");
    expect(result.xml).toContain("<FrAcctTp>SVGS</FrAcctTp>");
    expect(result.xml).toContain("<AttnddnceCntxt>UATT</AttnddnceCntxt>");
  });

  it("converts 0100 to catp.014 withdrawal request", () => {
    const result = iso8583ToIso20022(
      "0100",
      { 2: "4012888888881881", 4: "000000020000", 11: "778234", 49: "840" },
      "catp",
    );

    expect(result.messageType).toBe("catp.014");
    expect(result.xml).toContain("<ATMWdrwlReq>");
    expect(result.xml).toContain("<MsgFctn>WDRQ</MsgFctn>");
  });

  it("auto-detects catp on reverse direction", () => {
    const forward = iso8583ToIso20022(
      "0200",
      { 2: "4012888888881881", 4: "000000020000", 11: "778234", 41: "ATMNYC23", 49: "840" },
      "catp",
    );
    const back = iso20022ToIso8583(forward.xml);
    expect(back.errors).toEqual([]);
    expect(back.family).toBe("catp");
    expect(back.mti).toBe("0200");
    expect(back.dataElements[2]).toBe("4012888888881881");
    expect(back.dataElements[41]).toBe("ATMNYC23");
  });

  it("round-trips catp.014 withdrawal request", () => {
    const des = {
      2: "4012888888881881",
      3: "011000",
      4: "000000020000",
      11: "778234",
      37: "615818778234",
      41: "ATMNYC23",
      49: "840",
    };
    const forward = iso8583ToIso20022("0100", des, "catp");
    expect(forward.errors).toEqual([]);

    const back = iso20022ToIso8583(forward.xml);
    expect(back.errors).toEqual([]);
    expect(back.family).toBe("catp");
    expect(back.mti).toBe("0100");
    for (const [id, v] of Object.entries(des)) {
      if (id === "49" || id === "41") continue;
      expect(back.dataElements[parseInt(id, 10)]).toBe(v);
    }
    expect(back.dataElements[41]).toBe("ATMNYC23");
  });
});

describe("family auto-detection", () => {
  it("detects each family from XML namespace + root element", () => {
    const cainXml = iso8583ToIso20022("0100", { 2: "4111111111111111", 49: "840" }, "cain").xml;
    const caaaXml = iso8583ToIso20022("0100", { 2: "5555555555554444", 49: "840" }, "caaa").xml;
    const catpXml = iso8583ToIso20022("0100", { 2: "4012888888881881", 49: "840" }, "catp").xml;

    expect(iso20022ToIso8583(cainXml).family).toBe("cain");
    expect(iso20022ToIso8583(caaaXml).family).toBe("caaa");
    expect(iso20022ToIso8583(catpXml).family).toBe("catp");
  });
});
