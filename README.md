<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/62fe1076-d4fd-4185-acdf-f8221aa47084

## Run Locally

Use Node.js 24 LTS or 22.13+ from the Node.js 22 release line for built-in SQLite and compatibility with the project's dependencies. Install dependencies with `npm install`.

### Rider

1. Open the project folder in Rider. If Rider asks for a Node.js runtime, select your local installation in the profile's **Node runtime** field.
2. Select **Next.js Dev** from the run configuration menu and click **Run**.
3. Open [http://127.0.0.1:3000](http://127.0.0.1:3000) or use the URL shown in the Run window if that port is in use.

From a terminal, run `npm run dev` from the project folder.

### Health checks on IIS

Enter each service's HTTP or HTTPS base URL in its environment settings. The Node.js service checks the saved endpoint using the configured health path. Private network hosts must resolve and be reachable from the IIS server.

For HTTPS targets signed by an internal certificate authority, set `NODE_EXTRA_CA_CERTS` in `service/TeamInfoService.xml` to a readable PEM file containing that CA and restart the `TeamInfo` Windows service. Skipped checks show a gray heart and are excluded from the health totals. A `404` hides the heart for frontend services and shows an error on API services.
