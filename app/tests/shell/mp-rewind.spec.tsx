import { act, fireEvent, screen } from "@testing-library/react";
import { useMoneypenny } from "../../src/live/moneypenny";
import { earlierTop, placeOf, reached, topOf } from "../../src/shell/mp-rewind";
import { mount } from "./moneypenny-dock-harness";

// #7542: "a back button (or keyboard shortcut) to scroll or jump back to earlier messages … without
// losing the current scroll position when returning."
describe("earlierTop — the message before the one at the view's top", () => {
  const tops = [10, 110, 210, 310];
  it("lands the newest entry that starts above the view, a breath below its top", () => {
    expect(earlierTop(tops, 302)).toBe(202);
  });
  it("steps one message per call from where the last one landed", () => {
    expect(earlierTop(tops, 202)).toBe(102);
    expect(earlierTop(tops, 102)).toBe(2);
  });
  it("is undefined at the start of the conversation", () => {
    expect(earlierTop(tops, 2)).toBeUndefined();
    expect(earlierTop([], 300)).toBeUndefined();
  });
  it("never lands above the list's start", () => {
    expect(earlierTop([4, 100], 50)).toBe(0);
  });
});

describe("reached — the member scrolled back to the remembered place on their own", () => {
  it("counts the place itself and anything below it, with a couple of px of slack", () => {
    expect(reached(290, 292)).toBe(true);
    expect(reached(400, 292)).toBe(true);
    expect(reached(200, 292)).toBe(false);
  });
});

describe("placeOf / topOf — the place is a message, not a pixel (#9180)", () => {
  const boxes = [
    { top: 0, height: 100 },
    { top: 100, height: 100 },
    { top: 200, height: 100 },
  ];
  it("remembers the message at the view's top and how far into it", () => {
    expect(placeOf(boxes, 250, "")).toEqual({ convo: "", entry: 2, into: 50, height: 100 });
    expect(placeOf(boxes, 100, "t")).toEqual({ convo: "t", entry: 1, into: 0, height: 100 });
  });
  it("finds the same line after the messages reflow", () => {
    const place = placeOf(boxes, 250, "");
    if (!place) throw new Error("no place");
    expect(topOf(boxes, place)).toBe(250);
    // wider pane: each message 60px tall, so half-way into the third is 120 + 30
    const wider = [0, 60, 120].map((top) => ({ top, height: 60 }));
    expect(topOf(wider, place)).toBe(150);
  });
  it("has no place once its message is gone, and none in an empty list", () => {
    expect(topOf([], { convo: "", entry: 2, into: 5, height: 100 })).toBeUndefined();
    expect(placeOf([], 40, "")).toBeUndefined();
  });
});

