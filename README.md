# GHL Lead Intake Pipeline

A serverless email-to-GHL lead intake system that automatically extracts contact and lead information from emails using Claude AI, then creates contacts and opportunities in GoHighLevel.

**Built for:** CMG Home Loans - Nick Hogue

## Architecture

```
Email Sources
    |
    v
[Email → Vercel Serverless Function]
    |
    +---> Claude API (Extract structured data)
    |
    +---> GHL API (Create contact + opportunity)
    |
    v
[Contact created with tags, notes, custom fields]
[Opportunity created in appropriate pipeline]
```

### Supported Email Sources

1. **Manual JSON POST** - Direct API calls with email body
2. **SendGrid Inbound Parse** - Webhook from SendGrid for auto-forwarding
3. **Custom integrations** - Zapier, Make.com, etc. (via JSON POST)

## Features

- **Claude AI Extraction** - Intelligently extracts name, email, phone, borrower type, timeline, and intent
- **Multi-source Detection** - Identifies referrals, BiggerPockets posts, realtor intros, direct inquiries
- **Borrower Type Classification** - Automatically categorizes leads (First-Time Buyer, Self-Employed, Investor, Refinance)
- **GHL Integration** - Creates contacts with appropriate tags and moves them to relevant pipelines
- **Pipeline Routing** - Routes leads to specialized pipelines based on borrower type:
  - Self-Employed → UnderwriteIQ Self-Employed
  - Investor → BiggerPockets
  - Others → Default UnderwriteIQ
- **Custom Fields** - Maps extracted data to GHL custom fields
- **Note Attachment** - Stores full email as contact note for reference
- **API Key Authentication** - Secure with X-API-Key header
- **CORS Enabled** - Works with frontend applications
- **Health Check Endpoint** - Monitor deployment status

## Deployment

### Prerequisites

- Node.js 18+ (Vercel provides this)
- Vercel account
- Anthropic Claude API key
- GoHighLevel (GHL) account with:
  - Private API token
  - Location ID
  - Custom field configuration (optional but recommended)

### Step 1: Clone/Setup Project

```bash
git clone <your-repo>
cd lead-intake-pipeline
npm install
```

### Step 2: Create `.env.local` (for local development)

Copy from `.env.example`:

```bash
cp .env.example .env.local
```

Fill in your credentials:

```
ANTHROPIC_API_KEY=sk-ant-...your-key-here...
GHL_PRIVATE_TOKEN=pit-...your-ghl-token...
GHL_LOCATION_ID=...your-location-id...
INTAKE_API_KEY=550e8400-e29b-41d4-a716-446655440000
DEBUG=false
```

Generate a secure `INTAKE_API_KEY`:
```bash
# macOS/Linux
uuidgen

# or online at https://www.uuidgenerator.net/
```

### Step 3: Deploy to Vercel

**Option A: Via CLI**
```bash
npm install -g vercel
vercel
# Follow prompts, authorize with Vercel account
```

**Option B: Via GitHub**
1. Push to GitHub repository
2. Connect Vercel to your GitHub repo: https://vercel.com/import
3. Select the project
4. Set environment variables in Vercel dashboard (Project Settings → Environment Variables)

### Step 4: Configure Environment Variables in Vercel

In your Vercel project dashboard:
1. Go to **Settings → Environment Variables**
2. Add each variable from `.env.example`:
   - `ANTHROPIC_API_KEY`
   - `GHL_PRIVATE_TOKEN`
   - `GHL_LOCATION_ID`
   - `INTAKE_API_KEY`
   - `DEBUG=false`

3. Click "Save"
4. Redeploy for changes to take effect

### Verify Deployment

```bash
curl https://your-vercel-deployment.vercel.app/api/health \
  -H "X-API-Key: your-intake-api-key"
```

Should return:
```json
{
  "status": "healthy",
  "timestamp": "2026-04-02T10:30:00.000Z",
  "environment": {
    "anthropicApiKey": true,
    "ghlPrivateToken": true,
    "ghlLocationId": true,
    "intakeApiKey": true
  }
}
```

## Usage

### Manual JSON POST

```bash
curl -X POST https://your-deployment.vercel.app/api/parse-lead \
  -H "Content-Type: application/json" \
  -H "X-API-Key: your-intake-api-key" \
  -d '{
    "emailBody": "Hi Nick, I am interested in refinancing my home. I have an existing loan and would like to lower my rate. Looking to close within 30 days. My email is john@example.com and phone is 555-123-4567.",
    "from": "john@example.com",
    "subject": "Refinance Inquiry"
  }'
```

Response (201 Created):
```json
{
  "success": true,
  "contactId": "ghl-contact-id-here",
  "extracted": {
    "firstName": "John",
    "lastName": "Smith",
    "email": "john@example.com",
    "phone": "5551234567",
    "leadSource": "Direct Inquiry",
    "borrowerType": "Refinance",
    "intent": "Wants to refinance primary residence to lower rate, targeting 30-day close",
    "timeline": "Ready Now"
  },
  "message": "Lead successfully processed and created in GHL"
}
```

