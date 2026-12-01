# UMich CleanConnect

AI-native one-time cleaning service marketplace for the University of Michigan / Ann Arbor area. Built for the AIET x SpaceXSI Grokathon.

Connects students and locals who need post-party, tailgate, apartment, or move-out cleans with cleaners who set their own prices. Customers browse a card marketplace and filter by service type and price. Grok Bot orchestrates the workflows via webhooks.

## Two Interfaces

1. **Customer App** (`/` or `customer.html`): Card marketplace. Search by service and price range, open a cleaner profile to see the rates they set, and request that cleaner.
2. **Offer cleaning** (`/cleaner` or `cleaner.html`): Create a listing with your name, the area you cover, and a short description. Set a per-visit rate for each service with a slider. Edit that profile later, and accept requests that come in from it.

## Two Full Workflows (Grok Bot)

### Workflow 1: Customer books a cleaning
1. Customer filters the marketplace by service type and price, opens a cleaner profile, and requests that cleaner. The quoted price is the one on the cleaner's profile.
2. Backend creates an appointment and a job requested for that cleaner.
3. **Webhook fired** to Grok Bot with `event: new_booking_request`.
4. Grok Bot can triage (urgency, match cleaner), create/update job, or call back to `/api/bot/assign-cleaner`.

### Workflow 2: Cleaner takes a job
1. Cleaner sees open jobs on dashboard and clicks Accept.
2. Backend assigns cleaner, updates statuses to confirmed/assigned.
3. **Webhook fired** to Grok Bot with `event: job_accepted`.
4. Grok Bot notifies customer, confirms details, or handles follow-up.

## Setup & Run

```bash
cd /path/to/project
npm install
# Optional: set your Grok Bot webhook
export GROK_BOT_WEBHOOK="https://your-grok-bot-endpoint.example.com/webhook"
npm start
```

- Customer: http://localhost:3000/
- Cleaner: http://localhost:3000/cleaner
- Debug data: http://localhost:3000/api/debug

## Grok Bot Integration Tips

- Configure your Grok Bot routine or agent to receive the webhooks above.
- Bot can call back these endpoints:
  - `POST /api/bot/assign-cleaner` with `{ jobId, cleanerId }`
  - `POST /api/jobs/:id/status` with `{ status: "in-progress" | "completed" }`
- Use the job and appointment objects in the webhook payload for context.

## Data (In-Memory)

- Seeded with 8 sample cleaners. Each one lists their own per-service prices. There is no platform base price.
- Appointments and jobs stored in memory (resets on restart). Perfect for hackathon demo.
- Extend with a real DB (SQLite, Postgres, etc.) as needed.

## Next Steps for Team

- Styling / UI polish (current CSS is minimal and functional).
- Auth for real users/cleaners.
- Payments, ratings, messaging.
- More sophisticated matching in Grok Bot.
- Deploy (Vercel, Render, Railway, etc.).

Built with Express + vanilla HTML/JS for speed and clarity. All fresh code.
