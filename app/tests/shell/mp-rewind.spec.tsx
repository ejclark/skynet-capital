import { act, fireEvent, screen } from "@testing-library/react";
import { useMoneypenny } from "../../src/live/moneypenny";
import { earlierTop, reached } from "../../src/shell/mp-rewind";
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

describe("MoneypennyDock — ↑ Earlier and the way back", () => {
  // happy-dom has no layout: each entry reports 100px per place in the list, in a 150px pane.
  let restore: () => void;
  beforeEach(() => {
    localStorage.clear();
    useMoneypenny.getState().reset();
    useMoneypenny.setState({
      flow: "idle",
      messages: [
        { role: "user", text: "how am i doing?" },
        { role: "mp", text: "Moneypenny · up 1.2% since you connected." },
        { role: "user", text: "and my ladder?" },
        { role: "mp", text: "Moneypenny · 2 of 6 rungs earned." },
      ],
    });
    const proto = HTMLElement.prototype;
    const original = Object.getOwnPropertyDescriptor(proto, "offsetTop");
    Object.defineProperty(proto, "offsetTop", {
      configurable: true,
      get(this: HTMLElement) {
        return Array.from(this.parentElement?.children ?? []).indexOf(this) * 100;
      },
    });
    restore = () => {
      if (original) Object.defineProperty(proto, "offsetTop", original);
      else Reflect.deleteProperty(proto, "offsetTop");
    };
  });
  afterEach(() => restore());

  const listOf = (container: HTMLElement): { el: HTMLElement; top: () => number } => {
    const el = container.querySelector<HTMLElement>(".mp-list");
    if (!el) throw new Error("no message list");
    const g = { top: 0 };
    Object.defineProperty(el, "scrollTop", {
      configurable: true,
      get: () => g.top,
      set: (v: number) => {
        g.top = v;
      },
    });
    return { el, top: () => g.top };
  };

  it("steps up one message per tap, then returns to the place the member was reading", () => {
    const { container } = mount();
    const list = listOf(container);
    list.el.scrollTop = 292; // reading her newest reply
    fireEvent.scroll(list.el);
    const earlier = screen.getByRole("button", { name: /Earlier/ });
    expect(earlier).toBeEnabled();
    expect(screen.queryByRole("button", { name: /Back to where you were/ })).toBeNull();

    fireEvent.click(earlier);
    expect(list.top()).toBe(192);
    fireEvent.click(earlier);
    expect(list.top()).toBe(92);

    fireEvent.click(screen.getByRole("button", { name: /Back to where you were/ }));
    expect(list.top()).toBe(292);
    expect(screen.queryByRole("button", { name: /Back to where you were/ })).toBeNull();
  });

  it("is disabled at the start of the conversation", () => {
    const { container } = mount();
    const list = listOf(container);
    list.el.scrollTop = 0;
    fireEvent.scroll(list.el);
    expect(screen.getByRole("button", { name: /Earlier/ })).toBeDisabled();
  });

  it("Alt+↑ and Alt+↓ do the same from the box", () => {
    const { container } = mount();
    const list = listOf(container);
    list.el.scrollTop = 292;
    fireEvent.scroll(list.el);
    const box = screen.getByLabelText("Message Moneypenny");
    fireEvent.keyDown(box, { key: "ArrowUp", altKey: true });
    expect(list.top()).toBe(192);
    fireEvent.keyDown(box, { key: "ArrowDown", altKey: true });
    expect(list.top()).toBe(292);
    // a plain arrow stays the box's own
    fireEvent.keyDown(box, { key: "ArrowUp" });
    expect(list.top()).toBe(292);
  });

  it("forgets the place when a new line arrives: the list re-anchors on its own", () => {
    const { container } = mount();
    const list = listOf(container);
    list.el.scrollTop = 292;
    fireEvent.scroll(list.el);
    fireEvent.click(screen.getByRole("button", { name: /Earlier/ }));
    expect(screen.getByRole("button", { name: /Back to where you were/ })).toBeInTheDocument();
    act(() =>
      useMoneypenny.setState((s) => ({
        messages: [...s.messages, { role: "sys", text: "sauron·ops · logged: a note." }],
      })),
    );
    expect(screen.queryByRole("button", { name: /Back to where you were/ })).toBeNull();
  });

  it("forgets the place once the member scrolls back there by hand", () => {
    const { container } = mount();
    const list = listOf(container);
    list.el.scrollTop = 292;
    fireEvent.scroll(list.el);
    fireEvent.click(screen.getByRole("button", { name: /Earlier/ }));
    list.el.scrollTop = 300;
    fireEvent.scroll(list.el);
    expect(screen.queryByRole("button", { name: /Back to where you were/ })).toBeNull();
  });
});
