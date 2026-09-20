import { GoogleGenAI, Type } from '@google/genai';
import {
  GenerateFormRequest,
  GeneratedFormDraft,
  GeneratedFormQuestion,
  QuestionTypes,
  QuestionType,
} from '@feedbacklab/shared';

const VALID_QUESTION_TYPES: QuestionType[] = [
  QuestionTypes.RATING,
  QuestionTypes.NPS,
  QuestionTypes.SINGLE_CHOICE,
  QuestionTypes.MULTIPLE_CHOICE,
  QuestionTypes.YES_NO,
  QuestionTypes.SHORT_TEXT,
  QuestionTypes.LONG_TEXT,
  QuestionTypes.DROPDOWN,
];

export interface FormGenerationResult {
  form: GeneratedFormDraft;
  provider: string;
  model: string;
}

export class AiFormService {
  /**
   * Generates a structured feedback form using Google Gemini API
   */
  public static async generateForm(params: GenerateFormRequest): Promise<FormGenerationResult> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.trim().length < 10) {
      const error: any = new Error('Gemini AI is not configured.');
      error.code = 'AI_NOT_CONFIGURED';
      error.statusCode = 503;
      throw error;
    }

    const {
      topic,
      audience = 'All active users',
      goal = 'Collect actionable feedback to improve user experience',
      questionCount = 7,
      style = 'balanced',
    } = params;

    if (!topic || !topic.trim()) {
      const error: any = new Error('Form topic or purpose is required.');
      error.code = 'INVALID_REQUEST';
      error.statusCode = 400;
      throw error;
    }

    const requestedModel = process.env.GEMINI_MODEL || 'gemini-3.6-flash';
    const modelsToTry = [requestedModel, 'gemini-3.6-flash', 'gemini-3.8-flash'].filter(
      (m, idx, self) => self.indexOf(m) === idx
    );

    const ai = new GoogleGenAI({ apiKey });

    const systemInstruction = `You are FeedbackLab's professional feedback-form designer.
Create a concise, unbiased feedback form based on the user's stated research goal.
The form must help a product team collect actionable feedback.

Rules:
- Do not ask irrelevant questions.
- Avoid duplicate questions.
- Avoid leading questions.
- Avoid double-barreled questions.
- Prefer clear and concise wording.
- Use the most appropriate question type:
  * "rating" (1-5 star scale for satisfaction or ease of use)
  * "nps" (0-10 Net Promoter Score - use ONLY if explicitly appropriate for general loyalty/recommendation)
  * "single_choice" (radio select for mutually exclusive choices)
  * "multiple_choice" (checkboxes for multi-select options)
  * "yes_no" (boolean confirmation)
  * "short_text" (single line text)
  * "long_text" (multi-line open narrative feedback)
  * "dropdown" (select menu for categorized lists)
- Use NPS only when appropriate for loyalty/recommendation; do not default to it.
- Do not collect unnecessary personal information.
- For choice/dropdown questions, generate 4-8 clear, distinct, mutually exclusive options.
- Mix quantitative and qualitative questions appropriately.
- Respect the requested question count (generate approximately ${questionCount} questions).
- Question style requested: "${style}".
- Do not make every question required (core ratings/choice questions required, open text optional).
- Return only the requested structured form schema.`;

    const prompt = `Form Topic / Purpose:
${topic}

Target Audience:
${audience}

Goal / Information to Learn:
${goal}

Desired Number of Questions:
${questionCount}

Question Style:
${style}`;

    let lastError: Error | null = null;

    for (const modelName of modelsToTry) {
      try {
        // Attempt generation with retry up to 2 times
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            const currentPrompt =
              attempt === 1
                ? prompt
                : `${prompt}\n\nIMPORTANT: The previous attempt had validation issues. Ensure title is non-empty, exactly ${questionCount} questions, valid question types, and non-empty options for choice questions.`;

            const response = await ai.models.generateContent({
              model: modelName,
              contents: currentPrompt,
              config: {
                systemInstruction,
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    description: { type: Type.STRING },
                    questions: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          type: {
                            type: Type.STRING,
                            enum: [
                              'rating',
                              'nps',
                              'single_choice',
                              'multiple_choice',
                              'yes_no',
                              'short_text',
                              'long_text',
                              'dropdown',
                            ],
                          },
                          title: { type: Type.STRING },
                          description: { type: Type.STRING },
                          required: { type: Type.BOOLEAN },
                          options: {
                            type: Type.ARRAY,
                            items: {
                              type: Type.OBJECT,
                              properties: {
                                label: { type: Type.STRING },
                                value: { type: Type.STRING },
                              },
                              required: ['label', 'value'],
                            },
                          },
                        },
                        required: ['type', 'title', 'required'],
                      },
                    },
                  },
                  required: ['title', 'description', 'questions'],
                },
              },
            });

            const text = response.text;
            if (!text) {
              throw new Error('Gemini returned an empty response.');
            }

            const rawJson = JSON.parse(text.trim());
            const validated = this.validateAndNormalizeFormDraft(rawJson, questionCount);

            return {
              form: validated,
              provider: 'gemini',
              model: modelName,
            };
          } catch (attemptErr: any) {
            lastError = attemptErr;
            const errStr = String(attemptErr?.message || '');
            if (errStr.includes('429') || errStr.includes('404') || errStr.includes('quota') || errStr.includes('Quota')) {
              break; // Switch to next model immediately
            }
            if (attempt === 1) {
              await new Promise((r) => setTimeout(r, 600));
            }
          }
        }
      } catch (modelErr: any) {
        lastError = modelErr;
        console.warn(`Gemini generation failed on model ${modelName}:`, modelErr?.message || modelErr);
      }
    }

    const lastErrMsg = String(lastError?.message || '');
    const isRateLimit =
      lastErrMsg.includes('429') ||
      lastErrMsg.includes('RESOURCE_EXHAUSTED') ||
      lastErrMsg.includes('Quota exceeded') ||
      lastErrMsg.includes('quota');

    const error: any = new Error(
      isRateLimit
        ? 'AI generation rate limit reached. Try again in a few moments.'
        : lastError?.message
        ? `Unable to generate a valid form: ${lastError.message}`
        : 'AI generation failed.'
    );
    error.code = isRateLimit ? 'RATE_LIMITED' : 'AI_GENERATION_FAILED';
    error.statusCode = isRateLimit ? 429 : 500;
    throw error;
  }

  /**
   * Strict server-side validation and normalization of the generated draft
   */
  public static validateAndNormalizeFormDraft(raw: any, requestedCount: number): GeneratedFormDraft {
    if (!raw || typeof raw !== 'object') {
      throw new Error('Generated output is not a valid object.');
    }

    const title = typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : 'Feedback Survey';
    const description =
      typeof raw.description === 'string' && raw.description.trim()
        ? raw.description.trim()
        : 'Please share your feedback with us.';

    if (!Array.isArray(raw.questions) || raw.questions.length === 0) {
      throw new Error('Generated form must contain at least 1 question.');
    }

    const seenTitles = new Set<string>();
    const normalizedQuestions: GeneratedFormQuestion[] = [];

    for (const q of raw.questions) {
      if (!q || typeof q !== 'object') continue;

      const qTitle = typeof q.title === 'string' ? q.title.trim() : '';
      if (!qTitle) {
        throw new Error('Question title cannot be empty.');
      }

      const lowerTitle = qTitle.toLowerCase();
      if (seenTitles.has(lowerTitle)) {
        // Skip exact duplicate question titles
        continue;
      }
      seenTitles.add(lowerTitle);

      const rawType = String(q.type || '').toLowerCase();
      let type: QuestionType = QuestionTypes.SHORT_TEXT;

      if (VALID_QUESTION_TYPES.includes(rawType as QuestionType)) {
        type = rawType as QuestionType;
      } else if (rawType === 'scale' || rawType === 'score') {
        type = QuestionTypes.RATING;
      } else if (rawType === 'choice' || rawType === 'radio') {
        type = QuestionTypes.SINGLE_CHOICE;
      } else if (rawType === 'checkbox' || rawType === 'multi') {
        type = QuestionTypes.MULTIPLE_CHOICE;
      } else if (rawType === 'boolean') {
        type = QuestionTypes.YES_NO;
      } else if (rawType === 'text') {
        type = QuestionTypes.LONG_TEXT;
      }

      const isRequired = typeof q.required === 'boolean' ? q.required : Boolean(q.isRequired);
      const qDesc = typeof q.description === 'string' && q.description.trim() ? q.description.trim() : null;

      let options: string[] = [];
      if (
        type === QuestionTypes.SINGLE_CHOICE ||
        type === QuestionTypes.MULTIPLE_CHOICE ||
        type === QuestionTypes.DROPDOWN
      ) {
        if (Array.isArray(q.options)) {
          options = q.options
            .map((opt: any) => {
              if (typeof opt === 'string') return opt.trim();
              if (typeof opt === 'object' && opt !== null) {
                return String(opt.label || opt.value || '').trim();
              }
              return '';
            })
            .filter(Boolean);
        }

        // If choice question has no options or fewer than 2, generate realistic default choices
        if (options.length < 2) {
          options = ['Option 1', 'Option 2', 'Option 3', 'Other'];
        }
      }

      const settings: Record<string, any> = {};
      if (type === QuestionTypes.RATING) {
        settings.max = 5;
      } else if (type === QuestionTypes.NPS) {
        settings.minLabel = '0 - Not likely';
        settings.maxLabel = '10 - Extremely likely';
      }

      normalizedQuestions.push({
        type,
        title: qTitle,
        description: qDesc,
        isRequired,
        options,
        settings,
      });
    }

    if (normalizedQuestions.length === 0) {
      throw new Error('No valid questions could be extracted from AI output.');
    }

    return {
      title,
      description,
      questions: normalizedQuestions,
    };
  }
}
