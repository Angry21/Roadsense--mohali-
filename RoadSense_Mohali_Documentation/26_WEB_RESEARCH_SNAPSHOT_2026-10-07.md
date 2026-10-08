# Web Research Snapshot – 2026-10-07

This file records the external sources checked while preparing the RoadSense documentation.

## Upstream related work

`coding-parrot/pothole-reporter` currently describes an Android road-damage reporting application with AI vision, location association, source-backed routing, complaint drafting and user-controlled email submission. Its public repository is MIT licensed for application source. The current repository is substantially more advanced than the RoadSense MVP, with server-side services, versioned data packs, evaluation tooling and optional YOLO infrastructure.

Sources:
- https://github.com/coding-parrot/pothole-reporter
- https://github.com/coding-parrot/pothole-reporter/blob/main/docs/SOURCES.md
- https://github.com/coding-parrot/pothole-reporter/blob/main/ml/yolo/README.md

## Mohali / Punjab grievance sources

The Mohali Citizen Charter currently documents a municipal complaint centre and toll-free number `1800-137-0007`, including computerized complaint registration and a unique complaint ID.

Source:
https://www.mcmohali.punjab.gov.in/SecureFileStructure/Mohali/CITIZENCHARTER.pdf

Punjab Local Government's official contact page currently lists:
- mSewa grievance portal
- WhatsApp `87509-75975`
- helpline `1800-1800-0172`
- `pgrs.lg@punjab.gov.in`

Source:
https://e-nigam.punjab.gov.in/LGContact/ContactUs

These are dynamic public-service details and must be rechecked before a release.

## OpenStreetMap / Nominatim

The current Nominatim usage policy requires limited usage, a valid identifying User-Agent/Referer as applicable, visible attribution, and caching. It explicitly warns against heavy use and says applications should be able to switch away from the public service.

Source:
https://operations.osmfoundation.org/policies/nominatim/

The OSM tile policy requires attribution, identifiable application traffic, caching, and prohibits bulk tile downloading/offline prefetch from the standard public tile server.

Source:
https://operations.osmfoundation.org/policies/tiles/

## Engineering consequence

RoadSense should keep map/geocoding dependencies replaceable and should not build a high-volume production geocoder on the public Nominatim endpoint.
