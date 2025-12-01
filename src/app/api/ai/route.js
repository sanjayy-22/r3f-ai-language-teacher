import OpenAI from "openai";

const formalExample = {
  japanese: [
    { word: "日本", reading: "にほん" },
    { word: "に" },
    { word: "住んで", reading: "すんで" },
    { word: "います" },
    { word: "か" },
    { word: "?" },
  ],
  grammarBreakdown: [
    {
      english: "Do you live in Japan?",
      japanese: [
        { word: "日本", reading: "にほん" },
        { word: "に" },
        { word: "住んで", reading: "すんで" },
        { word: "います" },
        { word: "か" },
        { word: "?" },
      ],
      chunks: [
        {
          japanese: [{ word: "日本", reading: "にほん" }],
          meaning: "Japan",
          grammar: "Noun",
        },
        {
          japanese: [{ word: "に" }],
          meaning: "in",
          grammar: "Particle",
        },
        {
          japanese: [{ word: "住んで", reading: "すんで" }, { word: "います" }],
          meaning: "live",
          grammar: "Verb + て form + います",
        },
        {
          japanese: [{ word: "か" }],
          meaning: "question",
          grammar: "Particle",
        },
        {
          japanese: [{ word: "?" }],
          meaning: "question",
          grammar: "Punctuation",
        },
      ],
    },
  ],
};

const casualExample = {
  japanese: [
    { word: "日本", reading: "にほん" },
    { word: "に" },
    { word: "住んで", reading: "すんで" },
    { word: "いる" },
    { word: "の" },
    { word: "?" },
  ],
  grammarBreakdown: [
    {
      english: "Do you live in Japan?",
      japanese: [
        { word: "日本", reading: "にほん" },
        { word: "に" },
        { word: "住んで", reading: "すんで" },
        { word: "いる" },
        { word: "の" },
        { word: "?" },
      ],
      chunks: [
        {
          japanese: [{ word: "日本", reading: "にほん" }],
          meaning: "Japan",
          grammar: "Noun",
        },
        {
          japanese: [{ word: "に" }],
          meaning: "in",
          grammar: "Particle",
        },
        {
          japanese: [{ word: "住んで", reading: "すんで" }, { word: "いる" }],
          meaning: "live",
          grammar: "Verb + て form + いる",
        },
        {
          japanese: [{ word: "の" }],
          meaning: "question",
          grammar: "Particle",
        },
        {
          japanese: [{ word: "?" }],
          meaning: "question",
          grammar: "Punctuation",
        },
      ],
    },
  ],
};

export async function GET(req) {
  const speech = req.nextUrl.searchParams.get("speech") || "formal";
  let provider = req.nextUrl.searchParams.get("provider") || "openai";
  const userApiKey = req.nextUrl.searchParams.get("apiKey") || "";
  
  if (!userApiKey) {
    const hasOpenRouterKey = process.env["OPENROUTER_API_KEY"];
    const hasOpenAIKey = process.env["OPENAI_API_KEY"];
    
    if (provider === "openai" && !hasOpenAIKey && hasOpenRouterKey) {
      provider = "openrouter";
    } else if (provider === "openrouter" && !hasOpenRouterKey && hasOpenAIKey) {
      provider = "openai";
    }
  }
  
  const apiKey = userApiKey || (provider === "openrouter" 
    ? process.env["OPENROUTER_API_KEY"] 
    : process.env["OPENAI_API_KEY"]);
  
  if (!apiKey) {
    return Response.json(
      { error: "API key is required. Please set OPENAI_API_KEY or OPENROUTER_API_KEY in your .env file." },
      { status: 400 }
    );
  }

  const speechExample = speech === "formal" ? formalExample : casualExample;

  let openai;
  if (provider === "openrouter") {
    openai = new OpenAI({
      apiKey: apiKey,
      baseURL: "https://openrouter.ai/api/v1",
      defaultHeaders: {
        "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
        "X-Title": "R3F AI Language Teacher",
      },
    });
  } else {
    openai = new OpenAI({
      apiKey: apiKey,
    });
  }

  let chatCompletion;
  try {
    chatCompletion = await openai.chat.completions.create({
      messages: [
        {
          role: "system",
          content: `You are a Japanese language teacher. 
Your student asks you how to say something from english to japanese.
You should respond with: 
- english: the english version ex: "Do you live in Japan?"
- japanese: the japanese translation in split into words ex: ${JSON.stringify(
            speechExample.japanese
          )}
- grammarBreakdown: an explanation of the grammar structure per sentence ex: ${JSON.stringify(
            speechExample.grammarBreakdown
          )}
`,
        },
      {
        role: "system",
        content: `You always respond with a JSON object with the following format: 
        {
          "english": "",
          "japanese": [{
            "word": "",
            "reading": ""
          }],
          "grammarBreakdown": [{
            "english": "",
            "japanese": [{
              "word": "",
              "reading": ""
            }],
            "chunks": [{
              "japanese": [{
                "word": "",
                "reading": ""
              }],
              "meaning": "",
              "grammar": ""
            }]
          }]
        }`,
      },
      {
        role: "user",
        content: `How to say ${
          req.nextUrl.searchParams.get("question") ||
          "Have you ever been to Japan?"
        } in Japanese in ${speech} speech?`,
      },
      ],
      model: provider === "openrouter" 
        ? "openai/gpt-oss-20b:free"
        : "gpt-3.5-turbo",
      response_format: {
        type: "json_object",
      },
    });
  } catch (error) {
    console.error("API Error:", error);
    return Response.json(
      { 
        error: error.message || "Failed to get response from AI. Please check your API key and try again." 
      },
      { status: 500 }
    );
  }
  
  try {
    const content = chatCompletion.choices[0].message.content;
    console.log(content);
    return Response.json(JSON.parse(content));
  } catch (error) {
    console.error("Error parsing AI response:", error);
    return Response.json(
      { error: "Failed to parse AI response. Please try again." },
      { status: 500 }
    );
  }
}
