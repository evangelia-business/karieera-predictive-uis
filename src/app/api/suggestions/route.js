// API endpoint for generating AI-powered contextual suggestions
import { Ollama } from 'ollama';
import {
  getInitialSuggestions,
  getThemeBasedSuggestions
} from '../../utils/suggestionPatterns.js';

const ollama = new Ollama();

/**
 * Generates contextual follow-up questions using Ollama AI
 * Only uses last 2-3 conversations to avoid stale context
 */
async function generateOllamaSuggestions(context) {
  const { previousQuestion, previousAnswer, conversationHistory } = context;

  try {
    // Only use last 2-3 conversations for fresh context
    const recentHistory = conversationHistory?.slice(-3) || [];

    // Build conversation history context (recent only)
    let historyContext = '';
    if (recentHistory.length > 0) {
      historyContext = '\nRecent Conversation:\n';
      recentHistory.forEach((entry, index) => {
        historyContext += `${index + 1}. Q: ${entry.question}\n   A: ${entry.answer.substring(0, 150)}...\n`;
      });
    }

    const prompt = `You are an AI assistant helping generate contextual follow-up questions.
Based on the MOST RECENT conversation below, generate 4 relevant follow-up questions that naturally continue the current topic.

${historyContext}
${previousQuestion ? `\nMost Recent Question: ${previousQuestion}` : 'This is the start of the conversation.'}
${previousAnswer ? `Most Recent Answer: ${previousAnswer.substring(0, 200)}...` : ''}

IMPORTANT: Focus ONLY on the current topic from the most recent question/answer. Ignore older conversation topics.

Generate 4 diverse, interesting follow-up questions that:
1. Are directly related to the CURRENT topic (not old topics)
2. Progress naturally from beginner to more advanced
3. Explore different aspects of the CURRENT subject

Return ONLY a JSON array with this exact format:
[
  {"question": "...", "confidence": 0.95},
  {"question": "...", "confidence": 0.92},
  {"question": "...", "confidence": 0.90},
  {"question": "...", "confidence": 0.88}
]

Important: Return ONLY the JSON array, no other text.`;

    const response = await ollama.generate({
      model: 'llama3.2',
      prompt: prompt,
      stream: false,
      options: {
        temperature: 0.7,
        top_p: 0.9,
      }
    });

    // Parse the response and add icons
    const questions = JSON.parse(response.response);
    const icons = ['💡', '🔍', '🎯', '📚'];

    return questions.map((q, i) => ({
      question: q.question,
      icon: icons[i],
      confidence: q.confidence
    }));
  } catch (error) {
    console.error('Ollama generation failed:', error);
    // Fallback to pattern matching
    return null;
  }
}

/**
 * Generates pattern-based suggestions (fallback when Ollama unavailable)
 * Uses only recent context to avoid stale suggestions
 */
function generatePatternBasedSuggestions(context) {
  const { previousQuestion, previousAnswer } = context;

  // Initial suggestions (no context)
  if (!previousQuestion) {
    return getInitialSuggestions();
  }

  // Get theme-based suggestions using ONLY the most recent Q&A
  return getThemeBasedSuggestions(previousQuestion, previousAnswer);
}

export async function POST(req) {
  try {
    const body = await req.json();
    const { previousQuestion, previousAnswer, conversationHistory } = body;

    // Try to generate suggestions using Ollama first
    let suggestions = await generateOllamaSuggestions({
      previousQuestion,
      previousAnswer,
      conversationHistory
    });

    let source = 'ollama';

    // If Ollama fails, fallback to pattern matching
    if (!suggestions) {
      source = 'pattern-matching';
      suggestions = generatePatternBasedSuggestions({
        previousQuestion,
        previousAnswer,
        conversationHistory
      });
    }

    return Response.json({
      suggestions,
      timestamp: Date.now(),
      source
    });

  } catch (error) {
    console.error('Error generating suggestions:', error);
    return Response.json(
      { error: 'Failed to generate suggestions' },
      { status: 500 }
    );
  }
}

// Support GET for initial suggestions (no context)
export async function GET() {
  const suggestions = getInitialSuggestions();

  return Response.json({
    suggestions,
    timestamp: Date.now(),
    source: 'initial'
  });
}
