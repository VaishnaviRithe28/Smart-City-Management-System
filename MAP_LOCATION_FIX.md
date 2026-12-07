# UrbanOS map and GPS location fix

## What was wrong

The demo seed data and fallback map centre were using a coordinate cluster around Lahore, Pakistan. The map plots the latitude/longitude saved with each parking zone, garden, and street light; it does not discover infrastructure coordinates automatically.

## What changed

- Default map centre is now Matunga, Mumbai.
- Demo seed points are transformed into a clearly-labelled synthetic demo cluster around Matunga, Mumbai. These are not verified real-world locations.
- Re-running the development seed refreshes the coordinates of existing `is_demo=true` infrastructure, demo complaints, demo officers, and demo ward polygons. Non-demo asset coordinates are not changed by this seed update.
- Admins can edit latitude/longitude for street lights and gardens and capture the current device GPS location.
- Parking zone admin create/edit already supported latitude/longitude; it now also has a current-GPS button.
- Citizen parking, gardens, and street-light maps can centre on the viewer's current GPS position and display a purple current-location marker.
- Parking nearest-zone sorting continues to use the viewer's GPS location.

## Apply the update

1. Back up your database.
2. Install backend dependencies and activate the backend virtual environment.
3. Run `alembic upgrade head`. No new database migration is required for the coordinate-edit API fields; the geometry columns already exist.
4. Run `python -m app.core.seed` to refresh the existing development demo coordinates. This only updates rows identified by the seed's demo codes and `is_demo=true`; do not run development seed scripts against production data.
5. Restart the backend and frontend.
6. Log in as an admin, open Civic Assets, edit a street light or garden, and use **Use current GPS location** while physically at the asset site. Save the record.
7. For a parking zone, use the same GPS button in Admin Parking Zones.
8. Open the citizen Parking, Gardens, and Street Lights pages and press **Locate me** (Parking uses **Find nearest**). Allow browser location permission.

## Important distinction

- The purple marker is the current device location.
- Coloured asset markers are the fixed coordinates saved for those facilities.
- GPS capture only records the place where the admin's device is located at the time of capture. The admin should use it while physically at the facility.
- Real-time parking occupancy is separate from location. Occupancy changes only when a sensor, camera workflow, or authorised manual update sends new data.
- Browser geolocation requires `localhost` or an HTTPS origin and the user's permission.
- Demo points are illustrative, not official Mumbai municipal asset locations or official ward boundaries. Replace them with verified municipal/GPS data before making real-world claims.

## Checks performed for this update

- Python syntax compilation passed for backend application and test modules.
- Pydantic schema checks passed for the new latitude/longitude fields and coordinate bounds.
- JSX/JavaScript syntax transpilation passed for all modified frontend files.
- Full pytest/database integration tests and a Vite production build were not run in this environment because GeoAlchemy2/PostGIS dependencies and frontend packages are not installed here.
