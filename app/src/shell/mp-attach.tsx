import type { KeyboardEvent, ReactElement } from "react";
import { useEffect, useRef, useState } from "react";
import { MAX_ATTACHED } from "../live/mp-screenshots";

/**
 * THE DOCK BOX'S ATTACH CONTROLS (#7494: "make chat attachment UI match harness design: + menu,
 * drag-drop zone"). The square glyph read as a stop-recording button, so the control beside the
 * box is a **+** that opens a short menu of the ways in, the shape the Claude app's composer uses.
 * The menu names paste and drop too, because those were the two ways in nobody could see.
 *
 * Dragging a file anywhere over the window raises a drop zone over the box and the whole window
 * takes the drop, so a member never has to aim at a 46px target and a near miss never makes the
 * browser open the picture in place of the app (losing what was typed). The zone says how many more
 * the message can hold in words, never by colour alone (CLAUDE.md, the red/green reader).
 */

/** True when this browser lets a page read an image off the clipboard on a click. */
export const canReadClipboard = (): boolean =>
  typeof navigator !== "undefined" && typeof navigator.clipboard?.read === "function";

/** The images on the clipboard: [] when there are none, undefined when the browser refused. */
export async function clipboardImages(): Promise<File[] | undefined> {
  try {
    const files: File[] = [];
    for (const item of await navigator.clipboard.read()) {
      const type = item.types.find((t) => t.startsWith("image/"));
      if (!type) continue;
      const blob = await item.getType(type);
      files.push(new File([blob], `pasted.${type.split("/")[1] ?? "png"}`, { type }));
    }
    return files;
  } catch {
    return undefined;
  }
}

/** Whether a drag carries files (text and links dragged across the page do not count). */
const carriesFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");

/**
 * Window-wide file drop while `on`: returns whether files are being dragged over the window, and
 * hands any dropped files to `take`. `dragover` repeats every few dozen ms while a drag is over
 * the window, so the zone stays up while it keeps arriving and comes down shortly after it stops —
 * which works in every browser, where `dragleave`'s target rules differ.
 */
export function useFileDrop(on: boolean, take: (files: File[]) => void): boolean {
  const [dragging, setDragging] = useState(false);
  const latest = useRef(take);
  latest.current = take;
  useEffect(() => {
    if (!on) {
      setDragging(false);
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const end = () => {
      clearTimeout(timer);
      setDragging(false);
    };
    const over = (e: DragEvent) => {
      if (!carriesFiles(e)) return;
      e.preventDefault(); // without it the drop opens the file in place of the app
      setDragging(true);
      clearTimeout(timer);
      timer = setTimeout(end, 200);
    };
    const drop = (e: DragEvent) => {
      if (!carriesFiles(e) && (e.dataTransfer?.files.length ?? 0) === 0) return;
      e.preventDefault();
      end();
      latest.current(Array.from(e.dataTransfer?.files ?? []));
    };
    window.addEventListener("dragenter", over);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    window.addEventListener("dragend", end);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("dragenter", over);
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
      window.removeEventListener("dragend", end);
    };
  }, [on]);
  return dragging;
}

/** What the zone says: what a drop will do, and how much room is left. */
export function DropZone({ held }: { readonly held: number }): ReactElement {
  const room = MAX_ATTACHED - held;
  return (
    <div className="mp-drop" data-full={room <= 0 ? "" : undefined} aria-hidden="true">
      <span className="mp-drop-mark">+</span>
      <span className="mp-drop-words">
        <strong className="mp-drop-title">
          {room > 0 ? "Drop to attach" : `Already holding ${MAX_ATTACHED} screenshots`}
        </strong>
        <span>
          {room > 0 ? `PNG or JPEG · room for ${room} more` : "Remove one to add another"}
        </span>
      </span>
    </div>
  );
}

/**
 * The + and its menu. `choose` opens the file picker; `paste`, when given, reads the clipboard.
 * Arrow keys move between the choices, Escape and a click elsewhere close it.
 */
export function AttachMenu({
  enabled,
  title,
  choose,
  paste,
}: {
  readonly enabled: boolean;
  readonly title: string;
  readonly choose: () => void;
  readonly paste?: () => void;
}): ReactElement {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!enabled) setOpen(false);
  }, [enabled]);
  useEffect(() => {
    if (!open) return;
    wrap.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    const away = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };
  const pick = (act: () => void) => {
    close(true);
    act();
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close(true);
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = Array.from(
      wrap.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [],
    );
    if (items.length === 0) return;
    e.preventDefault();
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const step = e.key === "ArrowDown" ? 1 : -1;
    items[(at + step + items.length) % items.length]?.focus();
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: keys only steer focus inside the menu
    <div
      ref={wrap}
      className="mp-attach"
      data-open={open ? "" : undefined}
      onKeyDown={onKey}
      onBlur={(e) => {
        if (open && !wrap.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        ref={button}
        type="button"
        className="mp-box-attach"
        aria-label="Attach screenshot"
        aria-haspopup="menu"
        aria-expanded={open}
        title={title}
        disabled={!enabled}
        onClick={() => setOpen((now) => !now)}
      >
        <span className="mp-plus" aria-hidden="true">
          +
        </span>
      </button>
      {open ? (
        <div className="mp-attach-menu">
          <div role="menu" aria-label="Attach a screenshot">
            <button
              type="button"
              className="mp-attach-item"
              role="menuitem"
              onClick={() => pick(choose)}
            >
              <strong className="mp-attach-item-title">Choose an image</strong>
              <span className="mp-attach-item-sub">
                PNG or JPEG, up to {MAX_ATTACHED} per message
              </span>
            </button>
            {paste ? (
              <button
                type="button"
                className="mp-attach-item"
                role="menuitem"
                onClick={() => pick(paste)}
              >
                <strong className="mp-attach-item-title">Paste from clipboard</strong>
                <span className="mp-attach-item-sub">The screenshot you just copied</span>
              </button>
            ) : null}
          </div>
          <p className="mp-attach-hint">Or paste into the box, or drag one onto the page.</p>
        </div>
      ) : null}
    </div>
  );
}
