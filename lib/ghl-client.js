const GHL_BASE_URL = "https://services.leadconnectorhq.com";
const GHL_API_VERSION = "2021-07-28";

// Pipeline config from environment variables
const NICKS_PIPE = {
  pipelineId: process.env.GHL_PIPELINE_ID,
  pipelineName: process.env.GHL_PIPELINE_NAME || "Nick's Pipe",
  stages: {
    new_lead: process.env.GHL_STAGE_NEW_LEAD,
    contacted: process.env.GHL_STAGE_CONTACTED,
    consultation_scheduled: process.env.GHL_STAGE_CONSULTATION_SCHEDULED,
    application_sent: process.env.GHL_STAGE_APPLICATION_SENT,
    pre_approved: process.env.GHL_STAGE_PRE_APPROVED,
    in_escrow: process.env.GHL_STAGE_IN_ESCROW,
  },
};

// Map extracted action → pipeline stage
const ACTION_TO_STAGE = {
  application_sent: NICKS_PIPE.stages.application_sent,
  follow_up: NICKS_PIPE.stages.contacted,
  scenarios_sent: NICKS_PIPE.stages.contacted,
  outreach: NICKS_PIPE.stages.contacted,
  pre_approved: NICKS_PIPE.stages.pre_approved,
  in_escrow: NICKS_PIPE.stages.in_escrow,
  consultation_scheduled: NICKS_PIPE.stages.consultation_scheduled,
};

/**
 * Make a request to the GHL API
 * @private
 */
async function ghlRequest(endpoint, method = "GET", body = null) {
  const token = process.env.GHL_PRIVATE_TOKEN;
  if (!token) {
    throw new Error("GHL_PRIVATE_TOKEN environment variable is not set");
  }

  const url = `${GHL_BASE_URL}${endpoint}`;
  const headers = {
    Authorization: `Bearer ${token}`,
    "Version": GHL_API_VERSION,
    "Content-Type": "application/json",
  };

  const options = {
    method,
    headers,
  };

  if (body) {
    options.body = JSON.stringify(body);
  }

  try {
    const response = await fetch(url, options);

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`GHL API error [${response.status}]:`, errorText);
      throw new Error(
        `GHL API request failed: ${response.status} - ${errorText.substring(0, 200)}`
      );
    }

    const responseData = await response.json();
    return responseData;
  } catch (error) {
    if (error instanceof Error && error.message.includes("GHL API")) {
      throw error;
    }
    throw new Error(`GHL request failed: ${error.message}`);
  }
}

/**
 * Search for an existing contact by email
 * @param {string} email - Email address to search for
 * @returns {Promise<Object|null>} Contact object or null if not found
 */
export async function searchContactByEmail(email) {
  const locationId = process.env.GHL_LOCATION_ID;
  if (!email) return null;

  try {
    const result = await ghlRequest(
      `/contacts/?locationId=${locationId}&query=${encodeURIComponent(email)}&limit=1`,
      "GET"
    );

    if (result.contacts && result.contacts.length > 0) {
      const contact = result.contacts[0];
      // Verify email actually matches (search can be fuzzy)
      if (contact.email && contact.email.toLowerCase() === email.toLowerCase()) {
        return contact;
      }
    }
    return null;
  } catch (error) {
    console.error("Failed to search for contact:", error);
    return null;
  }
}

/**
 * Search for an opportunity by contact ID in Nick's Pipe
 * @param {string} contactId - The GHL contact ID
 * @returns {Promise<Object|null>} Opportunity object or null
 */
async function findOpportunityForContact(contactId) {
  const locationId = process.env.GHL_LOCATION_ID;

  try {
    const result = await ghlRequest(
      `/opportunities/search?location_id=${locationId}&pipeline_id=${NICKS_PIPE.pipelineId}&contact_id=${contactId}&limit=1`,
      "GET"
    );

    if (result.opportunities && result.opportunities.length > 0) {
      return result.opportunities[0];
    }
    return null;
  } catch (error) {
    console.error("Failed to search for opportunity:", error);
    return null;
  }
}

/**
 * Update an opportunity's stage
 * @param {string} opportunityId - The opportunity ID
 * @param {string} stageId - The new stage ID
 * @returns {Promise<void>}
 */
async function updateOpportunityStage(opportunityId, stageId) {
  try {
    await ghlRequest(
      `/opportunities/${opportunityId}`,
      "PUT",
      { pipelineStageId: stageId }
    );
  } catch (error) {
    console.error("Failed to update opportunity stage:", error);
  }
}

/**
 * Get the appropriate borrower type tags
 * @private
 */
