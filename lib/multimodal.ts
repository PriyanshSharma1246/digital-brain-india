export type ChatImageAttachment = {
  dataUrl: string;
  mimeType: string;
  fileName: string;
  base64: string;
};

export function parseImageAttachment(input: unknown): ChatImageAttachment | null {
  if (typeof input !== "string" || !input.startsWith("data:")) {
    return null;
  }

  const match = input.match(/^data:(image\/([a-zA-Z0-9.+-]+));base64,(.+)$/i);
  if (!match) {
    return null;
  }

  return {
    dataUrl: input,
    mimeType: match[1],
    fileName: "uploaded-image",
    base64: match[3],
  };
}

/**
 * Detects whether a user message explicitly asks the assistant to analyze an
 * uploaded image (e.g. "What crop is this?", "Identify this plant", "What's
 * wrong with this crop?"). When YES, the image is the PRIMARY subject and the
 * assistant should look closely at it. When NO, the image is merely
 * supplementary context and must NOT become the focus of the answer.
 *
 * IMPORTANT: pass the user's raw question (not the whole assembled prompt),
 * so words in the agent system prompt (like "identify") cannot cause false
 * positives.
 */
export function needsImageAnalysis(message: string): boolean {
  const text = message.toLowerCase();
  const patterns: RegExp[] = [
    // "What/Which crop|plant|disease ... is/are this/it?" (object identification)
    /\b(what|which)\s+(crop|plant|leaf|disease|pest|insect|fungus|flower|species|seed)[^?]{0,30}?\b(is|are|does)\s+(this|it)\b/i,
    // "What is this (crop)?" / "What are these?"
    /\bwhat\s+(is|are)\s+(this|that|it|these|those)\b/i,
    // "Identify this crop" / "Can you identify..." (object analysis context, NOT "identify the user intent")
    /\bidentif(y|ied|ication|ying)\b(?!\s+(the\s+)?(user|intent|query|question|request|problem)\b)/i,
    // "What's in this image/photo?" / "What's wrong in this..."
    /\bwhat['’]?s\s+(going\s+on|in|shown|happening)\s+in\s+(this|the)\s+(image|photo|picture|leaf)\b/i,
    // "What does this image show/look like?"
    /\bwhat\s+does\s+(this|the)\s+(image|photo|picture|leaf)\s+(show|look\s+like|contain)\b/i,
    // "Is this a crop/plant/disease?"
    /\b(is|are)\s+this\s+(a\s+|an\s+)?(crop|plant|disease|pest|leaf)\b/i,
    // "Look at this image" / "See this photo"
    /\b(look|see|check)\s+at\s+(this|the)\s+(image|photo|picture|pic|leaf|crop)\b/i,
    // "This image shows..." / "This leaf looks like..."
    /\b(this|the)\s+(image|photo|picture|pic|leaf)\s+(shows|looks\s+like)\b/i,
    // "Classify this..."
    /\bclassify\s+this\s+(image|photo|picture|leaf|plant|seed)\b/i,
    // "Describe this image/plant"
    /\bdescribe\s+(this|the)\s+(image|photo|picture|leaf|plant)\b/i,
    // "What's wrong with my maize/crop?" (diagnosis from photo)
    /\bwhat['’]?(s| is)?\s+wrong\s+(is\s+|)(with|in)\s+(my|this|the)\s+(crop|plant|maize|wheat|rice)\b/i,
    // "What disease/pest is on this leaf/plant?" (diagnosis from photo)
    /\bwhat\s+(disease|pest|insect|problem|disorder)\s+(is|are)\s+(on|in|affecting)\s+(this|the|my)\s+(leaf|plant|crop|field|image)\b/i,
    // "Which plant is this?" (variant)
    /\bwhich\s+(crop|plant|leaf|disease)\b[^?]{0,20}?\b(is|does)\s+this\b/i,
  ];
  return patterns.some((re) => re.test(text));
}

/**
 * Builds the multimodal prompt sent to the model.
 *
 * @param message      The assembled text prompt (agent, tools, RAG, history,
 *                     and user question) — passed through as "User request".
 * @param image        Optional uploaded image.
 * @param userQuestion The user's raw question (used ONLY to decide whether the
 *                     image is the subject of the question). Falls back to
 *                     `message` when omitted.
 */
export function buildMultimodalPrompt(
  message: string,
  image?: ChatImageAttachment | null,
  userQuestion?: string,
) {
  const imageIsQuestion = needsImageAnalysis(userQuestion ?? message);

  const instructions = imageIsQuestion
    ? [
        "You are analyzing an uploaded image in the India Digital Brain chat experience.",
        "Describe the image clearly and concisely, then answer the user's specific question.",
        "If the image contains readable text, transcribe it accurately.",
        "If it contains a document, screenshot, chart, leaf, crop or form, summarize the most important details.",
        "When identifying a crop or plant, state confidence (e.g. 'Likely maize. Confidence: moderate').",
      ]
    : [
        "An image has been uploaded as additional context.",
        "Answer the user's question directly. Do NOT describe or report on the image unless it is directly relevant to the question.",
        "Use the image only as supporting context when it genuinely helps answer the user's question.",
        "Do not guess details the user did not ask for (e.g. crop health, pests, schemes) unless they are directly requested.",
        "If the image is not needed to answer the question, ignore it entirely.",
        "If you need more information to answer (e.g. location, crop name), say what you need concisely.",
      ];

  const promptText = [
    ...instructions,
    message ? `User request: ${message}` : "User request: Please analyze this image.",
  ].join("\n");

  if (!image) {
    return {
      promptText,
      parts: [{ text: promptText }],
    };
  }

  return {
    promptText,
    parts: [
      {
        text: promptText,
      },
      {
        inlineData: {
          mimeType: image.mimeType,
          data: image.base64,
        },
      },
    ],
  };
}
