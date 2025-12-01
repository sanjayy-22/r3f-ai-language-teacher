const { create } = require("zustand");

export const teachers = ["Nanami", "Naoki"];

// Load API settings from localStorage
const loadApiSettings = () => {
  if (typeof window === "undefined") return { apiProvider: "openai", apiKey: "" };
  try {
    const stored = localStorage.getItem("apiSettings");
    if (stored) {
      const parsed = JSON.parse(stored);
      return { apiProvider: parsed.apiProvider || "openai", apiKey: parsed.apiKey || "" };
    }
  } catch (e) {
    console.error("Error loading API settings:", e);
  }
  return { apiProvider: "openai", apiKey: "" };
};

// Load TTS provider from localStorage
const loadTtsProvider = () => {
  if (typeof window === "undefined") return "azure";
  try {
    const stored = localStorage.getItem("ttsProvider");
    if (stored) {
      return stored;
    }
  } catch (e) {
    console.error("Error loading TTS provider:", e);
  }
  return "azure";
};

const initialApiSettings = loadApiSettings();
const initialTtsProvider = loadTtsProvider();

export const useAITeacher = create((set, get) => ({
  messages: [],
  currentMessage: null,
  teacher: teachers[0],
  setTeacher: (teacher) => {
    set(() => ({
      teacher,
      messages: get().messages.map((message) => {
        message.audioPlayer = null; // New teacher, new Voice
        return message;
      }),
    }));
  },
  classroom: "default",
  setClassroom: (classroom) => {
    set(() => ({
      classroom,
    }));
  },
  loading: false,
  furigana: true,
  setFurigana: (furigana) => {
    set(() => ({
      furigana,
    }));
  },
  english: true,
  setEnglish: (english) => {
    set(() => ({
      english,
    }));
  },
  speech: "formal",
  setSpeech: (speech) => {
    set(() => ({
      speech,
    }));
  },
  ttsProvider: initialTtsProvider, // "azure" or "elevenlabs"
  setTtsProvider: (ttsProvider) => {
    set(() => ({
      ttsProvider,
    }));
    // Persist to localStorage
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("ttsProvider", ttsProvider);
      } catch (e) {
        console.error("Error saving TTS provider:", e);
      }
    }
  },
  apiProvider: initialApiSettings.apiProvider, // "openai" or "openrouter"
  setApiProvider: (apiProvider) => {
    set(() => ({
      apiProvider,
    }));
    // Persist to localStorage
    if (typeof window !== "undefined") {
      try {
        const current = get();
        localStorage.setItem(
          "apiSettings",
          JSON.stringify({ apiProvider, apiKey: current.apiKey })
        );
      } catch (e) {
        console.error("Error saving API settings:", e);
      }
    }
  },
  apiKey: initialApiSettings.apiKey,
  setApiKey: (apiKey) => {
    set(() => ({
      apiKey,
    }));
    // Persist to localStorage
    if (typeof window !== "undefined") {
      try {
        const current = get();
        localStorage.setItem(
          "apiSettings",
          JSON.stringify({ apiProvider: current.apiProvider, apiKey })
        );
      } catch (e) {
        console.error("Error saving API settings:", e);
      }
    }
  },
  askAI: async (question) => {
    if (!question) {
      return;
    }
    const message = {
      question,
      id: get().messages.length,
    };
    set(() => ({
      loading: true,
    }));

    const speech = get().speech;
    const apiProvider = get().apiProvider;
    const apiKey = get().apiKey;

    try {
      // Ask AI
      const res = await fetch(`/api/ai?question=${encodeURIComponent(question)}&speech=${speech}&provider=${apiProvider}&apiKey=${encodeURIComponent(apiKey || "")}`);
      
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || "Failed to get response from AI");
      }
      
      const data = await res.json();
      
      if (data.error) {
        throw new Error(data.error);
      }
      
      message.answer = data;
      message.speech = speech;

      set(() => ({
        currentMessage: message,
      }));

      set((state) => ({
        messages: [...state.messages, message],
        loading: false,
      }));
      get().playMessage(message);
    } catch (error) {
      console.error("Error asking AI:", error);
      // Create error message
      const errorMessage = {
        question,
        id: get().messages.length,
        answer: {
          english: "Error",
          japanese: [{ word: "エラー", reading: "えらー" }],
          grammarBreakdown: [{
            english: error.message || "Failed to get response from AI. Please check your API key.",
            japanese: [{ word: "エラー", reading: "えらー" }],
            chunks: []
          }]
        },
        speech,
        isError: true,
      };
      
      set((state) => ({
        messages: [...state.messages, errorMessage],
        loading: false,
      }));
    }
  },
  playMessage: async (message) => {
    set(() => ({
      currentMessage: message,
    }));

    if (!message.audioPlayer) {
      set(() => ({
        loading: true,
      }));
      // Get TTS
      const ttsProvider = get().ttsProvider;
      const audioRes = await fetch(
        `/api/tts?teacher=${get().teacher}&text=${encodeURIComponent(message.answer.japanese
          .map((word) => word.word)
          .join(" "))}&provider=${ttsProvider}`
      );
      const audio = await audioRes.blob();
      const visemes = JSON.parse(await audioRes.headers.get("visemes"));
      const audioUrl = URL.createObjectURL(audio);
      const audioPlayer = new Audio(audioUrl);

      message.visemes = visemes;
      message.audioPlayer = audioPlayer;
      message.audioPlayer.onended = () => {
        set(() => ({
          currentMessage: null,
        }));
      };
      set(() => ({
        loading: false,
        messages: get().messages.map((m) => {
          if (m.id === message.id) {
            return message;
          }
          return m;
        }),
      }));
    }

    message.audioPlayer.currentTime = 0;
    message.audioPlayer.play();
  },
  stopMessage: (message) => {
    message.audioPlayer.pause();
    set(() => ({
      currentMessage: null,
    }));
  },
}));
