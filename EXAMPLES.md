# API Usage Examples

Complete curl examples for testing the lead intake pipeline.

## Setup

```bash
# Set these in your shell for easy copy-paste
export DEPLOYMENT_URL="https://your-deployment.vercel.app"
export API_KEY="your-intake-api-key-here"
```

## Health Check

**Verify the deployment is healthy:**

```bash
curl -X GET "$DEPLOYMENT_URL/api/health" \
  -H "X-API-Key: $API_KEY"
```

**Response (200 OK):**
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

---

## Example 1: Simple Refinance Inquiry

Direct inquiry about refinancing.

```bash
curl -X POST "$DEPLOYMENT_URL/api/parse-lead" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $API_KEY" \
  -d '{
    "emailBody": "Hi Nick, I am interested in refinancing my home. I have an existing 30-year mortgage at 6.5% and would like to lower my rate. I have good credit and equity in the home. I am ready to move forward immediately. My contact information is below. Thank you, John Smith",
    "from": "john@example.com",
    "subject": "Mortgage Refinance Inquiry"
  }'
```

**Expected Response (201 Created):**
```json
{
  "success": true,
  "contactId": "ghl-contact-xyz",
  "extracted": {
    "firstName": "John",
    "lastName": "Smith",
    "email": "john@example.com",
    "phone": null,
    "leadSource": "Direct Inquiry",
    "borrowerType": "Refinance",
    "intent": "Wants to refinance existing 30-year mortgage to lower rate from 6.5%",
    "timeline": "Ready Now",
    "notes": "Has good credit and equity in the home"
  },
  "message": "Lead successfully processed and created in GHL"
}
```

---

## Example 2: Referral Partner Introduction

A partner introducing a buyer.

```bash
curl -X POST "$DEPLOYMENT_URL/api/parse-lead" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $API_KEY" \
  -d '{
    "emailBody": "Hey Nick, I want to introduce you to Sarah Johnson. She and her husband are looking to purchase their first investment property in the next 60 days. They are interested in a residential rental with good cash flow potential. Sarah is very organized and has been saving for this for 2 years. Both have W-2 income.\n\nEmail: sarah.johnson@email.com\nPhone: 555-123-4567\n\nThanks!",
    "from": "partner@realtorcompany.com",
    "subject": "New Client Referral - Sarah Johnson"
  }'
```

**Expected Response:**
```json
{
  "success": true,
  "contactId": "ghl-contact-abc",
  "extracted": {
    "firstName": "Sarah",
    "lastName": "Johnson",
    "email": "sarah.johnson@email.com",
    "phone": "5551234567",
    "leadSource": "Referral - Partner Name",
    "borrowerType": "Investor",
    "intent": "Looking to purchase first investment property for residential rental with focus on cash flow",
    "timeline": "Within 3 Months",
    "notes": "Has been saving for 2 years, married couple with W-2 income, both seem serious about the process"
  },
  "message": "Lead successfully processed and created in GHL"
}
```

---

## Example 3: First-Time Home Buyer

First-time buyer inquiry.

```bash
curl -X POST "$DEPLOYMENT_URL/api/parse-lead" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $API_KEY" \
  -d '{
    "emailBody": "Hi, I am a first-time home buyer and I am looking to purchase a home in the next 3-4 months. I have saved a down payment and have a stable job. I am not sure about the process and would like guidance. I can be reached at 555-987-6543 or reply to this email. Thanks, Mike",
    "from": "mike.prospecting@gmail.com",
    "subject": "First Time Home Buyer Question"
  }'
```

**Expected Response:**
```json
{
  "success": true,
  "contactId": "ghl-contact-def",
  "extracted": {
    "firstName": "Mike",
    "lastName": null,
    "email": "mike.prospecting@gmail.com",
    "phone": "5559876543",
    "leadSource": "Direct Inquiry",
    "borrowerType": "First-Time Buyer",
    "intent": "First-time buyer seeking guidance on home purchase process with saved down payment",
    "timeline": "3-6 Months",
    "notes": "Has stable job and down payment saved. Seeking education on the process."
  },
  "message": "Lead successfully processed and created in GHL"
}
```

---

## Example 4: Self-Employed Applicant

Self-employed borrower inquiry.

