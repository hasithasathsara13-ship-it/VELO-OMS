import { NextResponse } from "next/server";

function pcm16ToWav(pcmBuffer: Buffer, sampleRate = 24000, numChannels = 1, bitsPerSample = 16): Buffer {
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBuffer.length;
  const header = Buffer.alloc(44);

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmBuffer]);
}

/**
 * Cleans and transliterates common OMS English terms into natural Sri Lankan Sinhala phonetics
 * so Gemini 3.8 TTS speaks smoothly in a single authentic Sinhala voice without foreign accent jumps.
 */
function prepareSinhalaSpeech(raw: string): string {
  const replacements: [RegExp, string][] = [
    [/\bRs\.?\s*/gi, "රුපියල් "],
    [/(\d),(\d{3})\.00\b/g, "$1,$2"],
    [/(\d)\.00\b/g, "$1"],
    [/\bVelo\s*Brain\b/gi, "වෙලෝ බ්‍රේන්"],
    [/\bVelo\s*OMS\b/gi, "වෙලෝ ඕ එම් එස්"],
    [/\bVelo\.ai\b/gi, "වෙලෝ ඒ අයි"],
    [/\bOut\s+of\s+Stock\b/gi, "ස්ටොක් ඉවරයි"],
    [/\bLow\s+Stock\b/gi, "ස්ටොක් අඩුයි"],
    [/\bWhatsApp\b/gi, "වට්සැප්"],
    [/\bSinglish\b/gi, "සිංග්ලිෂ්"],
    [/\bEnglish\b/gi, "ඉංග්‍රීසි"],
    [/\bCOD\b/g, "සී ඕ ඩී"],
    [/\bP&L\b/gi, "ලාභ අලාභ"],
    [/\bCOGS\b/g, "නිෂ්පාදන වියදම"],
    [/\bAI\b/g, "ඒ අයි"],
    [/\bOrders\b/gi, "ඕඩර්ස්"],
    [/\bOrder\b/gi, "ඕඩර්"],
    [/\bDelivery\b/gi, "ඩිලිවරි"],
    [/\bDeliveries\b/gi, "ඩිලිවරි"],
    [/\bStock\b/gi, "ස්ටොක්"],
    [/\bProfit\b/gi, "ලාභය"],
    [/\bDomex\b/gi, "ඩොමෙක්ස්"],
    [/\bKoombiyo\b/gi, "කූඹියෝ"],
    [/\bPromptXP\b/gi, "ප්‍රොම්ප්ට් එක්ස් පී"],
    [/\bTrans\s*Express\b/gi, "ට්‍රාන්ස් එක්ස්ප්‍රස්"],
    [/\bGrasshoppers\b/gi, "ග්‍රාස්හොපර්ස්"],
    [/\bCertis\b/gi, "සර්ටිස්"],
    [/#/g, "අංක "],
  ];

  let text = raw;
  for (const [pattern, replacement] of replacements) {
    text = text.replace(pattern, replacement);
  }
  return text.replace(/\s+/g, " ").trim();
}

export async function POST(req: Request) {
  try {
    const { text, lang, voice } = (await req.json()) as {
      text?: string;
      lang?: string;
      voice?: string;
    };

    const cleanText = (text || "")
      .replace(/[*_`~]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 800);

    if (!cleanText) {
      return NextResponse.json({ error: "Text is required" }, { status: 400 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "GEMINI_API_KEY is not configured" }, { status: 500 });
    }

    const spokenText =
      lang === "si-LK"
        ? prepareSinhalaSpeech(cleanText)
        : lang === "ta-LK"
          ? cleanText.replace(/\bRs\.?\s*/gi, "ரூபாய் ").replace(/\.00\b/g, "")
          : cleanText.replace(/\bRs\.?\s*/gi, "Rupees ").replace(/\.00\b/g, "");

    const ttsModel = process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-tts";
    const allowedVoices = new Set(["Sulafat", "Aoede", "Leda", "Puck", "Kore", "Zephyr"]);
    const selectedVoice = voice && allowedVoices.has(voice) ? voice : "Sulafat";

    const languageCode =
      lang === "si-LK" ? "si-LK" : lang === "ta-LK" ? "ta-IN" : "en-US";

    // Send pure spoken text with explicit native languageCode (no English prefix that biases accent!)
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${ttsModel}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: spokenText }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              languageCode,
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: selectedVoice,
                },
              },
            },
          },
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json({ error: `Gemini TTS failed: ${errText}` }, { status: res.status });
    }

    const json = await res.json();
    const inlineData = json?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    if (!inlineData?.data) {
      return NextResponse.json({ error: "No audio returned from Gemini TTS" }, { status: 502 });
    }

    const rawBytes = Buffer.from(inlineData.data, "base64");
    const mime = String(inlineData.mimeType || "audio/wav").toLowerCase();

    const isRawPcm = mime.startsWith("audio/l16") || mime.startsWith("audio/pcm");
    const audioBuffer = isRawPcm
      ? pcm16ToWav(rawBytes, Number((mime.match(/rate=(\d+)/) || [])[1] || 24000))
      : rawBytes;
    const contentType = isRawPcm ? "audio/wav" : mime;

    return new NextResponse(new Uint8Array(audioBuffer), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "TTS generation error" },
      { status: 500 }
    );
  }
}
