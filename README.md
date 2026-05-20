# Engagement Survey Builder

An open-source application to build, customize, and manage engagement surveys.

## Project Overview

Engagement Survey Builder is a digital platform designed to facilitate leveraging data-driven insights and structured collaborative processes, it enables teams to identify emerging patterns and implement actionable interventions through engagement surveys.

## Key Features

- **Survey Builder**: Drag-and-drop or select interface to arrange and configure questions.
- **Customizable Question Options**: Configure single-select, multi-select, dropdowns, and rating scales.
- **Supabase Integration**: Backed by Supabase database schemas, triggers, and Row Level Security (RLS) policies.
- **Local Test Suite**: Unit testing using Vitest.

## Getting Started

### Prerequisites

- Node.js (v18+)
- Bun (optional, but supported for lockfiles and execution)
- A Supabase account (for backend services)

### Installation

1. Clone this repository:
   ```bash
   git clone https://github.com/cerne-io/engagement-survey-builder.git
   cd engagement-survey-builder
   ```

2. Install dependencies using `npm` or `bun`:
   ```bash
   npm install
   # or
   bun install
   ```

3. Configure your environment variables in the `.env` file based on `.env.example`.

### Running Locally

To run the development server:
```bash
npm run dev
# or
bun run dev
```

### Running Tests

To run the unit tests:
```bash
npm test
# or
bun test
```

## Self-Hosting

For detailed instructions on setting up your own instance and Supabase Edge Functions, refer to the [Self-Hosting Guide](SELF_HOSTING.md) and [Architecture](ARCHITECTURE.md) documents.

## Trademark Notice

"Cerne.io" is a trademark of Hosting Learning OU. "Engagement Survey Builder" is the generic name for the self-hosted software. Self-hosting is permitted for legitimate Engagement Survey Builder processes as defined in our [Trademark Policy](TRADEMARK_POLICY.md). Modified versions serving different purposes must be renamed.

## License

Apache License Version 2.0 - read [LICENSE.md](LICENSE.md)

## Contributing

Please read [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) for details on our code of conduct, and the process for submitting pull requests to us.

## Contact

[contact@cerne.io](mailto:contact@cerne.io)