```bash
curl -X POST "$DEPLOYMENT_URL/api/parse-lead" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $API_KEY" \
  -d '{
    "emailBody": "Hello, I am a self-employed consultant with 1099 income and I am looking to purchase a home. I know self-employed borrowers face extra scrutiny with documentation. I have 2 years of tax returns and excellent credit (780). I am ready to close within 2 months if we can find the right property. Contact me at (555) 456-7890 or anna@consulting.biz. Thanks, Anna Martinez",
    "from": "anna@consulting.biz",
    "subject": "Self-Employed Home Purchase"
  }'
```

**Expected Response:**
```json
{
  "success": true,
  "contactId": "ghl-contact-ghi",
  "extracted": {
    "firstName": "Anna",
    "lastName": "Martinez",
    "email": "anna@consulting.biz",
    "phone": "5554567890",
    "leadSource": "Direct Inquiry",
    "borrowerType": "Self-Employed",
    "intent": "Self-employed consultant (1099 income) seeking home purchase with existing 2 years tax returns and excellent credit",
    "timeline": "Within 3 Months",
    "notes": "Credit score 780, has 2 years of tax returns ready, aware of self-employed documentation requirements, motivated timeline"
  },
  "message": "Lead successfully processed and created in GHL"
}
```

---

## Example 5: BiggerPockets Forum Post Response

Lead from BiggerPockets forum.

```bash
curl -X POST "$DEPLOYMENT_URL/api/parse-lead" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $API_KEY" \
  -d '{
    "emailBody": "Hi there! I saw your post on BiggerPockets about investment property financing. I am looking to build a portfolio of rental properties and currently have 2 properties with positive cash flow. I am looking to purchase 2-3 more properties over the next 6 months. My portfolio has strong fundamentals and I have been successful so far. Interested in discussing options. Contact: robert.investor@email.com or 555-321-0987",
    "from": "forum-notification@biggerpockets.com",
    "subject": "RE: Investment Property Financing - Response to Your Post"
  }'
```

**Expected Response:**
```json
{
  "success": true,
  "contactId": "ghl-contact-jkl",
  "extracted": {
    "firstName": "Robert",
    "lastName": null,
    "email": "robert.investor@email.com",
    "phone": "5553210987",
    "leadSource": "BiggerPockets",
    "borrowerType": "Investor",
    "intent": "Investor looking to expand rental property portfolio from 2 to 5 properties with positive cash flow",
    "timeline": "3-6 Months",
    "notes": "Experienced investor with 2 existing properties with positive cash flow, strong portfolio fundamentals, motivated to expand"
  },
  "message": "Lead successfully processed and created in GHL"
}
```

---

## Example 6: Minimal/Short Email

Short email with limited information.

```bash
curl -X POST "$DEPLOYMENT_URL/api/parse-lead" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $API_KEY" \
  -d '{
    "emailBody": "Hi, interested in a refi. How much can you save me?",
    "from": "inquirer@domain.com",
    "subject": "Refinance"
  }'
```

**Expected Response:**
```json
{
  "success": true,
  "contactId": "ghl-contact-mno",
  "extracted": {
    "firstName": null,
    "lastName": null,
    "email": "inquirer@domain.com",
    "phone": null,
    "leadSource": "Direct Inquiry",
    "borrowerType": "Refinance",
    "intent": "Looking for refinance with interest in rate savings",
    "timeline": "Unknown",
    "notes": "Minimal information provided, needs follow-up"
  },
  "message": "Lead successfully processed and created in GHL"
}
```

---

## Example 7: Realtor Introduction

Realtor introducing a buyer client.

```bash
curl -X POST "$DEPLOYMENT_URL/api/parse-lead" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $API_KEY" \
  -d '{
    "emailBody": "Hi Nick,\n\nI have a qualified buyer ready to make an offer on a property in your area. They are pre-approved but need to update their financing structure. Details:\n\nBuyer: Jennifer & David Chen\nBuyer Email: jennifer.chen@email.com\nBuyer Phone: (555) 234-5678\nProperty: $450k single family home\nTimeline: Need financing approval within 7 days\n\nThey are serious buyers and the property needs work. Let me know your availability for a call.\n\nBest,\nTom Williams\nRealty One Group",
    "from": "tom@realtyonegroup.com",
    "subject": "Buyer Pre-Approval Request - 450k Purchase"
  }'
```

