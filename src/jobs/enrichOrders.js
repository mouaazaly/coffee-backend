const Groq = require('groq-sdk');
const pool = require('../db/pool');

const SYSTEM_PROMPT = `You are a barista assistant at a specialty coffee shop.
Given an order's items and any customer notes, return a JSON object with exactly two keys:
- "barista_note": a concise 1-2 sentence operational tip for the barista (mention customisations, prep complexity, or sequencing tips)
- "priority_score": an integer from 1 (lowest) to 10 (highest priority) based on order size, complexity, customisations, and time sensitivity

Respond with ONLY valid JSON. No markdown, no code fences, no explanation.`;

let groqClient = null;

function getGroqClient() {
  if (!groqClient) {
    groqClient = new Groq({ apiKey: process.env.GROQ_API_KEY });
  }
  return groqClient;
}

async function enrichOrder(order) {
  const itemLines = order.items.map(
    (i) => `- ${i.quantity}x ${i.name}${i.customisation ? ` (${i.customisation})` : ''}`
  ).join('\n');

  const userMessage = `Items:\n${itemLines}\nCustomer notes: ${order.notes || 'none'}`;

  const chat = await getGroqClient().chat.completions.create({
    model: process.env.GROQ_MODEL || 'llama-3.1-8b-instant',
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: userMessage },
    ],
    temperature: 0.3,
  });

  const text = chat.choices[0]?.message?.content?.trim() || '';
  const parsed = JSON.parse(text);

  if (typeof parsed.barista_note !== 'string' || typeof parsed.priority_score !== 'number') {
    throw new Error('Unexpected Groq response shape');
  }

  const score = Math.max(1, Math.min(10, Math.round(parsed.priority_score)));

  await pool.query(
    `UPDATE orders
     SET enrichment_note = $1, priority_score = $2, enriched_at = NOW()
     WHERE id = $3`,
    [parsed.barista_note, score, order.id]
  );

  console.log(`Enriched order #${order.id} — score: ${score}`);
}

async function runEnrichmentTick() {
  const { rows: orders } = await pool.query(`
    SELECT o.id, o.notes,
           json_agg(
             json_build_object(
               'name',          m.name,
               'category',      m.category,
               'quantity',      oi.quantity,
               'customisation', oi.customisation
             ) ORDER BY oi.id
           ) AS items
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id
    JOIN menu_items  m  ON m.id = oi.menu_item_id
    WHERE o.enrichment_note IS NULL
      AND o.status <> 'cancelled'
      AND o.created_at > NOW() - INTERVAL '24 hours'
    GROUP BY o.id
    LIMIT 10
  `);

  for (const order of orders) {
    try {
      await enrichOrder(order);
    } catch (err) {
      console.error(`Failed to enrich order #${order.id}: ${err.message}`);
    }
  }
}

function startEnrichmentJob() {
  const intervalMs = (parseInt(process.env.GROQ_ENRICH_INTERVAL_SECONDS || '30')) * 1000;
  console.log(`Enrichment job started (interval: ${intervalMs / 1000}s)`);

  // Run once immediately, then on interval
  runEnrichmentTick().catch((err) => console.error('Enrichment tick error:', err.message));
  setInterval(() => {
    runEnrichmentTick().catch((err) => console.error('Enrichment tick error:', err.message));
  }, intervalMs);
}

module.exports = { startEnrichmentJob };
