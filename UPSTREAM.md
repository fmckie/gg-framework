# Origin

Kleio started as a fork of **GG Coder by Ken Kai**
([`KenKaiii/gg-framework`](https://github.com/KenKaiii/gg-framework)), which Ken Kai
released under the MIT licence as `Copyright (c) 2025 KenKai`. That notice and the MIT
text stay in [`LICENSE`](LICENSE) unchanged.

## Licence boundary

- Kleio contains upstream code only from commits that are ancestors of `c1aa287b`
  (desktop v0.102.0; npm 5.91.0 is `c8ac6c45`), which upstream released under MIT.
- Upstream relicensed to the GNU Affero General Public License, version 3.0 only, in
  `12da5c3a` on 4 November 2026. Kleio takes nothing from that commit or any later one.
- Kleio stopped taking upstream code on 1 December 2026: no merges, no ports and no
  cherry-picks. Kleio stays MIT.

## Baseline

- First import: `cde19e9e` (4.10.1, 17 July 2026).
- Last full merge: `3f2bb6bc` (5.66.2, 30 September 2026, #13 and #14).
- Last hand ports: #66 and #74 to #79, all ancestors of `c1aa287b`.

## Full record

The full import record, as it stood when this note replaced it, is
[`UPSTREAM.md`](https://github.com/fmckie/gg-framework/blob/fd3cdaf777a37efd31cf1318adabd753190f728f/UPSTREAM.md) and
[`fork-provenance.json`](https://github.com/fmckie/gg-framework/blob/fd3cdaf777a37efd31cf1318adabd753190f728f/fork-provenance.json)
at commit `fd3cdaf777a37efd31cf1318adabd753190f728f`.

## Credits

Upstream's NOTICE credits **creativeprofit22** for the WSL-to-Windows-host audio
playback in `core/radio.ts` (`isWsl` and `tryPlayOnWindowsHost`), under MIT. Kleio
carries both functions.
