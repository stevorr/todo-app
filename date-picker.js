// A calendar dropped from a button. Days are "YYYY-MM-DD", or "" for none,
// and are counted in UTC so no clock change can skip or repeat one.
const datePicker = (() => {
  const dayMs = 86_400_000;
  const parse = (day) => new Date(`${day}T00:00:00Z`);
  const iso = (date) => date.toISOString().slice(0, 10);
  const addDays = (day, count) =>
    iso(new Date(parse(day).getTime() + count * dayMs));

  // The same day another month, or that month's last when it's shorter.
  function addMonths(day, count) {
    const date = parse(day);
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth() + count;
    const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

    return iso(new Date(Date.UTC(year, month, Math.min(date.getUTCDate(), last))));
  }

  function today() {
    const now = new Date();

    return iso(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
  }

  const written = (day, options) =>
    parse(day).toLocaleDateString(undefined, { ...options, timeZone: "UTC" });

  // The locale's first day of the week, as getUTCDay counts them.
  function firstWeekday() {
    const locale = new Intl.Locale(navigator.language);

    return ((locale.getWeekInfo?.() ?? locale.weekInfo)?.firstDay ?? 7) % 7;
  }

  function button(className, text, onclick) {
    const element = document.createElement("button");

    element.type = "button";
    element.className = className;
    element.textContent = text;
    element.addEventListener("click", onclick);
    return element;
  }

  function arrow(label, path, onclick) {
    const element = button("calendar-arrow", "", onclick);

    element.setAttribute("aria-label", label);
    element.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
    return element;
  }

  let close = null;

  // `key` tells one button's calendar from another's: pressing the same
  // button again closes it. `anchor()` finds the button, which may be redrawn.
  function toggle({ key, anchor, label, value, onpick }) {
    const wasOpen = close?.key === key;

    close?.();
    if (wasOpen) return;

    const now = today();
    const weekStart = firstWeekday();
    const panel = document.createElement("div");
    let current = value || now;

    panel.className = "calendar";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", label);

    function dismiss(refocus) {
      close = null;
      panel.remove();
      document.removeEventListener("pointerdown", pressed, true);
      window.removeEventListener("resize", place);
      anchor()?.setAttribute("aria-expanded", "false");
      if (refocus) anchor()?.focus();
    }

    function pick(day) {
      dismiss(true);
      if (day !== value) onpick(day);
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

    function move(day, focus = true) {
      current = day;
      draw();
      if (focus) {
        panel.querySelector("[tabindex='0']").focus({ preventScroll: true });
      }
    }

    function draw() {
      const head = document.createElement("div");
      const title = document.createElement("strong");
      const grid = document.createElement("div");
      const foot = document.createElement("div");
      const month = `${current.slice(0, 8)}01`;
      const start = addDays(month, -((parse(month).getUTCDay() - weekStart + 7) % 7));

      head.className = "calendar-head";
      title.setAttribute("aria-live", "polite");
      title.textContent = written(month, { month: "long", year: "numeric" });
      head.append(
        title,
        arrow("Previous month", "M15 6l-6 6 6 6", () => {
          move(addMonths(current, -1), false);
          panel.querySelectorAll(".calendar-arrow")[0].focus();
        }),
        arrow("Next month", "M9 6l6 6-6 6", () => {
          move(addMonths(current, 1), false);
          panel.querySelectorAll(".calendar-arrow")[1].focus();
        }),
      );

      grid.className = "calendar-days";
      for (let at = 0; at < 7; at += 1) {
        const name = document.createElement("span");
        const day = addDays(start, at);

        name.textContent = written(day, { weekday: "short" }).slice(0, 2);
        name.setAttribute("aria-hidden", "true");
        grid.append(name);
      }
      // Always six weeks, so the calendar keeps its height.
      for (let at = 0; at < 42; at += 1) {
        const day = addDays(start, at);
        const cell = button("calendar-day", String(Number(day.slice(8))), () =>
          pick(day),
        );

        cell.classList.toggle("outside", day.slice(0, 7) !== current.slice(0, 7));
        cell.classList.toggle("today", day === now);
        cell.setAttribute("aria-label", written(day, { dateStyle: "full" }));
        cell.setAttribute("aria-pressed", String(day === value));
        cell.tabIndex = day === current ? 0 : -1;
        grid.append(cell);
      }
      grid.addEventListener("keydown", (event) => {
        const steps = {
          ArrowLeft: () => addDays(current, -1),
          ArrowRight: () => addDays(current, 1),
          ArrowUp: () => addDays(current, -7),
          ArrowDown: () => addDays(current, 7),
          PageUp: () => addMonths(current, -1),
          PageDown: () => addMonths(current, 1),
        };

        if (!steps[event.key]) return;
        event.preventDefault();
        move(steps[event.key]());
      });

      foot.className = "calendar-foot";

      const none = button("quiet", "Clear", () => pick(""));

      none.disabled = !value;
      foot.append(
        none,
        button("quiet", "Today", () => pick(now)),
      );
      panel.replaceChildren(head, grid, foot);
    }

    panel.addEventListener("keydown", (event) => {
      if (event.key === "Escape") dismiss(true);
    });

    document.body.append(panel);
    draw();
    place();
    move(current);
    document.addEventListener("pointerdown", pressed, true);
    window.addEventListener("resize", place);
    anchor()?.setAttribute("aria-expanded", "true");
    close = () => dismiss(false);
    close.key = key;
  }

  const isOpen = (key) => close?.key === key;

  return { toggle, isOpen, today, addDays, written };
})();
