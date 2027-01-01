// The app's own Stackboard table; start() gets it, making it on first run.
let todos;

const form = document.getElementById("add");
const titleInput = document.getElementById("title");
const dueButton = document.getElementById("due");
const list = document.getElementById("list");
const empty = document.getElementById("empty");
const count = document.getElementById("count");
const clear = document.getElementById("clear");
const statusLine = document.getElementById("status");
const filterButtons = document.querySelectorAll("[data-filter]");
const dueFilterButton = document.getElementById("due-filter");
const progressText = document.getElementById("progress-text");
const progressFill = document.getElementById("progress-fill");

let items = [];
let filter = "all";
// A key of dueFilters, or a day.
let dueFilter = "any";
let loaded = false;
// The new todo's due date, or "" for none.
let newDue = "";

document.getElementById("date").textContent = new Date().toLocaleDateString(
  undefined,
  { weekday: "long", month: "long", day: "numeric" },
);

function showError(error) {
  statusLine.textContent = error?.message ?? String(error);
  statusLine.hidden = false;
}

function clearError() {
  statusLine.hidden = true;
}

// By name, which todos are shown: given a due day ("" for none) and the todo.
const dueFilters = {
  any: { name: "Any due date", test: () => true },
  overdue: {
    name: "Overdue",
    test: (day, item) => !!day && !item.done && day < datePicker.today(),
  },
  today: { name: "Today", test: (day) => day === datePicker.today() },
  week: {
    name: "Next 7 days",
    test: (day) =>
      day >= datePicker.today() &&
      day <= datePicker.addDays(datePicker.today(), 6),
  },
  none: { name: "No due date", test: (day) => !day },
};

function shown() {
  const due = dueFilters[dueFilter]?.test ?? ((day) => day === dueFilter);

  return items.filter(
    (item) =>
      (filter === "all" || !!item.done === (filter === "done")) &&
      due(dayOf(item.due), item),
  );
}

function emptyText() {
  if (!loaded) return "Loading…";
  if (items.length === 0) return "Nothing to do yet.";
  if (dueFilter !== "any") return "No todos match.";
  if (filter === "open") return "All done.";
  if (filter === "done") return "Nothing done yet.";
  return "";
}