describe("MoneypennyDock — ↑ Earlier and the way back", () => {
  // happy-dom has no layout, and reports scrollHeight 0 (#9180: the first spec passed only because
  // of that). This one lays the list out: every child of the list is one row tall, 100px compact
  // and 60px expanded; the list shows 100px compact and 120px expanded; and scrollTop clamps to
  // [0, scrollHeight - clientHeight], as a browser's does.
  const ROW = { compact: 100, expanded: 60 } as const;
  const VIEW = { compact: 100, expanded: 120 } as const;
  const sizeOf = (el: Element): "compact" | "expanded" =>
    el.closest<HTMLElement>(".mp-convo")?.dataset.size === "expanded" ? "expanded" : "compact";
  const tops = new WeakMap<Element, number>();
  const restores: (() => void)[] = [];
  const fake = (
    name: string,
    get: (el: HTMLElement) => number,
    set?: (el: HTMLElement, v: number) => void,
  ) => {
    const proto = HTMLElement.prototype;
    const original = Object.getOwnPropertyDescriptor(proto, name);
    Object.defineProperty(proto, name, {
      configurable: true,
      get(this: HTMLElement) {
        return get(this);
      },
      ...(set
        ? {
            set(this: HTMLElement, v: number) {
              set(this, v);
            },
          }
        : {}),
    });
    restores.push(() => {
      if (original) Object.defineProperty(proto, name, original);
      else Reflect.deleteProperty(proto, name);
    });
  };
  const isList = (el: HTMLElement) => el.classList.contains("mp-list");
  const maxTop = (el: HTMLElement) => Math.max(0, el.scrollHeight - el.clientHeight);

  beforeEach(() => {
    localStorage.clear();
    useMoneypenny.getState().reset();
    useMoneypenny.setState({
      flow: "idle",
      // the pane's size outlives `reset()`; every spec here starts compact
      expanded: false,
      minimized: false,
      messages: [
        { role: "user", text: "how am i doing?" },
        { role: "mp", text: "Moneypenny · up 1.2% since you connected." },
        { role: "user", text: "and my ladder?" },
        { role: "mp", text: "Moneypenny · 2 of 6 rungs earned." },
      ],
    });
    fake("offsetHeight", (el) => ROW[sizeOf(el)]);
    fake(
      "offsetTop",
      (el) => Array.from(el.parentElement?.children ?? []).indexOf(el) * ROW[sizeOf(el)],
    );
    fake("scrollHeight", (el) => (isList(el) ? el.children.length * ROW[sizeOf(el)] : 0));
    fake("clientHeight", (el) => (isList(el) ? VIEW[sizeOf(el)] : 0));
    fake(
      "scrollTop",
      (el) => Math.min(tops.get(el) ?? 0, maxTop(el)),
      (el, v) => tops.set(el, Math.max(0, Math.min(v, maxTop(el)))),
    );
  });
  afterEach(() => {
    for (const r of restores.splice(0).reverse()) r();
  });

  /** The list, scrolled to `top` by the member (a scroll event follows, as in a browser). */
  const listAt = (container: HTMLElement, top: number): HTMLElement => {
    const el = container.querySelector<HTMLElement>(".mp-list");
    if (!el) throw new Error("no message list");
    el.scrollTop = top;
    fireEvent.scroll(el);
    return el;
  };
  /** A control's tap, with the scroll event a browser fires after it moves the list. */
  const tap = (name: RegExp, list: HTMLElement) => {
    const button = screen.getByRole("button", { name });
    button.focus();
    fireEvent.click(button);
    fireEvent.scroll(list);
  };
  const chip = () => screen.queryByRole("button", { name: /Back to where you were/ });

  it("steps up one message per tap, then returns to the place the member was reading", () => {
    const { container } = mount();
    const list = listAt(container, 292); // reading her newest reply
    expect(list.scrollTop).toBe(292);
    const earlier = screen.getByRole("button", { name: /Earlier/ });
    expect(earlier).toBeEnabled();
    expect(chip()).toBeNull();

    tap(/Earlier/, list);
    expect(list.scrollTop).toBe(192);
    tap(/Earlier/, list);
    expect(list.scrollTop).toBe(92);

    tap(/Back to where you were/, list);
    expect(list.scrollTop).toBe(292);
    expect(chip()).toBeNull();
  });

  it("is disabled at the start of the conversation", () => {
    const { container } = mount();
    listAt(container, 0);
    expect(screen.getByRole("button", { name: /Earlier/ })).toBeDisabled();
  });

  it("Alt+↑ and Alt+↓ do the same from the box", () => {
    const { container } = mount();
    const list = listAt(container, 292);
    const box = screen.getByLabelText("Message Moneypenny");
    fireEvent.keyDown(box, { key: "ArrowUp", altKey: true });
    expect(list.scrollTop).toBe(192);
    fireEvent.keyDown(box, { key: "ArrowDown", altKey: true });
    expect(list.scrollTop).toBe(292);
    // a plain arrow stays the box's own
    fireEvent.keyDown(box, { key: "ArrowUp" });
    expect(list.scrollTop).toBe(292);
  });

  it("steps back over a parked draft card, survives Expand, Collapse and Escape, and lands on the same line", () => {
    act(() =>
      useMoneypenny.setState((s) => ({
        draft: { kind: "bug", title: "Chart freezes", details: "On the trade page." },
        messages: [
          ...s.messages,
          { role: "draft", text: "Bug · Chart freezes" },
          { role: "sys", text: "sauron·ops · logged: a note." },
        ],
      })),
    );
    const { container } = mount();
    const list = listAt(container, 392); // reading the card, 92px into it
    tap(/Earlier/, list); // to the card's top
    tap(/Earlier/, list); // over it, to the reply above
    expect(list.scrollTop).toBe(192);
    expect(chip()).not.toBeNull();

    tap(/Expand/, list);
    expect(chip()).not.toBeNull();
    tap(/Collapse/, list);
    expect(chip()).not.toBeNull();
    tap(/Expand/, list);
    fireEvent.keyDown(screen.getByLabelText("Message Moneypenny"), { key: "Escape" });
    expect(container.querySelector(".mp-convo")).toHaveAttribute("data-size", "compact");
    expect(chip()).not.toBeNull();

    // expanded again, rows are 60px: 92px into the card (row 3, 100px tall) is 180 + 55.2
    tap(/Expand/, list);
    tap(/Back to where you were/, list);
    expect(list.scrollTop).toBeCloseTo(235.2);
  });

  it("keeps the place when an OPS line arrives and the list stays put", () => {
    const { container } = mount();
    const list = listAt(container, 292);
    tap(/Earlier/, list);
    act(() =>
      useMoneypenny.setState((s) => ({
        messages: [...s.messages, { role: "sys", text: "sauron·ops · logged: a note." }],
      })),
    );
    expect(list.scrollTop).toBe(192);
    expect(chip()).not.toBeNull();
  });

  it("forgets the place when her new reply moves the list: that is somewhere else now", () => {
    const { container } = mount();
    const list = listAt(container, 292);
    tap(/Earlier/, list);
    expect(chip()).not.toBeNull();
    act(() =>
      useMoneypenny.setState((s) => ({
        messages: [...s.messages, { role: "mp", text: "Moneypenny · one more thing." }],
      })),
    );
    expect(list.scrollTop).toBe(392);
    expect(chip()).toBeNull();
  });

  it("forgets the place in another conversation, even one with the same line count", () => {
    const side = (text: string) => ({ role: "user" as const, text, thread: "story-1" });
    act(() =>
      useMoneypenny.setState((s) => ({
        messages: [...s.messages, side("a"), side("b"), side("c"), side("d")],
      })),
    );
    const { container } = mount();
    const list = listAt(container, 292);
    tap(/Earlier/, list);
    expect(chip()).not.toBeNull();
    act(() => useMoneypenny.setState({ thread: { key: "story-1", title: "A story", path: "/" } }));
    expect(chip()).toBeNull();
  });

  it("forgets the place once the member scrolls back there by hand", () => {
    const { container } = mount();
    const list = listAt(container, 292);
    tap(/Earlier/, list);
    listAt(container, 300);
    expect(chip()).toBeNull();
  });

  it("keeps focus in the dock, so the shortcuts still work after either control is used", () => {
    const { container } = mount();
    const list = listAt(container, 292);
    tap(/Earlier/, list);
    tap(/Earlier/, list);
    tap(/Earlier/, list); // to the start: ↑ Earlier disables, and focus moves to the way back
    expect(screen.getByRole("button", { name: /Earlier/ })).toBeDisabled();
    expect(document.activeElement).toBe(chip());

    tap(/Back to where you were/, list); // the chip goes, and focus moves to ↑ Earlier
    expect(list.scrollTop).toBe(292);
    const earlier = screen.getByRole("button", { name: /Earlier/ });
    expect(document.activeElement).toBe(earlier);

    fireEvent.keyDown(earlier, { key: "ArrowUp", altKey: true });
    expect(list.scrollTop).toBe(192);
    fireEvent.keyDown(document.activeElement ?? earlier, { key: "ArrowDown", altKey: true });
    expect(list.scrollTop).toBe(292);
  });
});
