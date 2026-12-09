import { GoogleGenAI, Type } from '@google/genai';
import type { SuggestResponse } from '../../shared/types.ts';
import { scaleSeconds } from '../../shared/timeUtils.ts';
import { cleanText, getMaxSlides, validateSlideInput } from '../../shared/validation.ts';

export function generateMockOutline(
  topic: string,
  audience: string,
  durationMinutes: number
): SuggestResponse['slides'] {
  const cleanTopic = cleanText(topic) || 'Presentation Topic';
  const cleanAudience = cleanText(audience) || 'Audience';
  const maxSlides = getMaxSlides(durationMinutes);

  const rawSlides = [
    {
      title: `Opening Hook: ${cleanTopic}`.slice(0, 120),
      bullets: [
        `Why ${cleanTopic} matters right now for ${cleanAudience}`.slice(0, 200),
        'Quick roadmap of what we will cover together',
      ],
      notes: `Welcome ${cleanAudience} and frame the central question clearly before diving into details.`,
      seconds: 45,
    },
    {
      title: 'Context & Core Problem',
      bullets: [
        `Current challenges surrounding ${cleanTopic}`.slice(0, 200),
        'Evidence and baseline observations',
        'Key constraints we need to address',
      ],
      notes: 'Keep this grounded in one concrete example that resonates with the audience.',
      seconds: 90,
    },
    {
      title: 'Key Insights & Approach',
      bullets: [
        `Primary mechanism or framework behind ${cleanTopic}`.slice(0, 200),
        'Step-by-step walkthrough of how the pieces connect',
        'Trade-offs considered along the way',
      ],
      notes: 'Pace deliberately through the main concept and pause briefly after the second bullet.',
      seconds: 120,
    },
    {
      title: 'Evidence, Demo, or Case Study',
      bullets: [
        'Measured outcomes and observable impact',
        `Practical takeaway tailored for ${cleanAudience}`.slice(0, 200),
      ],
      notes: 'Show concrete numbers or a short example rather than reading bullet points verbatim.',
      seconds: 90,
    },
    {
      title: 'Key Takeaways & Next Steps',
      bullets: [
        `Three crisp points to remember about ${cleanTopic}`.slice(0, 200),
        'Immediate action item or open discussion prompt',
      ],
      notes: 'Summarize concisely and transition smoothly into questions.',
      seconds: 60,
    },
    {
      title: 'Q&A and Discussion',
      bullets: [
        `Invite questions from ${cleanAudience}`.slice(0, 200),
        'Clarify assumptions and follow-up resources',
      ],
      notes: 'Repeat each audience question aloud before answering so everyone can follow.',
      seconds: 45,
    },
  ];

  // Respect slide-count limit (e.g. if durationMinutes is 1, maxSlides is 12 so 6 fits;
  // for very short durations or tight budgets, scaleSeconds trims if needed)
  const capped = rawSlides.slice(0, Math.max(1, maxSlides));
  return scaleSeconds(capped, durationMinutes);
}

export async function suggestOutline(
  topic: string,
  audience: string,
  durationMinutes: number
): Promise<SuggestResponse> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      source: 'mock',
      slides: generateMockOutline(topic, audience, durationMinutes),
    };
  }

  const modelId = process.env.GEMINI_MODEL?.trim() || 'gemini-4-hydrogen';
  const maxSlides = getMaxSlides(durationMinutes);
  const desiredCount = Math.min(maxSlides, Math.max(4, Math.min(8, Math.round(durationMinutes * 0.6) + 3)));

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const prompt = [
    `Create a structured presentation outline and speaker timing plan.`,
    `Topic: ${topic}`,
    `Target audience: ${audience}`,
    `Total duration: ${durationMinutes} minutes (${durationMinutes * 60} seconds).`,
    `Generate ${desiredCount} slides (no more than ${maxSlides} slides).`,
    `Each slide must have: title (max 120 chars), bullets (2 to 4 concise strings, each max 200 chars), notes (speaker guidance max 400 chars), and seconds (integer >= 5).`,
    `Make the sum of seconds approximately ${durationMinutes * 60}.`,
  ].join('\n');

  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;

  try {
    const geminiPromise = ai.models.generateContent({
      model: modelId,
      contents: prompt,
      config: {
        systemInstruction:
          'You are a versatile presentation planning coach for professionals, founders, teams, educators, creators, and speakers. Return only valid JSON matching the schema.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              bullets: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              notes: { type: Type.STRING },
              seconds: { type: Type.INTEGER },
            },
            required: ['title', 'bullets', 'notes', 'seconds'],
          },
        },
      },
    });

    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      timeoutHandle = setTimeout(() => {
        reject(new Error('Gemini request timed out after 15 seconds'));
      }, 15000);
    });

    const response = await Promise.race([geminiPromise, timeoutPromise]);
    if (timeoutHandle) clearTimeout(timeoutHandle);

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      throw new Error('Empty response from Gemini');
    }

    const parsed = JSON.parse(rawText);
    if (!Array.isArray(parsed) || parsed.length === 0 || parsed.length > maxSlides) {
      throw new Error('Parsed outline did not satisfy slide array constraints');
    }

    const validatedSlides: SuggestResponse['slides'] = [];
    for (let i = 0; i < parsed.length; i++) {
      const candidate = parsed[i];
      const check = validateSlideInput(
        {
          title: candidate?.title,
          bullets: Array.isArray(candidate?.bullets) ? candidate.bullets : [],
          notes: typeof candidate?.notes === 'string' ? candidate.notes : '',
          seconds: candidate?.seconds,
          presenter: '',
        },
        i
      );
      if (!check.ok) {
        throw new Error(`Gemini slide ${i + 1} failed validation: ${check.failure.message}`);
      }
      validatedSlides.push({
        title: check.data.title,
        bullets: check.data.bullets,
        notes: check.data.notes,
        seconds: check.data.seconds,
      });
    }

    const scaled = scaleSeconds(validatedSlides, durationMinutes);
    return {
      source: 'gemini',
      slides: scaled,
    };
  } catch (err) {
    if (timeoutHandle) clearTimeout(timeoutHandle);
    console.warn('[suggestService] Falling back to labelled mock generator:', (err as Error).message);
    return {
      source: 'mock',
      slides: generateMockOutline(topic, audience, durationMinutes),
    };
  }
}
