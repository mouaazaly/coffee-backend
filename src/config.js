const required = ['DATABASE_URL', 'GROQ_API_KEY', 'PORT'];

for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

module.exports = {
  port: parseInt(process.env.PORT),
  nodeEnv: process.env.NODE_ENV || 'development',
  groqApiKey: process.env.GROQ_API_KEY,
  groqModel: process.env.GROQ_MODEL || 'llama-3.1-8b-instant',
  groqEnrichIntervalSeconds: parseInt(process.env.GROQ_ENRICH_INTERVAL_SECONDS || '30'),
};
