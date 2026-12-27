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

The web edition is read-only and intended for phones, shared screens, and TV dashboards. Each organization hosts its own copy on its own Cloudflare account:

- The administrator pastes a Cloudflare API token once under **Bản web** in Gantto Admin, which publishes the site and keeps it on the same version as the application.
- There is no email or password form. An employee opens **Điện thoại** in Gantto, scans the one-time QR code, and confirms the matching number.
- Phone sessions cannot write data or change the account password; this is enforced in the database. Paired phones can be removed from Gantto at any time.

### Claude connector

Claude can read and edit Gantto data through a remote MCP connector that runs as a Supabase Edge Function (`mcp`), which Gantto Admin installs alongside the `accounts` function. Each person signs in with their own Gantto account on the organization's web dashboard, so Claude sees and changes only what that account can in Gantto, and every write goes through the same database policies and history. Setup and usage: [`docs/claude.md`](docs/claude.md).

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

Refer to the source files and project configuration for the exact versions and current implementation details.

### Deployment model

Each organization uses its own Supabase project. The desktop application is distributed as a common application build and configured to connect to the organization's backend during setup.

```text
              Gantto
                 |
        +--------+--------+
        |                 |
   Windows app        Web dashboard
     (Tauri)       (Cloudflare, read-only)
        |                 |
        +--------+--------+
                 |
          Organization's
          Supabase project
                 |
        +--------+--------+
        |                 |
    PostgreSQL         Realtime
        |
    RLS policies
```

### Repository layout

The following is a high-level guide to important areas of the repository. The implementation may evolve; consult the current tree for the authoritative file list.

```text
Gantto/
├── .github/
│   └── workflows/       # CI and release workflows
├── docs/                # Project and deployment documentation
├── scripts/             # Build, versioning, and release scripts
├── src/                 # Frontend and application logic
├── src-tauri/           # Tauri desktop application
├── supabase/
│   └── migrations/      # Database migrations
├── package.json
├── tsconfig.json
├── vite.config.ts
└── README.md
```

Some important application areas include business logic, state management, access checks, trip scheduling, Supabase integration, database installation/migrations, and project-file transfer. See the source code for their current module boundaries.

## Getting started

### For end users

1. Download the Windows installer from [GitHub Releases](https://github.com/minhz99/Gantto/releases).
2. Install and launch Gantto.
3. To create a new organization, install Gantto Admin, follow the in-app setup flow, and connect the organization's Supabase project.
4. To join an existing organization, use the invitation or onboarding details provided by its administrator.

For organization setup and backend requirements, see [`docs/supabase.md`](docs/supabase.md).

### For developers

#### Prerequisites

- Git.
- Node.js (use the version required by the repository and its CI configuration).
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

The default development mode may use local or demo data depending on the configured build mode. Check the scripts and application configuration before connecting production data.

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
| `npm run mcp` | Build the Claude connector function; with `--ref`, deploy it (Gantto Admin normally does this, see `docs/claude.md`) |
| `npm run preview` | Preview a production build |
| `npm test` | Run the test suite |

Always check `package.json` for the authoritative and up-to-date list of scripts.

### Run tests

```bash
npm test
```

Tests are run with Vitest. Run the relevant tests after changing application logic, access control, data handling, or database behavior.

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
npx tauri build
npx tauri build --config src-tauri/tauri.admin.conf.json
```

The Tauri configuration is maintained under `src-tauri/`. Check the current configuration for the installer format and platform-specific settings.

## Release process

The repository includes GitHub Actions workflows and release scripts for automating parts of the Windows build and release process.

Before publishing a release:

1. Update the application version using the repository's versioning workflow.
2. Run the relevant tests.
3. Build and verify the application.
4. Verify installer signing and updater artifacts where configured.
5. Publish release notes and attach the generated artifacts.

Check `.github/workflows/`, `scripts/`, and the release documentation for the current, authoritative procedure. Do not overwrite an already-published release artifact with a different build.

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
4. Run the relevant checks, including `npm test`.
5. Open a pull request describing the change and its impact.

Changes involving authentication, authorization, RLS policies, migrations, or file transfers should include particular care and appropriate tests.

## License

Gantto is open-source software licensed under the [MIT License](LICENSE).

Copyright (c) the Gantto copyright holder(s).

---

**Gantto — Project management, workforce coordination, and attendance in one place.**
