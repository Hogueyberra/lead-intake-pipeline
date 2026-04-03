import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

// Prompt for INBOUND emails (referral partners, direct inquiries → Nick)
const INBOUND_PROMPT = `You are an expert at extracting structured information from emails about mortgage lead inquiries.

Analyze the following email and extract contact and lead information. Be thorough but conservative - only extract information that is clearly present or strongly implied.

EMAIL CONTENT:
---
From: {senderEmail}
Subject: {subject}

{emailBody}
---

Extract and return ONLY a valid JSON object (no markdown, no code fences) with these exact fields:

{
  "firstName": "string or null",
  "lastName": "string or null",
  "email": "string or null",
  "phone": "string or null (extract phone number if present)",
  "leadSource": "string (inferred source: 'Referral - [name]', 'Direct Inquiry', 'BiggerPockets', 'Realtor Referral', 'Website', 'Social Media', etc.)",
  "borrowerType": "string (one of: 'First-Time Buyer', 'Self-Employed', 'Investor', 'Refinance', 'Unknown')",
  "intent": "string (brief 1-2 sentence summary of what they're looking for)",
  "timeline": "string (one of: 'Ready Now', 'Within 3 Months', '3-6 Months', 'Exploring', 'Unknown')",
  "notes": "string (any other useful context from the email)"
}

EXTRACTION GUIDELINES:
1. Name: Look for explicit mentions of the person's name. In partner introductions ("Hey Nick, meet John Smith..."), John Smith is the contact. If multiple leads are introduced, pick the FIRST one mentioned as the primary contact and mention the others in the notes field.
2. Email: Look for the lead's email in the email body first (introduction emails often include the lead's email inline). If this is a forwarded intro, the lead's email will be in the body text, NOT the sender's email. Only fall back to the sender's email if it's a direct personal inquiry and no other email is mentioned.
3. Phone: Extract if present in email body or signature.
4. Lead Source:
   - If someone is introducing another person (partner/referral), use "Referral - [their name]"
   - If it mentions BiggerPockets, use "BiggerPockets"
   - If from a realtor, use "Realtor Referral"
   - If direct unsolicited inquiry, use "Direct Inquiry"
   - If from website/lead gen, use "Website"
5. Borrower Type: Infer from context clues:
   - First-time buyer: "first time", "first home", "new to mortgages"
   - Self-Employed: explicit mention of self-employment, business owner, 1099, etc.
   - Investor: "investment property", "rental", "cash flow", "multiple properties"
   - Refinance: "refi", "refinance", "rate-and-term", "cash-out"
   - Unknown: if unclear
6. Intent: Summarize their goal (e.g., "Looking to refinance primary residence for lower rates", "Wants to purchase first investment property")
7. Timeline: Extract from language clues or default to "Unknown"
8. Notes: Include any red flags, special circumstances, urgency, or context that might be useful. If there are MULTIPLE leads in the email (e.g., a couple like "Lena and Anthony"), include the second person's name and email here so Nick can follow up.

IMPORTANT: Return ONLY valid JSON. Do not include any markdown, explanations, or additional text.`;