### SendGrid Inbound Parse Webhook

1. **Set up SendGrid forwarding rule:**
   - In SendGrid: Settings → Inbound Parse
   - Create new endpoint: https://your-deployment.vercel.app/api/parse-lead
   - Forward all emails from `leads@yourdomain.com` to this endpoint
   - Set custom header: `X-API-Key: your-intake-api-key`

2. **Forward emails:**
   ```
   Subject: Referral - John Smith
   To: leads@yourdomain.com
   From: referrer@partner.com

   Hey Nick, meet John Smith. He's looking to purchase his first investment property...
   ```

SendGrid will POST the email to your endpoint with form data.

### Outlook Forwarding Rule

1. Open Outlook
2. Home → Rules → Manage Rules and Alerts
3. New Rule → "Apply rule on messages I receive"
4. Condition: "From [your forwarding address]" or specific senders
5. Action: "Forward it to" → Set to your custom webhook endpoint (create a dummy email)
6. Alternative: Use Zapier to forward emails via HTTP POST

### Zapier/Make.com Integration

**Zapier Example:**
1. Trigger: "New email received" (Outlook/Gmail)
2. Action: "Webhooks by Zapier" → POST
   - URL: `https://your-deployment.vercel.app/api/parse-lead`
   - Method: POST
   - Headers:
     ```
     X-API-Key: your-intake-api-key
     Content-Type: application/json
     ```
   - Body:
     ```json
     {
       "emailBody": "{{body.plain}}",
       "from": "{{from}}",
       "subject": "{{subject}}"
     }
     ```

## API Endpoints

### POST /api/parse-lead
**Extract and create lead from email**

**Headers:**
- `Content-Type: application/json` (for JSON bodies)
- `X-API-Key: your-intake-api-key` (required)

**Request Body (JSON format):**
```json
{
  "emailBody": "Full email text here",
  "from": "sender@example.com",
  "subject": "Email subject line"
}
```

**Request Body (SendGrid format - multipart/form-data):**
```
text=Full email text here
from=sender@example.com
subject=Email subject line
```

**Responses:**
- `201 Created` - Successfully processed
- `400 Bad Request` - Missing required fields
- `401 Unauthorized` - Invalid API key
- `405 Method Not Allowed` - Wrong HTTP method
- `500 Internal Server Error` - Processing error

### GET /api/health
**Check deployment health and configuration**

**Headers:**
- `X-API-Key: your-intake-api-key` (optional for health check)

**Response:**
```json
{
  "status": "healthy",
  "timestamp": "2026-04-02T10:30:00.000Z",
  "environment": {
    "anthropicApiKey": true,
    "ghlPrivateToken": true,
    "ghlLocationId": true,
    "intakeApiKey": true
  }
}
```

## Development

### Local Setup

```bash
npm install
npm run dev
```

Starts local Vercel development server at `http://localhost:3000`

### Testing Locally

```bash
# In one terminal
npm run dev

# In another terminal
curl -X POST http://localhost:3000/api/parse-lead \
  -H "Content-Type: application/json" \
  -H "X-API-Key: your-intake-api-key" \
  -d '{
    "emailBody": "Hi, I am interested in getting a mortgage. First time buyer looking to purchase soon.",
    "from": "prospect@example.com",
    "subject": "Mortgage Inquiry"
  }'
```

### Environment Variables for Development

Create `.env.local`:
```bash
ANTHROPIC_API_KEY=sk-ant-xxx
GHL_PRIVATE_TOKEN=pit-xxx
GHL_LOCATION_ID=xxx
INTAKE_API_KEY=550e8400-e29b-41d4-a716-446655440000
DEBUG=true
```

Set `DEBUG=true` for verbose logging during development.

## GHL Configuration

### Custom Fields (Recommended)

For optimal data mapping, create these custom fields in GHL:

1. **Lead Source** (Text) - Used for lead origin
2. **Lead Funnel Source** (Select) - Set to "Email Intake"
3. **Timeline** (Select) - Values: "Ready Now", "Within 3 Months", "3-6 Months", "Exploring", "Unknown"
4. **First-Time Buyer** (Select) - Values: "Yes", "No", "Unknown"
5. **Borrower Notes** (Text) - Auto-populated with extracted notes

### Pipelines

Verify these pipelines exist in your GHL account (or update IDs in `lib/ghl-client.js`):

| Borrower Type | Pipeline | Stage |
|---|---|---|
| Self-Employed | UnderwriteIQ Self-Employed (kh1blyFNKbVKlsGm5nOf) | New Lead (288799f5-4bc7-46aa-8b09-1644b3cca5b5) |
| Investor | Bigger Pockets (yJrRpGqzpTUSHXU9CMRT) | New Lead (8236fc13-1260-44a7-8a59-99c22f0cc706) |
| Others | Default UnderwriteIQ | New Lead |

