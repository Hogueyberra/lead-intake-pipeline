/**
 * Simple health check endpoint
 * Useful for monitoring and Vercel deployment checks
 */
export default function handler(request, response) {
  // Allow both GET and POST
  if (request.method === "OPTIONS") {
    response.setHeader("Access-Control-Allow-Origin", "*");
    response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    response.setHeader("Access-Control-Allow-Headers", "Content-Type");
    return response.status(200).json({ ok: true });
  }

  // Basic environment validation
  const checks = {
    anthropicApiKey: !!process.env.ANTHROPIC_API_KEY,
    ghlPrivateToken: !!process.env.GHL_PRIVATE_TOKEN,
    ghlLocationId: !!process.env.GHL_LOCATION_ID,
    intakeApiKey: !!process.env.INTAKE_API_KEY,
  };

  const allConfigured = Object.values(checks).every((v) => v);

  response.setHeader("Content-Type", "application/json");
  response.setHeader("Access-Control-Allow-Origin", "*");

  if (allConfigured) {
    return response.status(200).json({
      status: "healthy",
      timestamp: new Date().toISOString(),
      environment: checks,
    });
  } else {
    return response.status(503).json({
      status: "unhealthy",
      timestamp: new Date().toISOString(),
      environment: checks,
      missingEnvVars: Object.entries(checks)
        .filter(([, value]) => !value)
        .map(([key]) => key),
    });
  }
}
