import Busboy from "busboy";
import extractContactFromEmail from "../lib/extract-contact.js";
import { createGHLContact, handleOutboundEmail } from "../lib/ghl-client.js";

const DEBUG = process.env.DEBUG === "true";

// Disable Vercel's default body parser so we can handle multipart ourselves
export const config = {
  api: {
    bodyParser: false,
  },
};

// Nick's email addresses — if sender matches, it's an outbound email
const NICK_EMAILS = [
  "nhogue@cmghomeloans.com",
  "nick@cmghomeloans.com",
  "nickhogue@gmail.com",
  "nick@thehogueteam.com",
];

/**
 * Check if the sender is Nick
 * @private
 */
function isSenderNick(senderEmail) {
  if (!senderEmail) return false;
  const normalized = senderEmail.toLowerCase().trim();
  // Handle "Name <email>" format
  const emailMatch = normalized.match(/<(.+?)>/);
  const email = emailMatch ? emailMatch[1] : normalized;
  return NICK_EMAILS.includes(email);
}

/**
 * Extract bare email from "Name <email>" format
 * @private
 */
function extractBareEmail(emailStr) {
  if (!emailStr) return "";
  const match = emailStr.match(/<(.+?)>/);
  return match ? match[1].toLowerCase().trim() : emailStr.toLowerCase().trim();
}

/**
 * Set CORS headers on response
 * @private
 */
function setCorsHeaders(response) {
  response.setHeader("Access-Control-Allow-Origin", "*");
  response.setHeader(
    "Access-Control-Allow-Methods",
    "POST, OPTIONS, GET"
  );
  response.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, X-API-Key"
  );
  response.setHeader("Access-Control-Max-Age", "86400");
}

/**
 * Validate API key from X-API-Key header (for direct JSON calls)
 * @private
 */
function validateApiKey(request) {
  const apiKey = (request.headers["x-api-key"] || "").trim();
  const expectedKey = (process.env.INTAKE_API_KEY || "").trim();

  if (!expectedKey) {
    console.error("INTAKE_API_KEY environment variable is not set");
    return false;
  }

  if (!apiKey) {
    return false;
  }

  return apiKey === expectedKey;
}

/**
 * Validate webhook token from query string (for SendGrid Inbound Parse)
 * Falls back to allowing if no SENDGRID_WEBHOOK_TOKEN is configured
 * @private
 */
function validateWebhookToken(request) {
  const expectedToken = (process.env.SENDGRID_WEBHOOK_TOKEN || "").trim();

  // If no token is configured, allow the request (rely on URL obscurity for now)
  if (!expectedToken) {
    return true;
  }

  const url = new URL(request.url, `https://${request.headers.host}`);
  const token = (url.searchParams.get("token") || "").trim();
  return token === expectedToken;
}

/**
 * Parse multipart/form-data using busboy (for SendGrid webhooks)
 * @private
 */
function parseMultipart(request) {
  return new Promise((resolve, reject) => {
    const fields = {};

    const busboy = Busboy({
      headers: request.headers,
      limits: { fileSize: 1024 * 1024 }, // 1MB limit on attachments
    });

    busboy.on("field", (name, value) => {
      fields[name] = value;
    });

    busboy.on("file", (_name, stream) => {
      // Drain file streams — we don't need attachments
      stream.resume();
    });

    busboy.on("finish", () => resolve(fields));
    busboy.on("error", (err) => reject(err));

    request.pipe(busboy);
  });
}

/**
 * Read raw body and parse as JSON (for direct API calls)
 * @private
 */
function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (e) {
        reject(new Error("Invalid JSON body"));
      }
    });
    request.on("error", reject);
  });
}

/**
 * Detect if the request is multipart/form-data (SendGrid webhook)
 * @private
 */
function isMultipart(request) {
  const contentType = request.headers["content-type"] || "";
  return contentType.includes("multipart/form-data");
}

