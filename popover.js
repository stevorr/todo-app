// A panel dropped from a button, one at a time. A press elsewhere, Escape or
// the same button again closes it.
const popover = (() => {
  let close = null;

  const isOpen = (key) => close?.key === key;

  // `key` tells one button's panel from another's. `anchor()` finds the
  // button, which may be redrawn. `fill(panel, dismiss)` puts in the contents;
  // dismiss(true) also puts focus back on the button.
  function toggle({ key, anchor, className, role, label, fill }) {
    const wasOpen = isOpen(key);

    close?.();
    if (wasOpen) return;

    const panel = document.createElement("div");

    panel.className = `popover ${className}`;
    panel.setAttribute("role", role);
    panel.setAttribute("aria-label", label);

    function dismiss(refocus) {
      close = null;
      panel.remove();
      document.removeEventListener("pointerdown", pressed, true);
      window.removeEventListener("resize", place);
      anchor()?.setAttribute("aria-expanded", "false");
      if (refocus) anchor()?.focus();
    }

    function pressed(event) {
      if (panel.contains(event.target) || anchor()?.contains(event.target)) return;

      dismiss(false);
    }

    // Under the button, or over it when there's no room, and on the page.
    function place() {
      const box = anchor()?.getBoundingClientRect();

      if (!box) return;

      const { offsetWidth: width, offsetHeight: height } = panel;
      const page = document.documentElement.clientWidth;
      const under = box.bottom + 6;
      const over = box.top - 6 - height;
      const top = under + height > window.innerHeight && over > 0 ? over : under;
      const left = Math.max(8, Math.min(box.right - width, page - width - 8));

      panel.style.top = `${Math.round(top + window.scrollY)}px`;
      panel.style.left = `${Math.round(left + window.scrollX)}px`;
    }

    panel.addEventListener("keydown", (event) => {
      if (event.key === "Escape") dismiss(true);
    });
    document.body.append(panel);
    fill(panel, dismiss);
    place();
    panel.querySelector("[tabindex='0']")?.focus({ preventScroll: true });
    document.addEventListener("pointerdown", pressed, true);
    window.addEventListener("resize", place);
    anchor()?.setAttribute("aria-expanded", "true");
    close = () => dismiss(false);
    close.key = key;
  }

  return { toggle, isOpen };
})();
