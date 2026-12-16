# Architecture

- Delivery maps load the connected Google Maps JavaScript API only after the user enables location, keeping location sharing explicit.
- Delivery tracking must not infer courier coordinates, delivery states, or arrival times from timers; these require an actual courier data source.
- Keep delivery checkout local-only and tracking tables inaccessible to client roles until a private, authorized courier integration exists, to prevent address and GPS disclosure.