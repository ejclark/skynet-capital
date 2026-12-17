import {
  axisDollars,
  fractionPercent,
  MINUS,
  percentTone,
  priceDollars,
  signedMoney,
  signedPercent,
  signedPriceDollars,
  signedWholeDollars,
  signOf,
  wholeDollars,
  withMinus,
} from "../../src/ui";

/**
 * The number shapes every member screen shares (#5204). WHEN a loss, drawdown or negative change is
 * shown, THE number SHALL carry a real minus (U+2212), never a hyphen; WHEN a chart axis shows
 * dollars, THE ticks SHALL carry '$' and thousands separators. Precision stays each call site's
 * today (the consistency round picks one), so the shapes take it as an argument.
 */

describe("MINUS", () => {
  it("is the real minus sign, not a hyphen", () => {
    expect(MINUS).toBe("−");
    expect(MINUS).not.toBe("-");
  });
});

describe("withMinus", () => {
  it("rewrites a server figure's leading hyphen as a real minus", () => {
    expect(withMinus("-$412")).toBe(`${MINUS}$412`);
    expect(withMinus("-3.2%")).toBe(`${MINUS}3.2%`);
  });

  it("leaves a gain, a dash and an inner hyphen alone", () => {
    expect(withMinus("+$412")).toBe("+$412");
    expect(withMinus("—")).toBe("—");
    expect(withMinus("Sep 1-2")).toBe("Sep 1-2");
  });
});

describe("signOf", () => {
  it("leads a gain with a plus, a loss with a real minus, and zero with nothing", () => {
    expect(signOf(5)).toBe("+");
    expect(signOf(-5)).toBe(MINUS);
    expect(signOf(0)).toBe("");
  });
});

describe("signedPercent", () => {
  it("writes a gain and a loss with a written sign at the precision asked for", () => {
    expect(signedPercent(3.5, 1)).toBe("+3.5%");
    expect(signedPercent(-0.75, 2)).toBe(`${MINUS}0.75%`);
    expect(signedPercent(-12.345, 1)).toBe(`${MINUS}12.3%`);
  });

  it("never prints a hyphen for a loss", () => {
    expect(signedPercent(-0.8, 1)).not.toContain("-");
  });

  it("writes zero, and a move that rounds to zero, unsigned — '+0.0%' would claim a gain", () => {
    expect(signedPercent(0, 1)).toBe("0.0%");
    expect(signedPercent(-0.01, 1)).toBe("0.0%");
    expect(signedPercent(0.004, 2)).toBe("0.00%");
  });
});

describe("percentTone", () => {
  it("tones the figure signedPercent prints, so a move that reads '0.0%' is flat, not a loss", () => {
    expect(percentTone(-0.04, 1)).toBe("flat");
    expect(percentTone(0.04, 1)).toBe("flat");
    expect(percentTone(0, 1)).toBe("flat");
    expect(percentTone(-1.2, 1)).toBe("neg");
    expect(percentTone(3.5, 1)).toBe("pos");
  });
});

describe("axisDollars", () => {
  it("writes an equity tick in whole dollars with $ and thousands commas", () => {
    expect(axisDollars(1_007_500)).toBe("$1,007,500");
    expect(axisDollars(99_999.6)).toBe("$100,000");
    expect(axisDollars(0)).toBe("$0");
  });

  it("puts a real minus ahead of the dollar sign below zero", () => {
    expect(axisDollars(-1_200)).toBe(`${MINUS}$1,200`);
  });
});

describe("wholeDollars", () => {
  it("writes an amount in whole dollars with $ and commas, unsigned above zero", () => {
    expect(wholeDollars(30_000)).toBe("$30,000");
    expect(wholeDollars(49_999.5)).toBe("$50,000");
    expect(wholeDollars(0)).toBe("$0");
  });

  it("puts a real minus ahead of the $ below zero, never '$-1,200'", () => {
    expect(wholeDollars(-1_200)).toBe(`${MINUS}$1,200`);
    expect(wholeDollars(-1_200)).not.toContain("-");
  });

  it("writes an amount that rounds to zero as '$0', with no minus", () => {
    expect(wholeDollars(-0.4)).toBe("$0");
  });
});

describe("signedWholeDollars", () => {
  it("writes a gain with a plus and a loss with a real minus, in whole dollars", () => {
    expect(signedWholeDollars(1_234.4)).toBe("+$1,234");
    expect(signedWholeDollars(-38)).toBe(`${MINUS}$38`);
    expect(signedWholeDollars(-38)).not.toContain("-");
  });

  it("writes an amount that rounds to zero unsigned — '+$0' would claim a gain", () => {
    expect(signedWholeDollars(0)).toBe("$0");
    expect(signedWholeDollars(0.3)).toBe("$0");
    expect(signedWholeDollars(-0.3)).toBe("$0");
  });
});

describe("priceDollars", () => {
  it("writes a whole price without cents, the way a chain lists a strike", () => {
    expect(priceDollars(150)).toBe("$150");
    expect(priceDollars(1_500)).toBe("$1,500");
  });

  it("keeps the cents a price has, always two places", () => {
    expect(priceDollars(12.5)).toBe("$12.50");
    expect(priceDollars(187.255)).toBe("$187.26");
  });

  it("puts a real minus ahead of the $ below zero", () => {
    expect(priceDollars(-2.5)).toBe(`${MINUS}$2.50`);
  });
});

describe("signedMoney", () => {
  it("writes a gain and a loss to the cent, the loss with a real minus", () => {
    expect(signedMoney(18.4)).toBe("+$18.40");
    expect(signedMoney(-5)).toBe(`${MINUS}$5.00`);
    expect(signedMoney(-1_234.5)).toBe(`${MINUS}$1,234.50`);
    expect(signedMoney(-5)).not.toContain("-");
  });

  it("signs from the cent it prints, so drift or a sub-cent move reads '$0.00'", () => {
    expect(signedMoney(0)).toBe("$0.00");
    expect(signedMoney(-0.004)).toBe("$0.00");
    expect(signedMoney(0.004)).toBe("$0.00");
    expect(signedMoney(-1e-17)).toBe("$0.00");
  });
});

describe("signedPriceDollars", () => {
  it("writes a gain or a loss like a price — cents only when it has them", () => {
    expect(signedPriceDollars(-295)).toBe(`${MINUS}$295`);
    expect(signedPriceDollars(200)).toBe("+$200");
    expect(signedPriceDollars(5_512.4)).toBe("+$5,512.40");
  });

  it("signs from the cent it prints, so a sub-cent move never reads '−$0'", () => {
    expect(signedPriceDollars(0)).toBe("$0");
    expect(signedPriceDollars(-0.001)).toBe("$0");
  });
});

describe("fractionPercent", () => {
  it("writes a share of a whole from a fraction, unsigned, at the precision asked for", () => {
    expect(fractionPercent(0.125, 1)).toBe("12.5%");
    expect(fractionPercent(0.05, 1)).toBe("5.0%");
    expect(fractionPercent(1, 0)).toBe("100%");
  });
});
