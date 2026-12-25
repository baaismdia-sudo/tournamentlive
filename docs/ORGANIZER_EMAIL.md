# Organizer email delivery
The database automatically queues messages on rental-request and subscription status changes. No messages were sent during setup. Delivery is disabled initially.

Connect the actual Gmail account using a Google Cloud OAuth client with the Gmail API enabled and a refresh token authorized for the Gmail send scope. Set the following **server-side Supabase Edge Function secrets** (never VITE variables, source code, or chat):
- SCORIO_GMAIL_ACCOUNT (the Gmail address that actually authorizes the send)
- SCORIO_GMAIL_CLIENT_ID
- SCORIO_GMAIL_CLIENT_SECRET
- SCORIO_GMAIL_REFRESH_TOKEN
- SCORIO_EMAIL_DISPATCH_SECRET (at least 32 random characters)

The worker rejects mismatched From addresses, so changing the sender in Super Admin also requires authorizing the corresponding Gmail account. Secrets remain server-side. Once the credentials are configured, set up a scheduled POST to the deployed dispatch-organizer-emails function URL with header x-scorio-dispatch-secret, using Supabase Cron and Vault (pg_net + pg_cron), or a secure scheduler. Do not put the secret in the cron's visible command; read it from Vault. Enable delivery in Super Admin → Organizer Emails only after testing an authorized sender and confirming queued recipients. The queue is not an assertion of delivery. Sent, failed and sending states are visible; an uncertain sending state must be reviewed before resending.

The migration schedules a dormant five-minute dispatch. In Supabase Vault, create a secret named scorio_email_dispatch_secret containing the same random value as the Edge Function's SCORIO_EMAIL_DISPATCH_SECRET. Once OAuth secrets are set, review queued messages before enabling the setting. Never publish the Vault or Edge secrets. The server worker rejects invalid credentials and leaves pending jobs intact.
