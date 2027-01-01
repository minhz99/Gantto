# Gantto

**Gantto** is a project management, workforce coordination, and attendance application for businesses. It brings project information, schedules, team assignments, attendance, and project files together in one desktop-oriented workflow.

Each organization connects to its own Supabase project, keeping its application data separated from other organizations.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Platform: Windows](https://img.shields.io/badge/Platform-Windows-blue.svg)](https://github.com/minhz99/Gantto/releases)
[![GitHub Releases](https://img.shields.io/github/v/release/minhz99/Gantto)](https://github.com/minhz99/Gantto/releases)

> **License note:** Gantto is open-source software released under the MIT License. The MIT License permits use, modification, distribution, sublicensing, and commercial use, subject to its terms. The project may be offered free of charge, but it is **not legally restricted to non-commercial use**. See [LICENSE](LICENSE) for the complete license text.

## Contents

- [Overview](#overview)
- [Features](#features)
- [Application editions](#application-editions)
- [Roles and access control](#roles-and-access-control)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Development](#development)
- [Build](#build)
- [Release process](#release-process)
- [Security and data](#security-and-data)
- [Contributing](#contributing)
- [License](#license)

## Overview

Gantto supports the day-to-day management of projects and teams, from planning and assigning work to tracking progress, coordinating business trips, recording attendance, and organizing project files.

The main areas of the application are:

- Project and milestone management.
- Workforce and business-trip scheduling.
- Attendance tracking.
- Project document submission and retrieval.
- Employee and account administration.
- Notifications and deadline reminders.
- Database backup and restoration.

## Features

### Dashboard

Get an at-a-glance view of current operations:

- Overdue tasks and milestones.
- Work scheduled for today.
- Upcoming work over configurable time windows.
- Employee availability and workload.
- Projects requiring attention.
- Scheduling conflicts.
- Progress and workload summaries.

### Project management

Manage project information and delivery milestones in one place:

- Customer and project details.
- Contract dates and deadlines.
- Project phases and milestones.
- Deliverables with individual due dates.
- Required information and project notes.
- Project owners and supporting team members.
- Configurable fields for organization-specific workflows.

Projects can be reviewed through timeline, employee-oriented, and table views.

### Workforce coordination

Plan business trips and allocate people to project work:

- Create and manage business-trip schedules.
- Review schedules by employee or work item.
- Move assignments and adjust dates using drag and drop.
- Identify scheduling conflicts.
- Track tentative, confirmed, and undated trips.
- Generate trips from relevant project milestones.
- Record the equipment each trip takes (optional, name and quantity), with names suggested from earlier trips.
- Review workload by employee, date, and project.

### Attendance

Track attendance by month, day, or half-day:

- Record attendance for individual dates.
- Populate attendance from coordination schedules where applicable.
- Filter and review attendance by weekday.
- Configure attendance categories and calculation weights.
- Apply organization-specific rules, including Saturday rules.

### Project files

Gantto supports transferring project files directly between an employee's computer and the organization's designated storage computer.

Depending on the deployment and permissions, users can:

- Submit files or folders to a project.
- Compress data before transfer.
- Retrieve previously submitted project files.
- Browse files associated with projects they can access.
- Queue transfers when the storage computer is temporarily unavailable and retry later.

### Notifications

Notifications can help keep responsible employees informed about relevant changes, including:

- Changes to projects they are involved in.
- Overdue milestones.
- Milestones approaching their due date.

### Backups

- Supabase keeps a nightly snapshot of the data when something has changed, up to 30, plus one before every restore. The nightly snapshot needs the `pg_cron` extension, which Supabase projects have; without it, snapshots are taken by hand.
- Encrypted backup files (`.qlda`, AES-256-GCM) can be saved by hand or every day to a chosen folder, such as OneDrive. Files made now open only with the organization's recovery key; older password-protected files still open with their password.
- A readable backup (`.zip`) holds `du-lieu.xlsx` with one sheet per table, one UTF-8 CSV file per table and `du-lieu.json` with the complete data. It opens in Excel or any other software without Gantto or a key, and Gantto can restore from it. It is not encrypted, so store it where only authorized people can reach it.
- Project files on the storage computer are not part of any backup.

### Employee and account administration

Administrators can manage user accounts, employee records, roles, and organization settings.

### Organization-specific settings

Organizations can configure workflow options such as attendance types, attendance symbols, calculation weights, milestone types, task types, and associated colors.

## Application editions

### Windows desktop

The Windows desktop application is the primary working environment. It is built with Tauri and connects to the organization's configured Supabase project.

Download available builds from [GitHub Releases](https://github.com/minhz99/Gantto/releases).

Two applications are built from the same source and can be installed side by side:

- **Gantto** for employees and project managers. It contains no administration features.
- **Gantto Admin** for the administrator: organization setup, accounts, organization settings, database upgrades, backups, and the storage computer.

When an administrator account is signed in to Gantto, the application installs Gantto Admin and hands over that computer's connection, session, and storage settings.

### Web dashboard

The web edition is a companion for phones, shared screens, and TV dashboards: it shows projects and the schedule, lets people record attendance for today and yesterday, and delivers push notifications. Each organization hosts its own copy on its own Cloudflare account:

- The administrator pastes a Cloudflare API token once on the **Web edition** page (labelled "Bản web") in Gantto Admin, which publishes the site and keeps it on the same version as the application.
- Employees do not sign in to the dashboard with a password. An employee clicks their name in Gantto, chooses **Phone** (labelled "Điện thoại"), scans the one-time QR code, and types the number shown on the phone into Gantto. Gantto does not show that number, so someone who photographs the QR code and scans it first cannot be let in by a careless click. The site's only password form is the sign-in page of the MCP connector, which sends the password to the organization's own Supabase project.
- Phone sessions can write only attendance, only for today and yesterday (Vietnam time), and only what the account's role allows; they cannot change projects, settings, or the account password. This is enforced in the database. Paired phones can be removed from Gantto at any time.
- Attendance works offline: the site keeps the last data and unsent marks on the phone and sends them when the connection returns. If two devices record the same half-day, the later one is rejected as a conflict.
- Push notifications: due and overdue milestones each morning at the chosen hour, changes other people make to one's own projects, being added to a trip and the evening before it, and an optional reminder at 17:30 when the day has no attendance. At most three a day, none at night. Android receives them in Chrome; iPhone needs iOS 16.4 or later with the site added to the Home Screen. Gantto Admin sets this up with the Supabase access token; details in [`docs/thong-bao.md`](docs/thong-bao.md).

### MCP connector

Claude and ChatGPT can read and edit Gantto data through a remote MCP connector that runs as a Supabase Edge Function (`mcp`), which Gantto Admin installs alongside the `accounts` function. Each person signs in with their own Gantto account on the organization's web dashboard, so the AI app sees and changes only what that account can in Gantto, and every write goes through the same database policies and history. Setup and usage: [`docs/mcp.md`](docs/mcp.md).

### Demo

The demo edition uses sample data and does not require a live Supabase backend. Demo data is temporary and intended for evaluation rather than production use.

## Roles and access control

Gantto provides role-based access for common organizational responsibilities. The exact permissions are enforced by application logic and database policies.

Typical roles include:

| Role | Typical responsibilities |
|---|---|
| Administrator | Manage accounts, employees, organization settings, database setup, backups, and restoration |
| Project manager | Manage projects, milestones, schedules, and related team workflows |
| Employee | Work with assigned projects and permitted information |

Project visibility can depend on a user's project assignment, supporting role, schedule involvement, explicit access grants, and project visibility settings.

The user interface is not the sole security boundary. Database access should also be protected by Supabase Row Level Security (RLS) policies.

## Architecture

### Technology

The repository uses the following technologies in its application stack:

- **TypeScript**
- **React**
- **Vite**
- **Tauri 2**
- **Supabase**
- **PostgreSQL and Row Level Security**
- **Vitest**
- **PGlite** for local/demo database scenarios

### Deployment model

Each organization uses its own Supabase project. The desktop application is distributed as a common application build and configured to connect to the organization's backend during setup.

```text
              Gantto
                 |
        +--------+--------+
        |                 |
   Windows app        Web dashboard
     (Tauri)       (Cloudflare)
        |                 |
        +--------+--------+
                 |
          Organization's
          Supabase project
                 |
        +--------+--------+------------------+
        |                 |                  |
    PostgreSQL         Realtime        Edge Functions
        |                               accounts, mcp
    RLS policies                              |
                                       MCP connector
```

### Repository layout

The following is a high-level guide to important areas of the repository.

```text
Gantto/
├── .github/
│   └── workflows/       # CI and release workflows
├── docs/                # Project and deployment documentation
├── scripts/             # Build, versioning, and release scripts
├── src/                 # Frontend and application logic
│   └── mcp/             # MCP connector (server and OAuth)
├── src-tauri/           # Tauri desktop application
├── supabase/
│   ├── functions/       # Edge Function `accounts`
│   └── migrations/      # Database migrations
├── package.json
├── tsconfig.json
├── vite.config.ts
└── README.md
```

Some important application areas include business logic, state management, access checks, trip scheduling, Supabase integration, database installation/migrations, and project-file transfer.

## Getting started

### For end users

1. Download the Windows installer from [GitHub Releases](https://github.com/minhz99/Gantto/releases).
2. Install and launch Gantto. If Windows shows "Windows protected your PC", choose **More info**, then **Run anyway**; the installers are not yet Authenticode-signed.
3. To create a new organization, install Gantto Admin, follow the in-app setup flow, and connect the organization's Supabase project.
4. To join an existing organization, paste the invitation from the administrator into Gantto and set a new password.

Gantto checks for a new version when it opens and every hour, and installs it when nobody has used the application for five minutes. When a version needs a database upgrade, the administrator updates Gantto Admin first and follows the **Database upgrade** screen (labelled "Nâng cấp cơ sở dữ liệu"); other computers are offered the version after that.

For organization setup and backend requirements, see [`docs/supabase.md`](docs/supabase.md).

### For developers

#### Prerequisites

- Git.
- Node.js 22, the version CI uses.
- npm.
- For Windows desktop builds: the Rust toolchain and the Windows build prerequisites required by Tauri.

#### Clone the repository

```bash
git clone https://github.com/minhz99/Gantto.git
cd Gantto
```

#### Install dependencies

```bash
npm install
```

#### Start the development server

```bash
npm run dev
```

`npm run dev` runs on built-in sample data and connects to no Supabase project. The `app`, `admin` and `web` build modes connect to Supabase; see `vite.config.ts`.

## Development

### Common npm scripts

The repository defines scripts for development, testing, and multiple build targets. Common commands include:

| Command | Purpose |
|---|---|
| `npm run dev` | Start the Vite development server |
| `npm run build` | Run the default production build |
| `npm run build:app` | Build the Gantto desktop frontend |
| `npm run build:admin` | Build the Gantto Admin desktop frontend |
| `npm run build:web` | Build the web dashboard |
| `npm run build:xemthu` | Build the demo edition |
| `npm run build:vai` | Build the role-based demo edition |
| `npm run mcp` | Build the MCP connector function; with `--ref`, deploy it (Gantto Admin normally does this, see `docs/mcp.md`) |
| `npm run preview` | Preview a production build |
| `npm run lint` | Check hooks, accessibility and common mistakes with oxlint |
| `npm test` | Run the test suite |
| `npm run test:sim` | Run the multi-user simulation (needs Docker) |

### Run tests

```bash
npm test
```

Tests are run with Vitest. Run the relevant tests after changing application logic, access control, data handling, or database behavior.

```bash
npm run test:sim
```

The simulation in `sim/` starts a private Supabase stack in Docker (Postgres, the sign-in server and PostgREST), then runs the real application code as several users on separate machines. It covers simultaneous edits, lost connections, a machine losing power mid-save, shared computers, phones, backup and restore, and random mixes of all of these. Every edit must either reach the database or be reported to the user as not saved. It never connects to an organization's own Supabase project.

CI runs it on every pull request and again before each release. A failing random round prints its number; repeat it with `SIM_SEED=<number> npm run test:sim -- storm`, or run more rounds with `SIM_ROUNDS=20`.

## Build

### Frontend builds

Use the relevant npm script for the edition you want to build:

```bash
npm run build:app
npm run build:admin
npm run build:web
npm run build:xemthu
npm run build:vai
```

The output directory depends on the selected build target and its Vite configuration.

### Windows desktop installer

Install the Tauri prerequisites for your development environment, then build the desktop application:

```bash
npx --no-install tauri build
npx --no-install tauri build --config src-tauri/tauri.admin.conf.json
```

The Tauri configuration is maintained under `src-tauri/`. Check the current configuration for the installer format and platform-specific settings.

## Release process

The **Build Windows app** workflow runs on every push to `main` that changes `src-tauri/tauri.conf.json`. It publishes a release only for a version that has none yet, so a release means raising the version:

1. Run `node scripts/version.mjs X.Y.Z`. It changes the version in `package.json`, `package-lock.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and `src-tauri/Cargo.lock` at once. Then set the same version and a few short notes for users in `src/release.json`; the app shows them in the update dialog, once right after updating, and under Settings. Start a note with `Sửa lỗi: ` when it is a bug fix; the app lists those under their own heading. Every version needs its own notes: the tests and `scripts/release.mjs` fail without them.
2. Open a pull request. CI type-checks and builds Gantto, Gantto Admin and the demo, then runs the tests and the multi-user simulation; changes to the Windows shell also build and try the installers on Windows.
3. Merge it. The workflow (`.github/workflows/exe.yml`) runs the tests, builds both installers, signs them for the updater, signs the new database upgrade files (`scripts/sign-db.mjs`), installs over older versions on Windows to check that no data is lost, and publishes the GitHub release `vX.Y.Z` with `latest.json`. A copy of the latest release goes to the `phat-hanh` branch as a fallback download.

To release sooner, build on a Windows machine that holds the signing key (`~/.quan-ly-du-an/cap-nhat.key`) and is signed in with `gh auth login`. After merging the version, on a clean checkout of `main`:

```bash
node scripts/local-release.mjs --push
```

It runs the tests, builds and signs both installers and publishes the release itself. The workflow still runs, tries the installers over older versions and finds the release already there. Those checks then finish after publication, so a failure means releasing a fix. Without `--push` the script only builds, into `src-tauri/target/phat-hanh`.

A published release is never overwritten. New SQL files follow the rules in [`docs/supabase.md`](docs/supabase.md): named with a timestamp later than every released file, only adding to existing data, and marked when the administrator must paste a Supabase access token.

The `TAURI_SIGNING_PRIVATE_KEY` secret signs both the installers and the database upgrade files that every organization's database runs, so whoever holds it can ship code and SQL to every organization. Keep it secret.

## Security and data

### Organization data separation

Each organization should use its own Supabase project. Keep project credentials and deployment configuration private, and never commit service-role keys or other secrets to the repository.

### Database access

Supabase Row Level Security (RLS) policies should enforce access boundaries at the database layer. Review and test policies whenever changing user roles, project visibility, or data access.

### Project-file transfers

The project supports direct peer-to-peer file transfer workflows. The availability and security properties of a transfer depend on the configured devices and network environment. Keep the designated storage computer secure and available when it is expected to receive files.

Do not assume that database backups include files stored outside the database. Back up the project-file storage separately according to the organization's retention and recovery requirements.

### Backups and migrations

Follow [`docs/supabase.md`](docs/supabase.md) for the supported database setup, migration, backup, and restoration procedures.

Before applying migrations or restoring production data:

- Make a verified backup.
- Confirm the target Supabase project.
- Review the migration changes.
- Ensure that the operator has the required permissions.

## Contributing

Contributions are welcome.

1. Fork the repository.
2. Create a branch for your change.
3. Make the change and add or update tests where appropriate.
4. Run the relevant checks, including `npm run lint` and `npm test`.
5. Open a pull request describing the change and its impact.

Changes involving authentication, authorization, RLS policies, migrations, or file transfers should include particular care and appropriate tests.

## License

Gantto is open-source software licensed under the [MIT License](LICENSE).

Copyright (c) 2026 minhz99.

---

**Gantto — Project management, workforce coordination, and attendance in one place.**