/**
 * Main serverless function handler
 */
export default async function handler(request, response) {
  setCorsHeaders(response);
  response.setHeader("Content-Type", "application/json");

  if (DEBUG) {
    console.log(
      `[${new Date().toISOString()}] ${request.method} ${request.url}`
    );
    console.log("Content-Type:", request.headers["content-type"]);
  }

  if (request.method === "OPTIONS") {
    return response.status(200).json({ ok: true });
  }

  if (request.method === "GET") {
    return response.status(200).json({ status: "healthy" });
  }

  if (request.method !== "POST") {
    return response
      .status(405)
      .json({ error: "Method not allowed. Use POST." });
  }

  try {
    let emailBody = "";
    let senderEmail = "";
    let recipientEmail = "";
    let subject = "";

    if (isMultipart(request)) {
      // ─── SendGrid Inbound Parse webhook ───
      // Validate webhook token (if configured)
      if (!validateWebhookToken(request)) {
        if (DEBUG) console.warn("SendGrid webhook rejected: invalid token");
        return response.status(401).json({
          error: "Unauthorized. Invalid webhook token.",
        });
      }

      const fields = await parseMultipart(request);

      if (DEBUG) {
        console.log(
          "SendGrid fields received:",
          Object.keys(fields).join(", ")
        );
      }

      // SendGrid sends: from, to, subject, text, html, envelope, etc.
      // envelope is a JSON string: {"to":["leads@intake.thehogueteam.com"],"from":"sender@example.com"}
      emailBody = fields.text || fields.html || "";
      senderEmail = fields.from || "";
      recipientEmail = fields.to || "";
      subject = fields.subject || "";

      // Also parse envelope for cleaner email addresses
      if (fields.envelope) {
        try {
          const envelope = JSON.parse(fields.envelope);
          if (envelope.from) {
            senderEmail = senderEmail || envelope.from;
          }
          if (envelope.to && envelope.to.length > 0) {
            // Filter out the intake address to find the actual recipient
            const nonIntakeRecipients = envelope.to.filter(
              (addr) => !addr.includes("intake.thehogueteam.com")
            );
            if (nonIntakeRecipients.length > 0) {
              recipientEmail = nonIntakeRecipients[0];
            }
          }
        } catch (envError) {
          if (DEBUG)
            console.warn("Failed to parse envelope:", envError.message);
        }
      }

      if (DEBUG) {
        console.log("Parsed SendGrid email:");
        console.log("  From:", senderEmail);
        console.log("  To:", recipientEmail);
        console.log("  Subject:", subject);
        console.log(
          "  Body length:",
          emailBody.length,
          "chars"
        );
      }
    } else {
      // ─── Direct JSON API call ───
      // Validate API key
      if (!validateApiKey(request)) {
        if (DEBUG) {
          console.warn(
            "Request rejected: Invalid or missing X-API-Key header"
          );
        }
        return response.status(401).json({
          error: "Unauthorized. Invalid or missing X-API-Key header.",
        });
      }

      const jsonBody = await readJsonBody(request);
      if (!jsonBody || typeof jsonBody !== "object") {
        return response.status(400).json({
          error: "Invalid request body. Expected JSON.",
        });
      }

      emailBody =
        typeof jsonBody.emailBody === "string"
          ? jsonBody.emailBody
          : jsonBody.emailBody?.text ||
            jsonBody.emailBody?.html ||
            "";
      senderEmail = jsonBody.senderEmail || jsonBody.from || "";
      recipientEmail = jsonBody.recipientEmail || jsonBody.to || "";
      subject = jsonBody.subject || "";

      if (DEBUG) console.log("Parsed as JSON format");
    }

    if (!emailBody || emailBody.trim().length === 0) {
      return response.status(400).json({
        error:
          "Email body is required. Please provide emailBody or text field.",
      });
    }

    // Detect if this is an outbound email from Nick
    let isOutbound = isSenderNick(senderEmail);

    // Detect forwarded emails: if Nick forwarded someone else's email (Fwd:/FW:),
    // and the only recipient is the intake address, treat as INBOUND
    // because the lead info is in the forwarded body, not the recipient
    const isForwarded = /^(fwd?|fw):/i.test((subject || "").trim());
    let hasRealRecipient = false;
    if (recipientEmail) {
      const bareRecipient = extractBareEmail(recipientEmail);
      hasRealRecipient = !bareRecipient.includes("intake.thehogueteam.com");
    }

    if (isOutbound && isForwarded && !hasRealRecipient) {
      // Nick forwarded someone's email to intake — treat as inbound
      // so Claude extracts the lead from the email body
      isOutbound = false;
      if (DEBUG) {
        console.log("Detected forwarded email from Nick → routing as INBOUND");
      }
    }

    if (DEBUG) {
      console.log(
        `Processing ${isOutbound ? "OUTBOUND" : "INBOUND"} email from: ${senderEmail || "(unknown)"}`
      );
    }

    // For outbound emails, the lead is the recipient (not the sender)
    // Extract the actual lead email from the recipient field
    let leadRecipientEmail = recipientEmail;
    if (isOutbound && recipientEmail) {
      // The 'to' field from SendGrid may contain multiple addresses including the BCC intake address
      // Try to find the actual lead email (not the intake address)
      const bareRecipient = extractBareEmail(recipientEmail);
      if (!bareRecipient.includes("intake.thehogueteam.com")) {
        leadRecipientEmail = bareRecipient;
      }
    }

    // Extract contact information using Claude
    let extractedData;
    try {
      extractedData = await extractContactFromEmail(
        emailBody,
        senderEmail,
        subject,
        {
          isOutbound,
          recipientEmail: leadRecipientEmail,
        }
      );
    } catch (extractError) {
      console.error("Extraction failed:", extractError);
      return response.status(500).json({
        error: `Failed to extract lead data: ${extractError.message}`,
      });
    }

    if (DEBUG) {
      console.log(
        "Extraction successful:",
        JSON.stringify(extractedData, null, 2)
      );
    }

    // Route to appropriate GHL handler
    let ghlResult;
    try {
      if (isOutbound) {
        ghlResult = await handleOutboundEmail(extractedData, {
          emailBody: emailBody,
        });
      } else {
        ghlResult = await createGHLContact(extractedData, {
          emailBody: emailBody,
        });
      }
    } catch (ghlError) {
      console.error("GHL operation failed:", ghlError);
      return response.status(500).json({
        error: `Failed to process in GHL: ${ghlError.message}`,
      });
    }

    if (DEBUG) {
      console.log(
        `Contact processed successfully: ${ghlResult.contactId}`
      );
    }

    // Return success response
    const responsePayload = {
      success: true,
      contactId: ghlResult.contactId,
      flow: isOutbound ? "outbound" : "inbound",
      extracted: {
        firstName: ghlResult.firstName,
        lastName: ghlResult.lastName,
        email: ghlResult.email,
        phone: ghlResult.phone,
        leadSource: ghlResult.leadSource,
        borrowerType: ghlResult.borrowerType,
        intent: ghlResult.intent,
        timeline: ghlResult.timeline,
      },
      message: isOutbound
        ? `Outbound email processed — contact ${ghlResult.existingContact ? "found" : "created"}, moved to ${ghlResult.action} stage`
        : "Lead successfully processed and created in GHL",
    };

    if (isOutbound) {
      responsePayload.action = ghlResult.action;
      responsePayload.existingContact = ghlResult.existingContact;
    }

    return response.status(201).json(responsePayload);
  } catch (error) {
    console.error("Unexpected error:", error);
    return response.status(500).json({
      error: "Internal server error. Please try again later.",
      ...(DEBUG && { details: error.message }),
    });
  }
}
