BugSnap viewer page + API (Neon database).

1. Create a Neon project (https://neon.tech) and copy its connection string.
2. Deploy THIS WHOLE FOLDER to Netlify (it holds the viewer and the API function in netlify/functions).
   Git or the Netlify CLI ("netlify deploy --prod") are the most reliable way to deploy functions.
3. In Netlify > Site configuration > Environment variables add:
     DATABASE_URL = your Neon connection string
     BUGSNAP_KEY  = a long random secret (e.g. run:  openssl rand -hex 32)
   then redeploy so the function sees them.
4. In BugSnap > Settings:
     API address         = https://YOUR-SITE.netlify.app/api
     API key             = the same BUGSNAP_KEY
     Viewer page address = https://YOUR-SITE.netlify.app
   Click "Save & test connection". The "reports" table is created automatically.
5. Pick where videos/screenshots are stored (Google Drive or OneDrive) and follow the short steps
   shown on that Settings page, then click Connect.

Notes
- The extension ID is fixed (elbclbblgpmnablilohnafdglpkinakh), so the redirect URIs you register with
  Google/Microsoft stay valid even if you move the unpacked extension folder.
- Google Drive videos play through Drive's embedded player; Drive may need a few minutes to process a new video.
- neon-setup.sql is optional: the API creates the table itself.

Send to AI agent (report page)
- The report page has a "Send to <agent>" button with a dropdown: Claude (Web), Claude Code (CLI), ChatGPT (App), Cursor (App), Copy prompt.
- It builds a prompt (title, description, steps, BugSnap link, screenshot/video link, browser/OS, other details), copies it to the
  clipboard, then opens the agent. If the agent does not open, just paste the copied prompt.
- Claude Code: the link handler registers the first time you send a prompt in an interactive "claude" session.
  Use "Set Claude Code project folder..." so it opens in your repo.
- Your last choice is remembered in the browser.
