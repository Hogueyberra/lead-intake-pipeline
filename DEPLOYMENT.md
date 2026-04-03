# Deployment Checklist

Complete pre-deployment and post-deployment verification steps.

## Pre-Deployment Checklist

### Gather Required Information

- [ ] Anthropic Claude API Key
  - Get at: https://console.anthropic.com/account/api-keys
  - Format: `sk-ant-...`

- [ ] GHL Private Token
  - Get in GHL: Settings → Developer Tools → API Keys
  - Format: `pit-...`
  - Permissions: Contact Create, Contact Update, Opportunity Create

- [ ] GHL Location ID
  - Get in GHL: Settings → Location
  - Format: alphanumeric string

- [ ] Secure API Key
  - Generate: `uuidgen` (macOS) or https://www.uuidgenerator.net/
  - Format: `550e8400-e29b-41d4-a716-446655440000`
  - Store safely (password manager recommended)

- [ ] Vercel Account
  - Create free at: https://vercel.com
  - GitHub account recommended for automatic deployments

### Verify GHL Account Setup

- [ ] GHL Account is active and accessible
- [ ] Location selected and confirmed
- [ ] API token has been created
- [ ] Verify custom fields exist (optional):
  - [ ] "Lead Source"
  - [ ] "Lead Funnel Source"
  - [ ] "Timeline"
  - [ ] "First-Time Buyer"
- [ ] Verify pipelines exist:
  - [ ] UnderwriteIQ Self-Employed (if using self-employed routing)
  - [ ] Bigger Pockets (if using investor routing)
  - [ ] Default UnderwriteIQ or your primary pipeline
- [ ] Note pipeline IDs for later verification

### Verify Anthropic Account

- [ ] Claude API key is valid
- [ ] API is enabled for your account
- [ ] Sufficient credits/quota available
- [ ] Model access for `claude-3-5-sonnet-20241022`

### Prepare Code Repository

- [ ] Code cloned or downloaded
- [ ] `.env.example` reviewed
- [ ] All source files present:
  - [ ] `api/parse-lead.js`
  - [ ] `api/health.js`
  - [ ] `lib/extract-contact.js`
  - [ ] `lib/ghl-client.js`
  - [ ] `package.json`
  - [ ] `vercel.json`
- [ ] No secrets in git history
- [ ] `.gitignore` includes `.env*`

---

## Deployment Steps

### Step 1: Deploy to Vercel

**Option A: Via Vercel CLI**
```bash
npm install -g vercel
cd lead-intake-pipeline
vercel login  # Sign in with your account
vercel --prod
```

- [ ] Deployment successful
- [ ] Vercel URL provided: `https://...vercel.app`
- [ ] Copy URL for Step 2

**Option B: Via GitHub**
- [ ] Repository pushed to GitHub
- [ ] https://vercel.com/import connected
- [ ] Select repository and branch
- [ ] Deployment initiated
- [ ] Copy deployment URL

### Step 2: Add Environment Variables to Vercel

1. Go to https://vercel.com/dashboard
2. Click project "lead-intake-pipeline"
3. Click **Settings** → **Environment Variables**
4. Add variables:

- [ ] `ANTHROPIC_API_KEY` = `sk-ant-...`
- [ ] `GHL_PRIVATE_TOKEN` = `pit-...`
- [ ] `GHL_LOCATION_ID` = `...`
- [ ] `INTAKE_API_KEY` = `550e8400-...`
- [ ] `DEBUG` = `false`

5. Each variable checked and saved

### Step 3: Redeploy with Environment Variables

```bash
vercel --prod  # Rerun deployment to apply env vars
```

- [ ] Redeployment successful
- [ ] Environment variables are now in effect

---

## Post-Deployment Verification

### Health Check

```bash
curl -X GET https://your-deployment.vercel.app/api/health \
  -H "X-API-Key: your-intake-api-key"
```

- [ ] Returns 200 OK
- [ ] Status: "healthy"
- [ ] All environment checks: true

### Test with Sample Email (Direct JSON)

```bash
curl -X POST https://your-deployment.vercel.app/api/parse-lead \
  -H "Content-Type: application/json" \
  -H "X-API-Key: your-intake-api-key" \
  -d '{
    "emailBody": "Hi, I would like to refinance my home.",
    "from": "test@example.com",
    "subject": "Refi Test"
  }'
```

