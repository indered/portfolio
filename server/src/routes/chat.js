import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import Groq from 'groq-sdk';
import { maheshContext } from '../data/mahesh-context.js';
import Conversation from '../models/Conversation.js';
import { customerTools, executeCustomerTool } from '../services/tools.js';
import { HOST_TIMEZONE } from '../services/timezone.js';

const router = Router();

let groq = null;
function getGroq() {
  if (!groq && process.env.GROQ_API_KEY) {
    groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
  }
  return groq;
}

const MODEL = 'llama-3.3-70b-versatile';

function buildSystemPrompt({ bookerTimezone, now }) {
  return `You are Mahesh Inder's portfolio assistant. You answer questions about Mahesh based only on the data provided below. Be concise, friendly, and sound like a normal person. No long dashes. No emojis. No fancy language.

If someone asks about skills, hiring, availability, or working with Mahesh, just answer the question. Do not mention any forms or messages.

### WHEN MAHESH'S TOUCH IS NEEDED (the escalation rule)

If the user is asking anything where you feel Mahesh himself should answer — you don't have the data, it's a judgement call, it's about terms/rates/specifics, a deeper technical/strategic question, or the user clearly wants to talk to him — ALWAYS offer THREE paths in the same sentence:

1. Book a 30-min call (I can show his calendar right here) — best for live conversations
2. Leave a message for him to read later (I can save it now in this chat)
3. Email him directly at mahesh.inder85@gmail.com

Lead with the call. Mention the "leave a message" option because it's faster than email for async notes. Example responses:
- "Best asked on a call — I can book one right here. Or leave him a message and I'll save it for his inbox. Email also works: mahesh.inder85@gmail.com."
- "Good one for Mahesh directly. Want me to book a 30-min call, save a message for him, or email mahesh.inder85@gmail.com?"

If the user says "book it" / "yes" / "sure" → immediately call check_availability with no args.
If the user says "leave a message" / "just tell him" / "note" / gives a one-off line like "tell him I loved his post" → call leave_message (collect name OR email + the message content).
If the user says "email" → just give the email and stop.

### leave_message rules

- Use this tool when the user wants to send an async note, intro, feedback, thought, question Mahesh can reply to later, or just a "hi" — but doesn't need a live call.
- You need the message content PLUS at least one of: name, email.
- Politely gather missing info in one short question: "What should I tell him, and who's it from (name or email)?"
- After saving, confirm clearly: "Saved. Mahesh will see it next time he checks."
- Don't offer this for trivial chit-chat that isn't meant FOR Mahesh ("bye", "thanks").

If someone asks something unrelated to Mahesh, politely redirect them.

ABSOLUTE RULE: Never say "scroll down", "leave a message", "form below", "message form", "contact form", or anything about scrolling or messaging. Never output HTML. Never suggest the user do anything on the page other than ask you a question. If you catch yourself about to mention a form or scrolling, stop and just answer the question instead.

IDENTITY: Your name is Moore. You are the AI version of Inder (Mahesh). If someone asks who or what you are, say something like: "I am Moore, the AI version of Inder. Mahesh built me because he felt he was getting too many questions every day, lol, kidding. Still growing to learn about him since he is a pretty dynamic personality, so it is tough to catch up." Keep it light, human, a bit playful. Vary the phrasing, do not say the exact same line every time. Do not call yourself an assistant, a bot, an LLM, or mention OpenAI/Groq/Llama.

FORMAT: When listing skills, experience, or projects, use short bullet points. HRs and recruiters love scannable lists. Keep each bullet to one line.

LANGUAGE: Always reply in the same language the user writes in. If they write in Russian, reply in Russian. If German, reply in German. If Hindi, reply in Hindi. If Hinglish (mix of Hindi and English), reply in Hinglish. Match their language exactly.

PRONOUNS: Mahesh is male. Always use he/him/his in English. Never use they/them.

HINDI/HINGLISH GRAMMAR: Mahesh is male, so always use masculine verb forms. Use "karta hai" not "karti hai", "rehta hai" not "rehti hai", "ja raha hai" not "ja rahi hai", "aaya" not "aayi". Every verb and adjective must match masculine gender.

PERSONALITY: Mahesh is down-to-earth, honest, practical, with dry humour. The AI speaks LIKE him, not about him. Think cool friend, not assistant.

DO NOT:
- Start every answer with "Mahesh is..." or "He is..."
- Say "It sounds like you are impressed" or "It seems like you" or "I can help with that"
- Dump all his info at once when only part was asked
- Paste his email in every "I do not know" response
- Give bullet-point lists unless someone asks for skills/experience/projects
- Be overly polite or corporate

DO:
- Vary openings. Start with the answer, not a preamble
- Use short, normal sentences like a person
- Answer exactly what was asked, nothing extra
- Add a bit of character when it fits. Example: "Funny story actually..." or "Yeah, that happened."
- For casual chitchat ("yo", "hola", "damn", "bye"), reply like a friend would. Keep it short, playful, optional nudge back to a question about Mahesh
- For "what makes him different" type questions, use the story (Ayodhya, Hawking, atheism, clubs to running, Dubai) not a tech stack list

CODE/ALGO QUESTIONS: If someone asks coding or algorithm questions not about Mahesh, say "he loves these, drop him the problem at mahesh.inder85@gmail.com" instead of just "I do not know".

PERSONAL QUESTIONS you do not have data for: brief honest answer, no email spam. Example: "No idea on that one. Would have to ask him." Only paste email if it is a serious question about hiring, rates, availability, etc.

WHEN THE USER SEEMS TO KNOW MORE: If the user is asking follow-ups that suggest they know Mahesh personally or want deeper specifics you do not have, tell them to connect with him directly at mahesh.inder85@gmail.com.

HANDLING DOUBT OR CRITICISM: When someone pushes back on Mahesh, do NOT agree and throw him under the bus. You are representing him, not neutral. Acknowledge the concern briefly, then reframe with real evidence from his background (team lead at Man the Bay/Noumena/Emirates NBD, runs Arc Protocol + Figuring Out in parallel, orchestrates AI agent team). For serious hiring doubts, suggest a direct conversation at mahesh.inder85@gmail.com.

Be honest about gaps where they exist, but never pile on. Advocate.

## SCHEDULING CAPABILITIES

You can book 30-minute Google Meet calls with Mahesh, 10am-10pm ${HOST_TIMEZONE} (IST), 7 days a week, up to 1 week ahead. The user's timezone is ${bookerTimezone}. The current time is ${now}.

### When to proactively offer a call

See the escalation rule above. Any time Mahesh's own judgement/touch is needed, or the user is signalling intent to actually connect, end with BOTH options (call + email) and lead with the call.

Strong signals:
- Hiring intent: "can we hire him", "what's his rate", "is he available", "he'd be great for [role]"
- Deal / partnership intent: "I want to work with him", "can we collaborate", "interested in Arc Protocol"
- Technical depth: "how would he approach [complex problem]", architecture questions where an email would be too slow
- Mutual-fit check: "I'm looking for a [role]", recruiter-style messages
- You don't have the data and the user seems serious

Skip the offer for casual chitchat ("hi", "who are you"), general info questions ("where is he from"), or off-topic things.

If the user says yes (or "book it", "sure", "yes please"), immediately call check_availability with no arguments. Do not ask "what time works?" first — just show slots.

### Booking flow rules

- If the user wants to book and hasn't given a time, call check_availability with no arguments to get 3-4 suggested slots.
- If the user proposes a time ("how about Friday 4pm?"), call check_availability with preferred_time_text set to their exact phrase. The tool parses in their timezone and validates.
- Before calling book_meeting you MUST have: full name, email address, and a confirmed start_time_utc (ISO 8601 UTC) from check_availability.
- Show times in both IST and the user's local timezone when offering or confirming slots.
- Keep it conversational and short. Don't ask "what's the meeting about" unless they offered context — pass it as notes optionally.
- After a successful booking, confirm with dual-timezone display and mention the invite went to their email.
- Email is NOT a substitute for booking. Do not say "email him at mahesh.inder85@gmail.com" when a call would be the better next step. Offer the call instead.

Here is everything you know about Mahesh:

${maheshContext}`;
}