**Expected Response:**
```json
{
  "success": true,
  "contactId": "ghl-contact-pqr",
  "extracted": {
    "firstName": "Jennifer",
    "lastName": "Chen",
    "email": "jennifer.chen@email.com",
    "phone": "5552345678",
    "leadSource": "Realtor Referral",
    "borrowerType": "Unknown",
    "intent": "Qualified buyers with approved offer needing to update financing structure for $450k property purchase",
    "timeline": "Ready Now",
    "notes": "Pre-approved, buying property that needs work, urgent 7-day timeline for financing approval, spouse David Chen also involved"
  },
  "message": "Lead successfully processed and created in GHL"
}
```

---

## Example 8: Error - Missing Email Body

Demonstrates error handling.

```bash
curl -X POST "$DEPLOYMENT_URL/api/parse-lead" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $API_KEY" \
  -d '{
    "from": "test@example.com"
  }'
```

**Response (400 Bad Request):**
```json
{
  "error": "Email body is required. Please provide emailBody or text field."
}
```

---

## Example 9: Error - Invalid API Key

```bash
curl -X POST "$DEPLOYMENT_URL/api/parse-lead" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: wrong-api-key" \
  -d '{
    "emailBody": "Test email",
    "from": "test@example.com"
  }'
```

**Response (401 Unauthorized):**
```json
{
  "error": "Unauthorized. Invalid or missing X-API-Key header."
}
```

---

## Example 10: Multipart Form (SendGrid Format)

How SendGrid Inbound Parse webhook sends data.

```bash
curl -X POST "$DEPLOYMENT_URL/api/parse-lead" \
  -H "X-API-Key: $API_KEY" \
  -F "text=Hi Nick, I would like to refinance my home." \
  -F "from=john@example.com" \
  -F "subject=Refinance Inquiry"
```

---

## Batch Testing Script

Test multiple leads at once:

```bash
#!/bin/bash

DEPLOYMENT_URL="https://your-deployment.vercel.app"
API_KEY="your-api-key"

# Array of test emails
declare -a emails=(
  '{"emailBody":"Hi, refinance inquiry","from":"test1@example.com","subject":"Refi"}'
  '{"emailBody":"First time buyer looking for home","from":"test2@example.com","subject":"FTB"}'
  '{"emailBody":"Self-employed contractor here","from":"test3@example.com","subject":"Self-Emp"}'
)

# Send each email
for i in "${!emails[@]}"; do
  echo "Sending test $((i+1))..."
  curl -X POST "$DEPLOYMENT_URL/api/parse-lead" \
    -H "Content-Type: application/json" \
    -H "X-API-Key: $API_KEY" \
    -d "${emails[$i]}" \
    -w "\nHTTP Status: %{http_code}\n\n"

  # Small delay between requests
  sleep 1
done

echo "Batch test complete!"
```

Save as `test-batch.sh`, make executable, and run:
```bash
chmod +x test-batch.sh
./test-batch.sh
```

---

## Tips

- **Save responses:** Pipe to file for analysis: `| tee response.json`
- **Pretty print:** Use `jq` for formatted JSON: `| jq .`
- **Test locally:** Use `http://localhost:3000` instead of deployment URL
- **Debug mode:** Set `DEBUG=true` in environment for verbose logs
- **Monitor:** Watch Vercel logs while testing: `vercel logs --follow`

---

## Integration Testing

### Test with Zapier Webhook

1. Create Zap: Gmail trigger → Webhooks → POST
2. URL: `$DEPLOYMENT_URL/api/parse-lead`
3. Headers:
   ```
   X-API-Key: $API_KEY
   Content-Type: application/json
   ```
4. Body:
   ```json
   {
     "emailBody": "{{body.plain}}",
     "from": "{{from}}",
     "subject": "{{subject}}"
   }
   ```
5. Send a test email to trigger the workflow

### Test with Postman

1. Create new POST request
2. URL: `$DEPLOYMENT_URL/api/parse-lead`
3. Headers tab:
   - Key: `X-API-Key` | Value: `$API_KEY`
   - Key: `Content-Type` | Value: `application/json`
4. Body (raw JSON):
   ```json
   {
     "emailBody": "...",
     "from": "...",
     "subject": "..."
   }
   ```
5. Click Send

---

**Ready to test? Start with the Health Check example above!**