- [ ] Returns 201 Created
- [ ] Response includes `contactId`
- [ ] Response includes extracted data
- [ ] No error messages

### Verify Contact in GHL

1. Log into your GHL account
2. Go to CRM → Contacts
3. Search for the test contact (by email: test@example.com)

- [ ] Contact appears in list
- [ ] Contact has correct name (if extracted)
- [ ] Contact has email address
- [ ] Contact has tags: ["lead"]
- [ ] Custom field "Lead Funnel Source" = "Email Intake"
- [ ] Notes section contains email and extraction summary

### Check Opportunity Creation

1. In GHL, go to Opportunities
2. Filter or search for your test contact

- [ ] Opportunity created (if using proper pipeline IDs)
- [ ] Opportunity in correct pipeline
- [ ] Opportunity in correct stage (New Lead)
- [ ] Opportunity title includes contact name and borrower type

### Verify Logging

```bash
vercel logs lead-intake-pipeline
```

- [ ] Function logs accessible
- [ ] No error messages in logs
- [ ] Request timestamps visible

### Test Error Handling

**Missing API Key:**
```bash
curl https://your-deployment.vercel.app/api/parse-lead \
  -H "Content-Type: application/json" \
  -d '{"emailBody": "test"}'
```
- [ ] Returns 401 Unauthorized

**Invalid API Key:**
```bash
curl https://your-deployment.vercel.app/api/parse-lead \
  -H "X-API-Key: wrong-key" \
  -H "Content-Type: application/json" \
  -d '{"emailBody": "test"}'
```
- [ ] Returns 401 Unauthorized

**Missing Email Body:**
```bash
curl https://your-deployment.vercel.app/api/parse-lead \
  -H "X-API-Key: your-key" \
  -H "Content-Type: application/json" \
  -d '{"from": "test@example.com"}'
```
- [ ] Returns 400 Bad Request
- [ ] Error message about missing emailBody

**Wrong HTTP Method:**
```bash
curl -X PUT https://your-deployment.vercel.app/api/parse-lead \
  -H "X-API-Key: your-key" \
  -H "Content-Type: application/json" \
  -d '{"emailBody": "test"}'
```
- [ ] Returns 405 Method Not Allowed

### Test Different Lead Types

Test at least these scenarios:

**Refinance Lead:**
- [ ] Properly classified as "Refinance"
- [ ] Timeline extracted correctly

**First-Time Buyer:**
- [ ] Properly classified as "First-Time Buyer"
- [ ] Tags include "fthb-funnel-lead"

**Self-Employed:**
- [ ] Properly classified as "Self-Employed"
- [ ] Tags include "self-employed-funnel-lead"
- [ ] Routed to correct pipeline (if using proper ID)

**Investor:**
- [ ] Properly classified as "Investor"
- [ ] Tags include "investor-lead"
- [ ] Routed to correct pipeline (if using proper ID)

**Referral:**
- [ ] Lead source identifies referrer
- [ ] "referral" tag applied

---

## Production Setup

### Configure Email Forwarding

Choose one or more:

**SendGrid Inbound Parse:**
- [ ] SendGrid account set up
- [ ] Inbound Parse webhook created:
  - URL: `https://your-deployment.vercel.app/api/parse-lead`
  - Custom header: `X-API-Key: your-intake-api-key`
- [ ] Test email forwarded and processed
- [ ] Contact created in GHL

**Zapier/Make.com:**
- [ ] Zap/workflow created
- [ ] Trigger: Email received in Gmail/Outlook
- [ ] Action: POST to parse-lead endpoint
- [ ] Headers configured with API key
- [ ] Body maps email fields correctly
- [ ] Test email sent and processed
- [ ] Contact created in GHL

**Outlook Rules:**
- [ ] Outlook rule created
- [ ] Condition: Emails from key senders/subjects
- [ ] Action: Forward to integration (Zapier/SendGrid)

### Set Up Monitoring

**Vercel Monitoring:**
- [ ] Vercel dashboard bookmarked
- [ ] Deployments page accessible
- [ ] Logs page working
- [ ] Analytics visible (if enabled)

**Email Alerts (Optional):**
- [ ] Set up Vercel deployment alerts
- [ ] Receive notifications on failures
- [ ] Monitor error rate

**Logging:**
- [ ] `DEBUG=false` in production (to save logs space)
- [ ] Can enable `DEBUG=true` for troubleshooting