**To find your pipeline IDs:**
1. Log into GHL
2. Go to CRM → Opportunities
3. View pipeline settings
4. IDs are in the URL: `https://app.gohighlevel.com/...&pipeline={PIPELINE_ID}`

Update `lib/ghl-client.js` with your actual IDs.

### Tags

Contacts are automatically tagged based on borrower type:

- All leads: `lead`
- First-Time Buyer: `lead`, `first-time-buyer`, `fthb-funnel-lead`
- Self-Employed: `lead`, `self-employed`, `self-employed-funnel-lead`
- Investor: `lead`, `investor-lead`, `investor-funnel-lead`
- Refinance: `lead`
- Referrals (any type): `referral` (added in addition to type tags)

## Troubleshooting

### "Invalid API Key" Error

```
401 Unauthorized: Invalid or missing X-API-Key header
```

**Solution:**
- Verify `X-API-Key` header matches `INTAKE_API_KEY` in Vercel environment
- Ensure header is being sent with the request
- Check for typos in the API key

### "Failed to extract lead data"

```
500: Failed to extract lead data: Claude did not return valid JSON
```

**Solutions:**
- Check `ANTHROPIC_API_KEY` is valid in Vercel environment
- Verify Claude API key has access to claude-3-5-sonnet model
- Check API usage quota: https://console.anthropic.com/account/usage

### "Failed to create contact in GHL"

```
500: Failed to create contact in GHL: GHL API request failed
```

**Solutions:**
- Verify `GHL_PRIVATE_TOKEN` is correct in Vercel environment
- Check `GHL_LOCATION_ID` matches your GHL location
- Ensure custom fields exist in GHL (if using custom field mapping)
- Check GHL API status: https://status.leadconnectorhq.com/

### "INTAKE_API_KEY environment variable is not set"

**Solution:**
- Add `INTAKE_API_KEY` to Vercel environment variables
- Redeploy after adding environment variable

### Lead not appearing in GHL

**Check:**
1. Contact API response shows `contactId` (means contact was created)
2. Email address is valid (GHL may reject invalid emails)
3. Check GHL contacts list - filter by "Lead Funnel Source = Email Intake"
4. Verify GHL custom fields are created (if using custom field mapping)

**Debug:**
- Set `DEBUG=true` in environment variables
- Check Vercel function logs: Vercel dashboard → Functions → parse-lead

## File Structure

```
lead-intake-pipeline/
├── api/
│   ├── parse-lead.js      # Main serverless function (POST endpoint)
│   └── health.js          # Health check endpoint (GET)
├── lib/
│   ├── extract-contact.js # Claude API integration for data extraction
│   └── ghl-client.js      # GHL API client for contact creation
├── package.json           # Node.js dependencies
├── vercel.json           # Vercel deployment config
├── .env.example          # Example environment variables
└── README.md             # This file
```

## Performance & Limits

- **Function timeout:** 30 seconds (set in vercel.json)
- **Memory:** 1024 MB per function
- **Claude API rate limits:** Check Anthropic dashboard
- **GHL API rate limits:** 50 requests/min per API token

## Security Considerations

1. **API Key:** Store `INTAKE_API_KEY` securely, never commit to Git
2. **Environment Variables:** Use Vercel dashboard for all secrets
3. **HTTPS Only:** Vercel provides HTTPS by default
4. **Request Validation:** All inputs validated before processing
5. **Constant-time Comparison:** API key checked using constant-time to prevent timing attacks
6. **No Email Logging:** Raw emails not logged unless `DEBUG=true`

## Monitoring & Logging

### Enable Debug Logging

Set `DEBUG=true` in Vercel environment:
1. Vercel dashboard → Project Settings → Environment Variables
2. Add `DEBUG=true`
3. Redeploy
4. Check function logs for detailed output

### View Logs

1. Vercel dashboard → Deployments → Select latest
2. Click "Function Logs" tab
3. Filter by date/time

### Monitor in Production

Use Vercel Analytics:
- **Invocations:** Number of API calls
- **Duration:** Function execution time
- **Errors:** Failed requests
- **CPU/Memory:** Resource usage

## Cost Estimation

**Monthly costs (assuming 100 leads/day):**

| Service | Monthly | Notes |
|---|---|---|
| Vercel | $0-20 | Free tier includes generous limits |
| Anthropic (Claude) | ~$10-30 | ~$0.003 per lead extraction |
| GHL API | Included | Most GHL plans include API |
| **Total** | **$10-50** | Varies by volume & plan |

## Support & Issues

For issues:
1. Check [Troubleshooting](#troubleshooting) section
2. Enable `DEBUG=true` and check logs
3. Review API response error messages
4. Verify all environment variables are set
5. Test health endpoint: `/api/health`

## License

MIT

## Author

CMG Home Loans - Nick Hogue

---

**Last Updated:** 2026-04-02
