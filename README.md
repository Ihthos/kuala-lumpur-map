# Kuala Lumpur — My City Map

A bilingual personal city map served by GitHub Pages. The inventory started from the four supplied Malaysia Travel Data files (88 pinned places plus one unresolved entry). It now holds 118 entries: 117 pins inside the Kuala Lumpur administrative boundary and one unresolved place. Sixteen classic food spots and thirteen transport, nature, attraction and nightlife places were added with OpenStreetMap coordinates. Approximate and candidate locations retain their source notes.

## Features

- Full-screen OpenFreeMap vector streets with a liquid-glass places overlay, emoji markers, category and subcategory chips, and search.
- Clusters zoom straight to street level and fan out into individual pins when several places share one building.
- A four-step price meter on every place, from cheap to expensive, with general ranges in Malaysian ringgit and Bangladeshi taka (converted at about RM 1 = ৳ 29.76). Ranges are per person, entry or per night depending on the place.
- Price chips inside each category, so food or any other category can be narrowed to cheap, moderate, pricey or expensive places.
- English and Bahasa Melayu interface and translated place notes.
- Permission-based high-accuracy browser GPS with an accuracy circle and live following. GPS performance depends on the device and browser.
- In-map driving route using the public OSRM service, plus Google Maps, Apple Maps, Waze and copied coordinates. Selecting an in-map route sends your location and destination to the OSRM routing server. Route availability depends on that service.
- Map, boundary and certain coordinates use OpenStreetMap data (ODbL). Source URLs, reel links and precision are retained for each supplied place.

## Run locally

From this folder run python -m http.server 8000, then open http://localhost:8000.
For phone GPS the hosted site is served over HTTPS.
