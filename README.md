# Sieve

A modern Node.js CLI for deep static analysis of JavaScript/TypeScript projects to identify and prune dead code, unused imports, and redundant dependencies.

## Features

- **Static Dead Code Detection** — AST-based analysis of all files in your project to find unused exports, variables, and imports
- **Redundant Dependency Detection** — Checks `package.json` dependencies against actual usage across the codebase
- **Interactive Report UI** — React-based dashboard with filtering, sorting, and diff previews
- **Transactional Patch System** — Git-aware atomic commits with rollback capability
- **Plugin Architecture** — Extensible rule system for custom lint rules and domain-specific patterns
- **CI/CD Integration** — GitHub Action and GitLab CI template for automated dead code checks
- **Multiple Output Formats** — Text, JSON, and HTML reports
- **Dynamic Instrumentation** — Optional runtime usage tracking via proxy hooks on `require`/`import`

## Installation

```bash
npm install -g sieve-cli
```

Or run directly with npx:

```bash
npx sieve-cli analyze
```

## Quick Start

```bash
# Initialize config
sieve init

# Run analysis
sieve analyze

# View JSON output
sieve analyze --json

# Generate HTML report
sieve analyze --output html

# Start interactive UI
sieve ui
```

## Commands

### `sieve init [path]`

Creates a `sieve.config.json` file in the specified directory (or current working directory).

### `sieve analyze`

Runs dead code analysis on your project.

Options:
- `-p, --path <path>` — Project path (default: current directory)
- `-c, --config <path>` — Config file path
- `-o, --output <format>` — Output format: `text`, `json`, `html` (default: `text`)
- `--dynamic` — Enable dynamic analysis
- `--json` — Shortcut for `--output json`

### `sieve patch`

Manage dead code patches.

Subcommands:
- `create --suggestions <ids> | --all` — Create a patch from suggestions
- `apply <patchId>` — Apply a patch (creates git branch and commits)
- `rollback <patchId>` — Rollback a patch
- `dry-run <patchId>` — Preview a patch without applying

### `sieve ui`

Starts the interactive report UI server.

Options:
- `-p, --path <path>` — Project path
- `--port <port>` — UI server port (default: 3000)

## Configuration

Create a `sieve.config.json` file:

```json
{
  "include": ["src/**/*.{js,jsx,ts,tsx}"],
  "exclude": ["node_modules", "dist", ".git"],
  "dynamicAnalysis": false,
  "output": "text",
  "threshold": 0,
  "plugins": []
}
```

Or use environment variables via `.env` (see `.env.example`).

## Plugin Development

Sieve supports custom lint rules via plugins. Create a plugin module:

```javascript
// sieve-plugin-myrule.js
module.exports = function() {
  return {
    name: 'my-custom-rule',
    version: '1.0.0',
    description: 'Detects specific patterns',
    visit(ast, filePath, context) {
      const results = [];
      // Analyze AST and return RuleResult[]
      return results;
    }
  };
};
```

Register it in `sieve.config.json`:

```json
{
  "plugins": ["sieve-plugin-myrule"]
}
```

Or place `.js`/`.ts` files in a `sieve-plugins/` directory in your project root.

## CI Integration

### GitHub Actions

Add the Sieve check to your workflow:

```yaml
- name: Run Sieve Analysis
  run: npx sieve-cli analyze --json > sieve-results.json
- name: Check Threshold
  run: |
    COUNT=$(node -e "const d=require('./sieve-results.json'); console.log(d.run.deadCodeCount)")
    if [ "$COUNT" -gt "10" ]; then exit 1; fi
```

### GitLab CI

```yaml
sieve-check:
  image: node:20
  script:
    - npm install -g sieve-cli
    - sieve analyze --json
```

## API

When running in UI mode, Sieve exposes a REST API at `http://localhost:3000/api`:

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/analyze` | Trigger analysis |
| GET | `/api/analysis/:runId` | Get analysis results |
| GET | `/api/suggestions` | List suggestions |
| GET | `/api/suggestions/:id/diff` | Get diff preview |
| POST | `/api/patches` | Create patch |
| POST | `/api/patches/:id/apply` | Apply patch |
| POST | `/api/patches/:id/rollback` | Rollback patch |
| GET | `/api/patches` | List patches |
| GET | `/api/projects` | List projects |
| GET | `/api/health` | Health check |

## Development

```bash
# Install dependencies
npm install

# Build
npm run build

# Build UI
npm run build:ui

# Run tests
npm test
npm run test:unit
npm run test:integration

# Run linter
npm run lint
```

## Architecture

```
src/
├── cli/              # CLI entry point and command definitions
├── analysis/         # Static analyzer and dynamic instrumenter
├── db/               # SQLite database layer
├── patch/            # Transactional patch manager
├── plugin/           # Plugin system
├── report/           # Report generators (text, json, html)
├── api/              # REST API server
└── utils/            # Shared utilities

ui/
├── src/
│   ├── components/   # React components
│   ├── pages/        # Page views
│   ├── stores/       # Zustand state management
│   └── lib/          # UI utilities
```

## License

MIT
