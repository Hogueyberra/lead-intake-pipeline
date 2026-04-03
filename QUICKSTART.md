# Quick Start Guide

Get the lead intake pipeline up and running in 10 minutes.

## What You Need

1. **Vercel Account** - Free at https://vercel.com
2. **Anthropic Claude API Key** - Get at https://console.anthropic.com
3. **GHL Account Credentials:**
   - Private API Token
   - Location ID
4. **A Secure API Key** - Generate a UUID (online or via `uuidgen`)

## Deploy in 5 Steps

### Step 1: Fork/Clone the Repository

```bash
# Clone the project (adjust URL to your repo)
git clone <your-repo-url> lead-intake-pipeline
cd lead-intake-pipeline
```

### Step 2: Deploy to Vercel via CLI

```bash
# Install Vercel CLI (if not already installed)
npm install -g vercel

# Deploy
vercel

# When prompted:
# - "Set up and deploy?" → y
# - "Which scope?" → Your account
# - "Link to existing project?" → n
# - "Project name?" → lead-intake-pipeline
# - "In which directory?" → ./
# - Production deployment? → y
```

### Step 3: Get Your Deployment URL

After deployment, Vercel will show:
```
✓ Production: https://lead-intake-pipeline-xyz.vercel.app
```

Save this URL.

### Step 4: Add Environment Variables to Vercel

1. Go to https://vercel.com/dashboard
2. Click your "lead-intake-pipeline" project
3. Click **Settings** → **Environment Variables**
4. Add each variable (use the values from your notes):

| Name | Value |
|------|-------|
| `ANTHROPIC_API_KEY` | sk-ant-... (from Anthropic console) |
| `GHL_PRIVATE_TOKEN` | pit-... (from GHL settings) |
| `GHL_LOCATION_ID` | Your GHL location ID |
| `INTAKE_API_KEY` | UUID you generated (e.g., 550e8400-e29b-41d4-a716-446655440000) |
| `DEBUG` | false |

5. Click **Save**

### Step 5: Redeploy & Test

```bash
# Redeploy to apply environment variables
vercel --prod

# Test the health endpoint (replace URL and API key)
curl https://your-deployment-url.vercel.app/api/health \
  -H "X-API-Key: your-intake-api-key"
```

Should return:
```json
{
  "status": "healthy",
  "timestamp": "2026-04-02T...",
  "environment": {
    "anthropicApiKey": true,
    "ghlPrivateToken": true,
    "ghlLocationId": true,
    "intakeApiKey": true
  }
}
```

**You're deployed!** ✓

## Test It

### Option 1: Direct API Call

```bash
curl -X POST https://your-deployment-url.vercel.app/api/parse-lead \
  -H "Content-Type: application/json" \
  -H "X-API-Key: your-intake-api-key" \
  -d '{
    "emailBody": "Hi Nick, I would like to refinance my home. My email is test@example.com and phone is 555-555-5555.",
    "from": "test@example.com",
    "subject": "Refi Inquiry"
  }'
```

Should return (201 Created):
```json
{
  "success": true,
  "contactId": "...",
  "extracted": {
    "firstName": "...",
    "lastName": "...",
    "email": "test@example.com",
    ...
  }
}
```

### Option 2: SendGrid Integration

1. In SendGrid dashboard: Settings → **Inbound Parse**
2. Create webhook endpoint:
   - URL: `https://your-deployment-url.vercel.app/api/parse-lead`
   - Post the raw message: ✓
   - Add custom header: `X-API-Key: your-intake-api-key`
3. Forward an email to SendGrid
4. Check GHL for new contact

### Option 3: Zapier/Make Integration

Create a new workflow:
1. **Trigger:** Email received (Gmail/Outlook)
2. **Action:** Webhooks → POST to:
   - URL: `https://your-deployment-url.vercel.app/api/parse-lead`
   - Headers: `X-API-Key: your-intake-api-key`
   - Body:
     ```json
     {
       "emailBody": "{{body}}",
       "from": "{{from}}",
       "subject": "{{subject}}"
     }
     ```

## Next Steps

### View Logs

```bash
# Real-time logs from your deployment
vercel logs lead-intake-pipeline --follow

# Or in Vercel dashboard: Deployments → Functions → parse-lead
```

### Customize Behavior

Edit `lib/ghl-client.js` to:
- Change pipeline IDs (for your GHL account)
- Modify tag assignments
- Add more custom fields

Edit `lib/extract-contact.js` to:
- Adjust Claude prompt for different data extraction
- Add new fields to extraction

### Monitor Usage

Vercel dashboard → Analytics:
- View API call counts
- Check error rates
- Monitor execution time

## Troubleshooting

### Getting 401 Unauthorized?

```bash
# Double-check API key in request
curl ... -H "X-API-Key: exactly-this-key-from-vercel"

# Verify it matches INTAKE_API_KEY in Vercel environment
```

### Getting 500 errors?

1. Enable debug logging:
   - Vercel dashboard → Environment Variables
   - Add/Change `DEBUG=true`
   - Redeploy: `vercel --prod`

2. Check logs:
   ```bash
   vercel logs lead-intake-pipeline
   ```

3. Check error messages in response

### Contact not appearing in GHL?

1. Verify contact was created (check API response for `contactId`)
2. Check GHL contact list (filter by "Email Intake")
3. Verify `GHL_LOCATION_ID` is correct
4. Check custom fields exist in GHL

## Next: Production Setup

Once working:

1. **Set up email forwarding:**
   - SendGrid inbound parse, or
   - Zapier/Make automation, or
   - Outlook rules

2. **Configure GHL:**
   - Create custom fields (optional)
   - Verify pipelines and stages exist
   - Test lead routing

3. **Monitor in production:**
   - Enable logging alerts
   - Set up GHL webhook for lead notifications
   - Track lead volume & conversion

## Need Help?

- See [README.md](./README.md) for full documentation
- Check [Troubleshooting](./README.md#troubleshooting) section
- Review Vercel function logs for errors

---

**Congratulations! Your lead intake pipeline is live.** 🎉