function getBorrowerTypeTags(borrowerType) {
  const baseTags = ["lead"];

  switch (borrowerType) {
    case "First-Time Buyer":
      return [...baseTags, "first-time-buyer", "fthb-funnel-lead"];
    case "Self-Employed":
      return [...baseTags, "self-employed", "self-employed-funnel-lead"];
    case "Investor":
      return [...baseTags, "investor-lead", "investor-funnel-lead"];
    case "Refinance":
      return baseTags;
    default:
      return baseTags;
  }
}

/**
 * Update tags on an existing contact (adds tags without removing existing ones)
 * @param {string} contactId - The GHL contact ID
 * @param {string[]} tags - Tags to add
 * @returns {Promise<void>}
 */
async function updateContactTags(contactId, tags) {
  if (!tags || tags.length === 0) return;

  try {
    await ghlRequest(
      `/contacts/${contactId}`,
      "PUT",
      { tags: tags }
    );
  } catch (error) {
    console.error(`Failed to update tags on contact ${contactId}:`, error);
  }
}

/**
 * Create a contact in GHL with extracted lead data
 * @param {Object} extractedData - Extracted contact data from Claude
 * @param {Object} options - Additional options
 * @param {string} options.emailBody - Original email body for notes
 * @param {string} options.stageOverride - Override the default stage (for outbound emails)
 * @returns {Promise<Object>} Created contact data with ID
 */
export async function createGHLContact(extractedData, options = {}) {
  const locationId = process.env.GHL_LOCATION_ID;
  if (!locationId) {
    throw new Error("GHL_LOCATION_ID environment variable is not set");
  }

  if (!extractedData || typeof extractedData !== "object") {
    throw new Error("extractedData must be an object");
  }

  // Build tags
  let tags = getBorrowerTypeTags(extractedData.borrowerType);
  if (extractedData.leadSource?.includes("Referral")) {
    tags = [...tags, "referral"];
  }

  // Build contact creation payload
  const contactPayload = {
    locationId: locationId,
    firstName: extractedData.firstName || "",
    lastName: extractedData.lastName || "",
    email: extractedData.email || "",
    phone: extractedData.phone || "",
    source: extractedData.leadSource || "Direct Inquiry",
    tags: tags,
  };

  try {
    // Create the contact (or handle duplicate)
    let contactId;
    let isDuplicate = false;

    try {
      const contactResponse = await ghlRequest(
        `/contacts/`,
        "POST",
        contactPayload
      );

      if (!contactResponse.contact || !contactResponse.contact.id) {
        throw new Error("GHL did not return a contact ID in response");
      }

      contactId = contactResponse.contact.id;
    } catch (createError) {
      // Handle duplicate contact error — GHL returns the existing contactId
      // Error format: {"statusCode":400,"message":"This location does not allow duplicated contacts.","meta":{"contactId":"xxx",...}}
      if (
        createError.message &&
        createError.message.includes("duplicated contacts")
      ) {
        const idMatch = createError.message.match(
          /"contactId"\s*:\s*"([^"]+)"/
        );
        if (idMatch) {
          contactId = idMatch[1];
          isDuplicate = true;
          console.log(
            `Duplicate contact detected — using existing contactId: ${contactId}`
          );
          // Update tags on existing contact
          await updateContactTags(contactId, tags);
        } else {
          throw createError;
        }
      } else {
        throw createError;
      }
    }

    // Add notes with original email and extraction summary
    if (options.emailBody) {
      const noteText = isDuplicate
        ? `Lead Intake Pipeline - Email re-processed (existing contact)\n\n` +
          `Intent: ${extractedData.intent || "Not specified"}\n` +
          `Borrower Type: ${extractedData.borrowerType || "Unknown"}\n` +
          `Timeline: ${extractedData.timeline || "Unknown"}\n\n` +
          `--- Original Email ---\n${options.emailBody}`
        : `Lead Intake Pipeline - Auto-extracted email\n\n` +
          `Intent: ${extractedData.intent || "Not specified"}\n` +
          `Borrower Type: ${extractedData.borrowerType || "Unknown"}\n` +
          `Timeline: ${extractedData.timeline || "Unknown"}\n\n` +
          `--- Original Email ---\n${options.emailBody}`;

      await addContactNote(contactId, noteText);
    }

    // Create or find opportunity — use stage override if provided
    const stageId = options.stageOverride || NICKS_PIPE.stages.new_lead;

    if (isDuplicate) {
      // For existing contacts, check for existing opportunity first
      const existingOpp = await findOpportunityForContact(contactId);
      if (existingOpp) {
        await updateOpportunityStage(existingOpp.id, stageId);
      } else {
        await createOpportunity(contactId, extractedData, stageId);
      }
    } else {
      await createOpportunity(contactId, extractedData, stageId);
    }

    return {
      contactId,
      firstName: extractedData.firstName,
      lastName: extractedData.lastName,
      email: extractedData.email,
      phone: extractedData.phone,
      leadSource: extractedData.leadSource,
      borrowerType: extractedData.borrowerType,
      intent: extractedData.intent,
      timeline: extractedData.timeline,
    };
  } catch (error) {
    console.error("Failed to create GHL contact:", error);
    throw error;
  }
}