### Document Configuration

- [ ] GHL custom fields documented (if created)
- [ ] Pipeline IDs recorded:
  - Self-Employed: _______
  - Investor: _______
  - Default: _______
- [ ] Lead source values documented
- [ ] Tag scheme documented
- [ ] Integration endpoints documented

---

## Security Verification

- [ ] INTAKE_API_KEY is stored securely (not in code)
- [ ] ANTHROPIC_API_KEY is stored in Vercel only
- [ ] GHL_PRIVATE_TOKEN is stored in Vercel only
- [ ] `.env.local` file not committed to git
- [ ] `.gitignore` includes `.env*`
- [ ] No secrets in git history (run `git log --all --full-history -- .env`)
- [ ] HTTPS is used for all API calls (Vercel enforces this)
- [ ] API key validation working (test with wrong key)

---

## Performance Baseline

Run baseline tests to establish normal behavior:

```bash
# Run 10 test requests and measure response time
for i in {1..10}; do
  time curl -X POST https://your-deployment.vercel.app/api/parse-lead \
    -H "Content-Type: application/json" \
    -H "X-API-Key: your-key" \
    -d '{"emailBody":"Test","from":"test@example.com"}'
done
```

- [ ] Average response time: ____ ms
- [ ] P99 response time: ____ ms
- [ ] No timeouts (30 second max)
- [ ] Consistent performance

---

## Post-Deployment Monitoring

### Daily (Week 1)

- [ ] Check function logs for errors
- [ ] Verify leads are being created in GHL
- [ ] Monitor response times
- [ ] Check for any authentication issues

### Weekly

- [ ] Review API usage and costs
- [ ] Check error rate (should be < 1%)
- [ ] Verify lead classification accuracy
- [ ] Review extracted data quality
- [ ] Check GHL contact creation success rate

### Monthly

- [ ] Review pipeline metrics
- [ ] Check lead conversion rates by source
- [ ] Optimize Claude extraction prompt if needed
- [ ] Update pipeline IDs if organization changes
- [ ] Review and archive old leads

---

## Troubleshooting Checklist

If issues occur:

### Deployment Failed

- [ ] Check Vercel build logs
- [ ] Verify `vercel.json` is valid JSON
- [ ] Verify `package.json` is valid JSON
- [ ] Check Node version compatibility (18+)
- [ ] Ensure all files are present

### Environment Variables Not Applied

- [ ] Verify variables set in Vercel dashboard (not in `.env` file)
- [ ] Redeploy after adding variables (`vercel --prod`)
- [ ] Check variable names match exactly (case-sensitive)
- [ ] Wait 30-60 seconds after deploy

### API Key Not Working

- [ ] Verify API key in request header
- [ ] Check header name is exactly `X-API-Key` (case-sensitive)
- [ ] Verify key matches `INTAKE_API_KEY` in Vercel
- [ ] Generate new key if lost: `uuidgen`
- [ ] Update in Vercel environment variables

### Contacts Not Creating in GHL

- [ ] Check GHL_PRIVATE_TOKEN is valid
- [ ] Verify GHL_LOCATION_ID is correct
- [ ] Check GHL account has available contact slots
- [ ] Review Vercel function logs for GHL API errors
- [ ] Test API key in GHL dashboard

### Claude Extraction Failing

- [ ] Verify ANTHROPIC_API_KEY is valid
- [ ] Check Anthropic API quota/billing
- [ ] Verify model `claude-3-5-sonnet-20241022` is available
- [ ] Review Vercel logs for Claude API errors
- [ ] Try with simpler test email

### High Error Rate

- [ ] Enable `DEBUG=true` for verbose logging
- [ ] Check Vercel function logs
- [ ] Review recent code changes
- [ ] Check API quota usage
- [ ] Verify all environment variables are set

---

## Sign-Off

- [ ] All pre-deployment checks completed
- [ ] All deployment steps completed
- [ ] All post-deployment verification passed
- [ ] Production email forwarding set up
- [ ] Monitoring configured
- [ ] Team trained on system
- [ ] Documentation reviewed and archived

**Deployment Date:** _______________

**Deployed By:** _______________

**Vercel Project URL:** https://_______________

**API Endpoint:** https://_______________/api/parse-lead

**Health Check:** https://_______________/api/health

**Emergency Contact:** _______________

---

**Congratulations! Your lead intake pipeline is ready for production.** 🚀