// A stored date's day. One given a time on the Tables page is that day here.
function dayOf(value) {
  if (!value || /^\d{4}-\d{2}-\d{2}$/.test(value)) return value ?? "";

  const date = new Date(value);
  const pad = (number) => String(number).padStart(2, "0");

  return Number.isNaN(date.getTime())
    ? ""
    : `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function dueText(day) {
  const today = datePicker.today();

  if (day === today) return "Today";
  if (day === datePicker.addDays(today, 1)) return "Tomorrow";
  if (day === datePicker.addDays(today, -1)) return "Yesterday";

  return datePicker.written(day, {
    month: "short",
    day: "numeric",
    year: day.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric",
  });
}

// Shows a due date on its button, or only a calendar when there's none.
function drawDue(button, day, title) {
  const text = document.createElement("span");

  button.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3v4M16 3v4M4 10h16M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/></svg>';
  button.classList.toggle("set", !!day);
  button.setAttribute("aria-haspopup", "dialog");
  button.setAttribute(
    "aria-label",
    day ? `${title}: ${dueText(day)}` : `${title}: none`,
  );
  button.title = day
    ? datePicker.written(day, { dateStyle: "full" })
    : "Due date";
  if (day) {
    text.textContent = dueText(day);
    button.append(text);
  }
}

function drawNewDue() {
  drawDue(dueButton, newDue, "Due date");
}

function render() {
  const visible = shown();

  list.replaceChildren(
    ...visible.map((item) => {
      const row = document.createElement("li");
      const label = document.createElement("label");
      const check = document.createElement("input");
      const text = document.createElement("span");
      const due = document.createElement("button");
      const remove = document.createElement("button");
      const day = dayOf(item.due);

      row.classList.toggle("done", !!item.done);
      check.type = "checkbox";
      check.checked = !!item.done;
      check.addEventListener("change", () => toggle(item, check.checked));
      text.className = "todo-title";
      text.textContent = item.title;
      due.type = "button";
      due.className = "due";
      due.dataset.id = item.sbd_row_id;
      due.classList.toggle(
        "late",
        !!day && !item.done && day < datePicker.today(),
      );
      drawDue(due, day, `Due date of ${item.title}`);
      due.setAttribute(
        "aria-expanded",
        String(popover.isOpen(item.sbd_row_id)),
      );
      due.addEventListener("click", () => pickDue(item, day));
      remove.type = "button";
      remove.className = "remove";
      remove.setAttribute("aria-label", `Delete ${item.title}`);
      remove.innerHTML =
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
      remove.addEventListener("click", () => removeItem(item));

      label.append(check, text);
      row.append(label, due, remove);
      return row;
    }),
  );

  empty.textContent = emptyText();
  empty.hidden = visible.length > 0;

  const open = items.filter((item) => !item.done).length;
  const finished = items.length - open;

  count.textContent = `${open} open`;
  clear.disabled = finished === 0;
  progressText.textContent = items.length
    ? `${finished} of ${items.length} done`
    : "";
  progressFill.style.width = items.length
    ? `${(100 * finished) / items.length}%`
    : "0%";

  for (const button of filterButtons) {
    button.setAttribute("aria-selected", String(button.dataset.filter === filter));
  }
}

// The change event for our own write can arrive before its answer.
function upsert(row) {
  if (items.some((each) => each.sbd_row_id === row.sbd_row_id)) {
    items = items.map((each) =>
      each.sbd_row_id === row.sbd_row_id &&
      row.sbd_updated_at >= each.sbd_updated_at
        ? row
        : each,
    );
  } else {
    items.push(row);
  }
}

async function load() {
  try {
    items = await todos.rows({ sort: "sbd_created_at" });
    clearError();
  } catch (error) {
    showError(error);
  }
  loaded = true;
  render();
}

async function change(item, values) {
  try {
    upsert(await todos.update(item.sbd_row_id, values));
    clearError();
  } catch (error) {
    showError(error);
  }
  render();
}

const toggle = (item, done) => change(item, { done });

function pickDue(item, day) {
  const id = item.sbd_row_id;
  // Found again each time: a change from another user redraws the list.
  const anchor = () => list.querySelector(`.due[data-id="${id}"]`);

  datePicker.toggle({
    key: id,
    anchor,
    label: `Due date of ${item.title}`,
    value: day,
    onpick: async (picked) => {
      await change(item, { due: picked || null });
      anchor()?.focus();
    },
  });
}

async function removeItem(item) {
  try {
    await todos.delete(item.sbd_row_id);
    items = items.filter((each) => each.sbd_row_id !== item.sbd_row_id);
    clearError();
  } catch (error) {
    showError(error);
  }
  render();
}

dueButton.addEventListener("click", () =>
  datePicker.toggle({
    key: "new",
    anchor: () => dueButton,
    label: "Due date",
    value: newDue,
    onpick: (picked) => {
      newDue = picked;
      drawNewDue();
      titleInput.focus();
    },
  }),
);

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const title = titleInput.value.trim();

  // No table until start() has it.
  if (!title || !todos) return;

  try {
    upsert(await todos.insert({ title, done: false, due: newDue || null }));
    titleInput.value = "";
    newDue = "";
    drawNewDue();
    clearError();
  } catch (error) {
    showError(error);
  }
  render();
});

clear.addEventListener("click", async () => {
  const finished = items.filter((item) => item.done);

  try {
    await Promise.all(finished.map((item) => todos.delete(item.sbd_row_id)));
    clearError();
  } catch (error) {
    showError(error);
  }
  await load();
});

// Changes from other users and the Tables page.
function applyChange(change) {
  if (change.type === "reset") {
    load();
    return;
  }

  if (change.type === "delete") {
    items = items.filter((each) => each.sbd_row_id !== change.id);
  } else {
    upsert(change.row);
  }

  render();
}

for (const button of filterButtons) {
  button.addEventListener("click", () => {
    filter = button.dataset.filter;
    render();
  });
}

function drawDueFilter() {
  const name = dueFilters[dueFilter]?.name ?? dueText(dueFilter);

  dueFilterButton.innerHTML =
    '<span></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  dueFilterButton.firstChild.textContent = name;
  dueFilterButton.classList.toggle("set", dueFilter !== "any");
  dueFilterButton.setAttribute("aria-haspopup", "menu");
  dueFilterButton.setAttribute("aria-label", `Filter by due date: ${name}`);
}

function filterByDue(next) {
  dueFilter = next;
  drawDueFilter();
  render();
}

function pickFilterDay() {
  datePicker.toggle({
    key: "filter-day",
    anchor: () => dueFilterButton,
    label: "Show todos due on",
    value: dueFilters[dueFilter] ? "" : dueFilter,
    onpick: (day) => filterByDue(day || "any"),
  });
}

function fillDueMenu(panel, dismiss) {
  const choices = [
    ...Object.entries(dueFilters).map(([key, { name }]) => ({
      name,
      checked: key === dueFilter,
      run: () => filterByDue(key),
    })),
    {
      name: "Pick a date…",
      checked: !dueFilters[dueFilter],
      run: pickFilterDay,
    },
  ];

  for (const { name, checked, run } of choices) {
    const choice = document.createElement("button");

    choice.type = "button";
    choice.textContent = name;
    choice.setAttribute("role", "menuitemradio");
    choice.setAttribute("aria-checked", String(checked));
    choice.tabIndex = checked ? 0 : -1;
    choice.addEventListener("click", () => {
      dismiss(true);
      run();
    });
    panel.append(choice);
  }

  panel.addEventListener("keydown", (event) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];

    if (!step) return;
    event.preventDefault();

    const all = [...panel.children];
    const at = all.indexOf(document.activeElement);

    all[(at + step + all.length) % all.length].focus();
  });
}

dueFilterButton.addEventListener("click", () => {
  // Its calendar, when that's what is open, closes.
  if (popover.isOpen("filter-day")) return pickFilterDay();

  popover.toggle({
    key: "filter",
    anchor: () => dueFilterButton,
    className: "menu",
    role: "menu",
    label: "Filter by due date",
    fill: fillDueMenu,
  });
});

function unavailable(message) {
  loaded = true;
  for (const button of form.querySelectorAll("button")) button.disabled = true;
  titleInput.disabled = true;
  showError(message);
  render();
}

async function start() {
  try {
    todos = await window.stackboard.create("todos", {
      title: "text",
      done: "boolean",
      due: "date",
    });
  } catch (error) {
    unavailable(error);
    return;
  }
  await load();
  todos.subscribe(applyChange);
}

drawNewDue();
drawDueFilter();

if (window.stackboard) {
  start();
} else {
  unavailable("Open this app in Stackboard to load its todos.");
}
