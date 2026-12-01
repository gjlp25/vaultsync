# Read-only vault sync dashboard

This optional dashboard shows the two configured vaults' latest pull and push, saved errors, local Git status, conflicts, recent commits, changed filenames and sync log. It uses local Git metadata without fetching. Ahead/behind numbers reflect the last fetched remote references; they do not prove all other devices are up to date. A pull older than 15 minutes is marked for attention.

Copy `compose.dashboard.example.yml`, replace the two example host paths and set a user that can read the vaults. The current dashboard expects vaults mounted at `/vaults/personal` and `/vaults/bedrijf`, displayed as Personal and Bedrijf. Adapt the labels and paths in `dashboard/server.cjs` if needed. The dashboard never needs the GitHub token or a Docker socket.

Combine the adapted overlay with the existing Compose file, for example:

```sh
docker compose -f compose.yml -f compose.dashboard.yml config --quiet
docker compose -f compose.yml -f compose.dashboard.yml up -d --no-deps --build dashboard
```

The example binds to loopback only. The dashboard has **no authentication** and exposes commit messages and filenames, which may contain sensitive information. If making it available to other devices, restrict network access and provide suitable authentication. The vault mounts and container filesystem are read-only.
