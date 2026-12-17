# portfolio

Mahesh Inder's portfolio is currently deployed as one Render app.

## Current deployment

- The Render service runs the Node/Express server.
- The same server serves the built frontend in production.
- `render.yaml` is the deployment blueprint for the live app.

## Local dev

- `npm run dev` starts the Vite client and the Express server together.
- `npm run build` builds the client.
- `npm run build:prerender` builds the client and prerenders the public routes.

## Notes

- The server still serves the built client in production, which is what keeps `maheshinder.in` working.
- The old Vercel client project has been removed, so Render is the only live deployment path now.
