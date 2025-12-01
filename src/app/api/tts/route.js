import * as sdk from "microsoft-cognitiveservices-speech-sdk";
import { PassThrough } from "stream";

export async function GET(req) {
  const provider = req.nextUrl.searchParams.get("provider") || "azure";
  const teacher = req.nextUrl.searchParams.get("teacher") || "Nanami";
  const text = req.nextUrl.searchParams.get("text") || "I'm excited to try text to speech";

  let actualProvider = provider;
  if (provider === "azure") {
    const hasAzureKey = process.env["SPEECH_KEY"] && process.env["SPEECH_REGION"];
    const hasElevenLabsKey = process.env["ELEVENLABS_API_KEY"];
    
    if (!hasAzureKey && hasElevenLabsKey) {
      actualProvider = "elevenlabs";
    }
  } else if (provider === "elevenlabs") {
    const hasElevenLabsKey = process.env["ELEVENLABS_API_KEY"];
    const hasAzureKey = process.env["SPEECH_KEY"] && process.env["SPEECH_REGION"];
    
    if (!hasElevenLabsKey && hasAzureKey) {
      actualProvider = "azure";
    }
  }

  if (actualProvider === "elevenlabs") {
    return handleElevenLabs(text, teacher);
  } else {
    return handleAzure(text, teacher);
  }
}

async function handleAzure(text, teacher) {
  const speechKey = process.env["SPEECH_KEY"];
  const speechRegion = process.env["SPEECH_REGION"];

  if (!speechKey || !speechRegion) {
    return new Response(
      JSON.stringify({ error: "Azure Speech credentials not found. Please set SPEECH_KEY and SPEECH_REGION in .env file." }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const speechConfig = sdk.SpeechConfig.fromSubscription(speechKey, speechRegion);
  speechConfig.speechSynthesisVoiceName = `ja-JP-${teacher}Neural`;

  const speechSynthesizer = new sdk.SpeechSynthesizer(speechConfig);
  const visemes = [];
  speechSynthesizer.visemeReceived = function (s, e) {
    visemes.push([e.audioOffset / 10000, e.visemeId]);
  };

  const audioStream = await new Promise((resolve, reject) => {
    speechSynthesizer.speakTextAsync(
      text,
      (result) => {
        const { audioData } = result;
        speechSynthesizer.close();

        const bufferStream = new PassThrough();
        bufferStream.end(Buffer.from(audioData));
        resolve(bufferStream);
      },
      (error) => {
        console.log(error);
        speechSynthesizer.close();
        reject(error);
      }
    );
  });

  const response = new Response(audioStream, {
    headers: {
      "Content-Type": "audio/mpeg",
      "Content-Disposition": `inline; filename=tts.mp3`,
      Visemes: JSON.stringify(visemes),
    },
  });

  return response;
}

async function handleElevenLabs(text, teacher) {
  const apiKey = process.env["ELEVENLABS_API_KEY"];

  if (!apiKey) {
    return new Response(
      JSON.stringify({ error: "ElevenLabs API key not found. Please set ELEVENLABS_API_KEY in .env file." }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const voiceMap = {
    Nanami: process.env["ELEVENLABS_VOICE_NANAMI"] || "21m00Tcm4TlvDq8ikWAM",
    Naoki: process.env["ELEVENLABS_VOICE_NAOKI"] || "pNInz6obpgDQGcFmaJgB",
  };

  const voiceId = voiceMap[teacher] || voiceMap.Nanami;

  try {
    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
      method: "POST",
      headers: {
        Accept: "audio/mpeg",
        "Content-Type": "application/json",
        "xi-api-key": apiKey,
      },
      body: JSON.stringify({
        text: text,
        model_id: "eleven_multilingual_v2",
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75,
        },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("ElevenLabs API Error:", errorText);
      return new Response(
        JSON.stringify({ error: `ElevenLabs API error: ${response.status} ${errorText}` }),
        { status: response.status, headers: { "Content-Type": "application/json" } }
      );
    }

    const audioBuffer = await response.arrayBuffer();
    const bufferStream = new PassThrough();
    bufferStream.end(Buffer.from(audioBuffer));

    const visemes = [];

    return new Response(bufferStream, {
      headers: {
        "Content-Type": "audio/mpeg",
        "Content-Disposition": `inline; filename=tts.mp3`,
        Visemes: JSON.stringify(visemes),
      },
    });
  } catch (error) {
    console.error("ElevenLabs Error:", error);
    return new Response(
      JSON.stringify({ error: `Failed to generate speech: ${error.message}` }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}