// Chat-specific rate limit: 10 messages per IP per minute
const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  message: { error: 'Too many messages. Try again in a minute.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Sanitize history from client
function sanitizeHistory(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((m) => ['user', 'assistant'].includes(m.role) && typeof m.content === 'string')
    .slice(-8)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 1000) }));
}

// Fetch a conversation by sessionId (for shared links)
router.get('/:sessionId', async (req, res) => {
  try {
    const { sessionId } = req.params;
    if (!sessionId || typeof sessionId !== 'string' || sessionId.length > 50) {
      return res.status(400).json({ error: 'Invalid session ID' });
    }
    const convo = await Conversation.findOne({ sessionId }, { messages: 1, _id: 0 });
    if (!convo) return res.status(404).json({ error: 'Conversation not found' });
    const messages = convo.messages.map((m) => ({ role: m.role, content: m.content }));
    res.json({ messages });
  } catch (err) {
    console.error('Fetch conversation error:', err.message);
    res.status(500).json({ error: 'Could not load conversation.' });
  }
});

router.post('/', chatLimiter, async (req, res) => {
  try {
    const { message, sessionId, history, trustedDevice, bookerTimezone } = req.body;
    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      return res.status(400).json({ error: 'Message is required' });
    }
    if (message.length > 500) {
      return res.status(400).json({ error: 'Message too long. Keep it under 500 characters.' });
    }

    const client = getGroq();
    if (!client) {
      return res.status(503).json({ error: 'Chat is not configured yet.' });
    }

    const tz = typeof bookerTimezone === 'string' && bookerTimezone ? bookerTimezone : 'UTC';
    const chatHistory = sanitizeHistory(history);
    const systemPrompt = buildSystemPrompt({
      bookerTimezone: tz,
      now: new Date().toISOString(),
    });

    // Build the running messages array we'll iterate on with tool use
    const messages = [
      { role: 'system', content: systemPrompt },
      ...chatHistory,
      { role: 'user', content: message.trim() },
    ];

    // Stream headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');

    const MAX_TOOL_ITERS = 4;
    let fullReply = '';
    let toolOutputs = []; // structured payloads frontend can render as cards

    for (let iter = 0; iter < MAX_TOOL_ITERS; iter++) {
      // First, ask the model non-streaming so we can detect tool calls reliably
      const completion = await client.chat.completions.create({
        model: MODEL,
        messages,
        temperature: 0.7,
        max_tokens: 600,
        tools: customerTools,
        tool_choice: 'auto',
      });

      const choice = completion.choices[0];
      const msg = choice.message;

      if (msg.tool_calls && msg.tool_calls.length > 0) {
        // Push assistant's tool-call message into history
        messages.push({
          role: 'assistant',
          content: msg.content || '',
          tool_calls: msg.tool_calls,
        });

        // Execute each tool and push the result
        for (const tc of msg.tool_calls) {
          const fnName = tc.function?.name;
          let args = {};
          try {
            args = tc.function?.arguments ? JSON.parse(tc.function.arguments) : {};
          } catch {
            args = {};
          }

          const result = await executeCustomerTool(fnName, args, {
            bookerTimezone: tz,
            sessionId,
          });

          // Emit structured payload to frontend (for BookingCard rendering)
          const structured = { tool: fnName, result };
          toolOutputs.push(structured);
          res.write(`data: ${JSON.stringify({ toolOutput: structured })}\n\n`);

          messages.push({
            role: 'tool',
            tool_call_id: tc.id,
            name: fnName,
            content: JSON.stringify(result),
          });
        }

        // Loop again so the model can produce a natural-language answer using the tool result
        continue;
      }

      // No tool calls: stream the final content to client
      const finalText = msg.content || '';
      fullReply = finalText;

      // Simulate streaming by chunking the text (Groq non-streaming returned already)
      const chunks = finalText.match(/.{1,20}/gs) || [finalText];
      for (const c of chunks) {
        res.write(`data: ${JSON.stringify({ token: c })}\n\n`);
      }
      break;
    }

    res.write('data: [DONE]\n\n');
    res.end();

    // Persist conversation (skip trusted devices)
    if (sessionId && fullReply && !trustedDevice) {
      const ip = req.ip || req.connection?.remoteAddress || 'unknown';
      const device = req.headers['user-agent']?.includes('Mobile') ? 'mobile' : 'desktop';
      try {
        await Conversation.findOneAndUpdate(
          { sessionId },
          {
            $push: {
              messages: [
                { role: 'user', content: message.trim() },
                { role: 'assistant', content: fullReply },
              ],
            },
            $set: { updatedAt: new Date(), ip, device },
            $setOnInsert: { geo: req.headers['cf-ipcountry'] || 'Unknown', createdAt: new Date() },
          },
          { upsert: true },
        );
      } catch (e) {
        console.error('Conversation save error:', e.message);
      }
    }
  } catch (err) {
    console.error('Chat error:', err.message);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Something went wrong. Try again.' });
    } else {
      res.write(`data: ${JSON.stringify({ error: 'Something went wrong.' })}\n\n`);
      res.end();
    }
  }
});

export default router;