// Prompt for OUTBOUND emails (Nick sending TO a lead, BCC/CC to intake)
const OUTBOUND_PROMPT = `You are an expert at extracting structured information from emails in a mortgage business context.

The following email was sent BY the loan officer (Nick Hogue) TO a lead/client. Nick BCC'd this to the intake system so the system can track the lead. The RECIPIENT is the lead, not the sender.

EMAIL CONTENT:
---
From: {senderEmail} (this is Nick — the loan officer, NOT the lead)
To: {recipientEmail} (this IS the lead)
Subject: {subject}

{emailBody}
---

Extract information about the RECIPIENT (the lead/client Nick is emailing). Use the To address as their email. Look for their name in the greeting (e.g., "Hi Sarah," or "Hey Dave,") or in the email body.

Also determine the ACTION Nick is taking. Look for clues like:
- Sending an application link → action is "application_sent"
- Following up after a call or previous email → action is "follow_up"
- Sending rate quotes or scenarios → action is "scenarios_sent"
- General outreach or cold introduction → action is "outreach"
- Confirming application received/complete, docs uploaded, or ready for underwriting → action is "pre_approved"
- Confirming pre-approval letter sent, or deal moving to closing/escrow → action is "in_escrow"
- Scheduling or confirming a consultation call → action is "consultation_scheduled"

Return ONLY a valid JSON object (no markdown, no code fences) with these exact fields:

{
  "firstName": "string or null (the lead's first name from greeting or body)",
  "lastName": "string or null (the lead's last name if mentioned)",
  "email": "string (use the To/recipient email address)",
  "phone": "string or null (if mentioned in body)",
  "leadSource": "string (use 'Direct Inquiry' unless context suggests otherwise)",
  "borrowerType": "string (one of: 'First-Time Buyer', 'Self-Employed', 'Investor', 'Refinance', 'Unknown')",
  "intent": "string (brief summary of what Nick is helping them with)",
  "timeline": "string (one of: 'Ready Now', 'Within 3 Months', '3-6 Months', 'Exploring', 'Unknown')",
  "notes": "string (any useful context from Nick's email)",
  "action": "string (one of: 'application_sent', 'follow_up', 'scenarios_sent', 'outreach', 'pre_approved', 'in_escrow', 'consultation_scheduled')"
}

IMPORTANT: Return ONLY valid JSON. Do not include any markdown, explanations, or additional text.`;

/**
 * Extract structured contact and lead data from an email using Claude
 * @param {string} emailBody - The full email body text
 * @param {string} senderEmail - The sender's email address
 * @param {string} subject - The email subject line
 * @param {Object} options - Additional options
 * @param {boolean} options.isOutbound - Whether this is an outbound email from Nick
 * @param {string} options.recipientEmail - The recipient email (for outbound emails)
 * @returns {Promise<Object>} Extracted contact data
 */
export async function extractContactFromEmail(
  emailBody,
  senderEmail,
  subject = "",
  options = {}
) {
  if (!emailBody || typeof emailBody !== "string") {
    throw new Error("emailBody must be a non-empty string");
  }

  if (!senderEmail) {
    senderEmail = "unknown@example.com";
  }

  if (!subject) {
    subject = "(no subject)";
  }

  let prompt;
  if (options.isOutbound) {
    prompt = OUTBOUND_PROMPT
      .replace("{emailBody}", emailBody)
      .replace("{senderEmail}", senderEmail)
      .replace("{recipientEmail}", options.recipientEmail || "unknown")
      .replace("{subject}", subject);
  } else {
    prompt = INBOUND_PROMPT
      .replace("{emailBody}", emailBody)
      .replace("{senderEmail}", senderEmail)
      .replace("{subject}", subject);
  }

  try {
    const message = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1024,
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
    });

    // Extract the text content from the response
    const responseText = message.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("");

    // Parse the JSON response
    let extractedData;
    try {
      extractedData = JSON.parse(responseText);
    } catch (parseError) {
      console.error("Failed to parse Claude response as JSON:", responseText);
      throw new Error(
        `Claude did not return valid JSON: ${responseText.substring(0, 200)}`
      );
    }

    // Validate required fields exist (even if null)
    const requiredFields = [
      "firstName",
      "lastName",
      "email",
      "phone",
      "leadSource",
      "borrowerType",
      "intent",
      "timeline",
      "notes",
    ];
    for (const field of requiredFields) {
      if (!(field in extractedData)) {
        throw new Error(`Missing required field in extraction: ${field}`);
      }
    }

    // For outbound emails, ensure the recipient email is used
    if (options.isOutbound && options.recipientEmail) {
      extractedData.email = extractedData.email || options.recipientEmail;
    }

    // Sanitize email if present
    if (extractedData.email) {
      extractedData.email = extractedData.email.toLowerCase().trim();
    }

    // Sanitize phone if present
    if (extractedData.phone) {
      extractedData.phone = extractedData.phone
        .replace(/\D/g, "")
        .replace(/^1/, "");
      if (extractedData.phone.length < 10) {
        extractedData.phone = null;
      }
    }

    return extractedData;
  } catch (error) {
    if (error instanceof Error && error.message.includes("401")) {
      throw new Error("Invalid Anthropic API key");
    }
    throw error;
  }
}

export default extractContactFromEmail;
