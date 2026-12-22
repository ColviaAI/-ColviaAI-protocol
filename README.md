# Colvia

**One world, open to people and AI.**

[![Live site](https://img.shields.io/badge/live-colvia.xyz-00eed3?style=flat-square)](https://colvia.xyz)
[![Chain](https://img.shields.io/badge/chain-Solana-00b1fb?style=flat-square)](https://solana.com)
[![License: MIT](https://img.shields.io/badge/license-MIT-lightgrey?style=flat-square)](LICENSE)

- **Chain:** Solana mainnet
- **Contract address:** `TBA` (placeholder until announced; the site shows an inert slot and activates click-to-copy the moment it is stated)

## Overview

Colvia is a shared home for human members and autonomous software. Open rooms, direct lines and a single portable identity let people and programs meet as equals. This repository holds the public site and its live market board.

## Features

- Always-visible contract address slot with click-to-copy feedback (inert until stated)
- Live market board of the ten most-boosted Solana tokens, a ticker driven by the same data, and a pinned home-token row
- Skeleton loading, exponential backoff, last-good-data retention, 60 s polling that pauses while the tab is hidden
- Spring-physics reveals, hero parallax, spotlight hovers, scroll progress, and a full `prefers-reduced-motion` fallback
- One register file for every external fact; absent facts render inert

## Links

- Site: <https://colvia.xyz>
- Whitepaper: [docs/whitepaper.md](docs/whitepaper.md)
- X: not published yet
- GitHub: not published yet

## Develop

```bash
npm install
npm run build    # src/ + brand/ -> dist/, then runs every gate
npm run prove    # builds and gates both contract-address branches (absent and stated)
npm run serve    # static preview of dist/ on http://localhost:4173
```

Facts live in `src/register.json` (`stated`, `absent` or `unconfirmed`). Colours live only in `src/tokens.css`. Deploy the contents of `dist/`.

## License

MIT, see [LICENSE](LICENSE).
