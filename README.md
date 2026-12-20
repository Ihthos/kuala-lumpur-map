# Kuala Lumpur — My City Map

A bilingual personal city map served by GitHub Pages. The place inventory was imported from the four supplied Malaysia Travel Data files. It includes 88 supplied pins inside the Kuala Lumpur administrative boundary and one unresolved city place in the list. The updated JSON and GeoJSON were reconciled by ID and coordinates. Approximate and candidate locations retain their source notes.

## Features

- Full-screen OpenFreeMap vector streets with a collapsible places overlay, emoji markers, grouping and category/search filters.
- English and Bahasa Melayu interface and translated place notes.
- Permission-based high-accuracy browser GPS with an accuracy circle and live following. GPS performance depends on the device and browser.
- In-map driving route using the public OSRM service, plus Google Maps, Apple Maps, Waze and copied coordinates. Selecting an in-map route sends your location and destination to the OSRM routing server. Route availability depends on that service.
- Map, boundary and certain coordinates use OpenStreetMap data (ODbL). Source URLs, reel links and precision are retained for each supplied place.

## Run locally

From this folder run python -m http.server 8000, then open http://localhost:8000.
For phone GPS the hosted site is served over HTTPS.
