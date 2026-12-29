// The app's own Stackboard table; start() gets it, making it on first run.
let todos;

const form = document.getElementById("add");
const titleInput = document.getElementById("title");
const list = document.getElementById("list");
const empty = document.getElementById("empty");
const count = document.getElementById("count");
const clear = document.getElementById("clear");
const statusLine = document.getElementById("status");
const filterButtons = document.querySelectorAll("[data-filter]");
const progressText = document.getElementById("progress-text");
const progressFill = document.getElementById("progress-fill");

let items = [];
let filter = "all";
let loaded = false;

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

function shown() {
  if (filter === "open") return items.filter((item) => !item.done);
  if (filter === "done") return items.filter((item) => item.done);
  return items;
}

function emptyText() {
  if (!loaded) return "Loading…";
  if (items.length === 0) return "Nothing to do yet.";
  if (filter === "open") return "All done.";
  if (filter === "done") return "Nothing done yet.";
  return "";
}

function render() {
  const visible = shown();

  list.replaceChildren(
    ...visible.map((item) => {
      const row = document.createElement("li");
      const label = document.createElement("label");
      const check = document.createElement("input");
      const text = document.createElement("span");
      const remove = document.createElement("button");

      row.classList.toggle("done", !!item.done);
      check.type = "checkbox";
      check.checked = !!item.done;
      check.addEventListener("change", () => toggle(item, check.checked));
      text.className = "todo-title";
      text.textContent = item.title;
      remove.type = "button";
      remove.className = "remove";
      remove.setAttribute("aria-label", `Delete ${item.title}`);
      remove.innerHTML =
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
      remove.addEventListener("click", () => removeItem(item));

      label.append(check, text);
      row.append(label, remove);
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
      each.sbd_row_id === row.sbd_row_id && row.sbd_version >= each.sbd_version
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

async function toggle(item, done) {
  try {
    upsert(await todos.update(item.sbd_row_id, { done }));
    clearError();
  } catch (error) {
    showError(error);
  }
  render();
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

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const title = titleInput.value.trim();

  // No table until start() has it.
  if (!title || !todos) return;

  try {
    upsert(await todos.insert({ title, done: false }));
    titleInput.value = "";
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

function unavailable(message) {
  loaded = true;
  form.querySelector("button").disabled = true;
  titleInput.disabled = true;
  showError(message);
  render();
}

async function start() {
  try {
    todos = await window.stackboard.create("todos", {
      title: "text",
      done: "boolean",
    });
  } catch (error) {
    unavailable(error);
    return;
  }
  await load();
  todos.subscribe(applyChange);
}

if (window.stackboard) {
  start();
} else {
  unavailable("Open this app in Stackboard to load its todos.");
}
