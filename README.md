# CardLink - QR card digital profile

Stack: HTML/CSS/JS, QRCode.js, HTML5-QRCode, Node.js (Vercel functions), Supabase (database + image storage).

## Setup
1. supabase.com > New project. Open SQL Editor, paste `schema.sql`, Run.
2. Supabase > Project Settings > API: copy the Project URL and the `service_role` key (keep it secret, never put it in the frontend).
3. Push this folder to GitHub.
4. vercel.com > Add New > Project > import the repo. Before deploying, add Environment Variables:
   - `SUPABASE_URL` = your Project URL
   - `SUPABASE_SERVICE_KEY` = your service_role key
5. Deploy. Open the Vercel link on your phone (HTTPS is required for the camera).

## Use
Create my card > fill details (or tap "Fill sample details") > Save > Download QR card > Scan a card.