/**
 * Handle an outbound email from Nick — find or create contact, move to correct stage
 * @param {Object} extractedData - Extracted data including action field
 * @param {Object} options - Additional options (emailBody)
 * @returns {Promise<Object>} Result with contactId and action taken
 */
export async function handleOutboundEmail(extractedData, options = {}) {
  const locationId = process.env.GHL_LOCATION_ID;
  if (!locationId) {
    throw new Error("GHL_LOCATION_ID environment variable is not set");
  }

  const action = extractedData.action || "outreach";
  const targetStageId = ACTION_TO_STAGE[action] || NICKS_PIPE.stages.contacted;

  // Try to find existing contact
  const existingContact = await searchContactByEmail(extractedData.email);

  if (existingContact) {
    const contactId = existingContact.id;

    // Update tags on existing contact if needed
    const tags = getBorrowerTypeTags(extractedData.borrowerType);
    await updateContactTags(contactId, tags);

    // Add note about the outbound email
    if (options.emailBody) {
      const noteText = `Outbound Email (auto-logged)\n` +
        `Action: ${action}\n` +
        `Intent: ${extractedData.intent || "Not specified"}\n\n` +
        `--- Nick's Email ---\n${options.emailBody}`;

      await addContactNote(contactId, noteText);
    }

    // Find existing opportunity in Nick's Pipe and update stage
    const opportunity = await findOpportunityForContact(contactId);
    if (opportunity) {
      await updateOpportunityStage(opportunity.id, targetStageId);
    } else {
      // No opportunity exists yet — create one at the target stage
      await createOpportunity(contactId, extractedData, targetStageId);
    }

    return {
      contactId,
      firstName: existingContact.firstName || extractedData.firstName,
      lastName: existingContact.lastName || extractedData.lastName,
      email: extractedData.email,
      phone: existingContact.phone || extractedData.phone,
      leadSource: extractedData.leadSource,
      borrowerType: extractedData.borrowerType,
      intent: extractedData.intent,
      timeline: extractedData.timeline,
      action: action,
      existingContact: true,
      stageMoved: targetStageId,
    };
  }

  // No existing contact — create new one at the target stage
  const result = await createGHLContact(extractedData, {
    emailBody: options.emailBody,
    stageOverride: targetStageId,
  });

  return {
    ...result,
    action: action,
    existingContact: false,
    stageMoved: targetStageId,
  };
}

/**
 * Add a note to an existing contact
 * @param {string} contactId - The GHL contact ID
 * @param {string} noteText - The note text to add
 * @returns {Promise<void>}
 */
export async function addContactNote(contactId, noteText) {
  if (!contactId || typeof contactId !== "string") {
    throw new Error("contactId must be a non-empty string");
  }

  if (!noteText || typeof noteText !== "string") {
    throw new Error("noteText must be a non-empty string");
  }

  try {
    await ghlRequest(
      `/contacts/${contactId}/notes/`,
      "POST",
      {
        body: noteText,
      }
    );
  } catch (error) {
    console.error(`Failed to add note to contact ${contactId}:`, error);
  }
}

/**
 * Create an opportunity for the contact in Nick's Pipe
 * @private
 */
async function createOpportunity(contactId, extractedData, stageId = null) {
  const locationId = process.env.GHL_LOCATION_ID;

  try {
    const opportunityPayload = {
      pipelineId: NICKS_PIPE.pipelineId,
      locationId: locationId,
      name: `${extractedData.firstName || ""} ${extractedData.lastName || ""} - ${extractedData.borrowerType || "New Lead"}`.trim(),
      pipelineStageId: stageId || NICKS_PIPE.stages.new_lead,
      contactId: contactId,
      status: "open",
      monetaryValue: 0,
    };

    await ghlRequest(
      `/opportunities/`,
      "POST",
      opportunityPayload
    );
  } catch (error) {
    console.error("Failed to create opportunity:", error);
  }
}

export default {
  createGHLContact,
  handleOutboundEmail,
  searchContactByEmail,
  addContactNote,
};
