# todo-app

A shared todo list for Stackboard. Plain HTML, CSS and JavaScript, with no
build step.

Todos are stored in the `todos` table defined in
[`stackboard.yaml`](stackboard.yaml). Every user of the app sees the same list, and changes from other users or
the Tables page show up live.

## Running it in Stackboard

1. Push this repository and add it as an app.
2. In the app's settings, open Tables and turn on Enable tables. That syncs
   `stackboard.yaml` and creates the `todos` table.
3. Open the app.
