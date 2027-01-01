# Export profiles and access requirements

## Owner evidence recorded 2026-12-31

One ride, three GPX 1.1 files. These figures come from the owner's comparison. No private files were added or independently retested here.

| Export             |     Bytes | Tracks / segments | Track points | Route points | Waypoints | Embedded | Detailed miles |
| ------------------ | --------: | ----------------- | -----------: | -----------: | --------: | -------: | -------------: |
| Calimoto           | 1,091,524 | 1 / 1             |        8,155 |            0 |         0 |        0 |         89.402 |
| REVER Static Track |   374,175 | 1 / 1             |        8,155 |            0 |         2 |        0 |         89.426 |
| REVER Turn-by-Turn |   431,936 | 0 / 0             |            0 |            2 |         2 |    8,155 |         89.426 |

Calimoto had elevation and timestamps throughout, elapsed 4 h 20 min 8 s, no proprietary extensions. Static omitted track elevations and times. Both REVER detail lists matched exactly in order. Against Calimoto, corresponding deviations averaged about 0.38 m and peaked near 0.70 m with reduced REVER precision. No significant geometry change was evident in this sample.

The original Static preview showed 8,157 standard points and approximately 143.92 km. Turn-by-Turn showed four standard points and only 8.213 miles (13.22 km) between instructions. Its first instruction carried all detail under Garmin v3 RoutePointExtension. The last held extension metadata without further samples. Its exact payload remains unverified. [ADR 005](../decisions/ADR-005-EMBEDDED-GEOMETRY.md) explains why an accurate path preview can coexist with a sharing refusal.

Exact creator indicators are `calimoto gpx export (https://calimoto.com)` and `REVER https://a.rever.co`. They are self-reported and other values remain unknown. The owner saw REVER Standard GPX Track, Standard GPX Route for turn-by-turn, Condensed Track and Condensed Route for older Garmin RINO devices, Honda 2019+ (99 waypoints), older Honda (8 waypoints), Harley-Davidson and BMW. Only the two standard representations above have sample evidence. Other names and numbers are menu labels. Structures, limits and device behavior remain unknown. Allow multiple profiles per family in future research.

## Preliminary documentation review on 2026-12-31

- [Calimoto plans](https://support.calimoto.com/hc/en-us/articles/9036581115164-calimoto-Premium-Product-Overview) list basic GPX import and Premium export. [Website import logic](https://support.calimoto.com/hc/en-us/articles/18622328823196-GPX-Import-Logic) distinguishes completed and planned rides with different priorities for tracks, routes and waypoints. Garmin detail handling remains unverified.
- [REVER plans](https://www.rever.co/pro) and [getting started](https://www.rever.co/help/getting-started) indicate free GPX import and route-line navigation with Pro export and turn-by-turn. Verify each platform and profile experimentally.
- [Cardo Ride Pro](https://cardoride.com/pro) lists GPX export as a Pro feature. The owner encountered a paid prompt importing GPX into Cardo Ride. The import tier remains unresolved. This evidence does not concern Cardo Connect.

These pages provide preliminary product evidence. Versions, OS, regional entitlements and real-device outcomes remain open. Future records should key by app, version, OS, web/mobile workflow and export profile. Independently track GPX import, supported representation, import tier, export tier, turn-by-turn tier, free line navigation, direct links and manual steps. Include limits, instructions, source URLs, verification dates and experimental results.

Keep five questions separate. **File compatibility** asks whether a destination accepts a representation. **Geometry preservation** compares the ordered paths. **Navigation fidelity** requires evidence of actual guidance. **Subscription eligibility** depends on account entitlements. **Successful user import** requires confirmation that a particular person completed the workflow. No single outcome proves all five.
