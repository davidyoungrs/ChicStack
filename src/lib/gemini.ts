import { GoogleGenAI, Type } from "@google/genai";
import { ClothingItem, OutfitSuggestion } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });
export { ai };

export async function analyzeClothingImage(base64Image: string): Promise<Partial<ClothingItem>> {
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: {
      parts: [
        { inlineData: { mimeType: "image/jpeg", data: base64Image } },
        { text: "Analyze this clothing item. Return a JSON object with: name (short, descriptive), category (one of: top, bottom, shoes, outerwear, accessory), color (primary color), tags (array of keywords like 'casual', 'formal', 'patterned'), weatherSuitability (array of keywords like 'sunny', 'rainy', 'cold', 'warm')." }
      ]
    },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          category: { type: Type.STRING, enum: ["top", "bottom", "shoes", "outerwear", "accessory"] },
          color: { type: Type.STRING },
          tags: { type: Type.ARRAY, items: { type: Type.STRING } },
          weatherSuitability: { type: Type.ARRAY, items: { type: Type.STRING } }
        },
        required: ["name", "category", "color", "tags", "weatherSuitability"]
      }
    }
  });

  return JSON.parse(response.text || "{}");
}

export async function suggestOutfits(
  clothes: ClothingItem[],
  weather: any,
  wornHistory: any[],
  stylePreference: string = 'unisex'
): Promise<OutfitSuggestion[]> {
  const clothPrompt = clothes.length > 0 
    ? clothes.map(c => `[ID: ${c.id}] ${c.name} (${c.category}, Tags: ${c.tags.join(', ')})`).join('\n')
    : "The user has NO clothes in their digital wardrobe yet.";
    
  const weatherPrompt = `Current weather: ${weather.temp}°C, ${weather.condition} in ${weather.location}. Style Preference: ${stylePreference}.`;
  
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `Based on the following wardrobe items (if any) and today's weather/style preference, suggest 3 complete outfit combinations. 
    
    CRITICAL: 
    1. If the user HAS clothes, prioritize items not worn recently and match the ${stylePreference} style preference.
    2. If the user HAS NO clothes or NO suitable clothes for the weather (e.g. it's snowing but they only have t-shirts), provide "Shopping/Shopping Advice" suggestions. In this case, 'itemIds' should be empty, and 'reason' should describe the type of clothes they SHOULD wear or acquire for this weather/style.
    
Wardrobe:
${clothPrompt}

${weatherPrompt}

Return a JSON array of 3 objects with:
- itemIds (string[], empty if giving advice instead of using existing clothes)
- reason (string, include the advice here if no items are chosen)`
,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            itemIds: { type: Type.ARRAY, items: { type: Type.STRING } },
            reason: { type: Type.STRING }
          },
          required: ["itemIds", "reason"]
        }
      }
    }
  });

  const parsed = JSON.parse(response.text || "[]");
  return parsed.map((p: any) => ({
    items: p.itemIds.map((id: string) => clothes.find(c => c.id === id)).filter(Boolean),
    reason: p.reason
  }));
}

export async function visualizeOutfit(items: ClothingItem[]): Promise<string> {
  const itemNames = items.map(i => i.name).join(', ');
  const prompt = `A professional flat lay fashion photography of an outfit consisting of ${itemNames}. Studio lighting, clean white background, high-end editorial style.`;
  
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: prompt,
      config: {
        imageConfig: {
          aspectRatio: "3:4"
        }
      }
    });

    const parts = response.candidates?.[0]?.content?.parts || [];
    const imagePart = parts.find(p => p.inlineData);
    if (imagePart?.inlineData?.data) {
      return `data:image/png;base64,${imagePart.inlineData.data}`;
    }
  } catch (err) {
    console.warn("Visualisation failed", err);
  }
  return '';
}

export async function identifyWornItems(base64Image: string, closet: ClothingItem[]): Promise<string[]> {
  const clothPrompt = closet.map(c => `[ID: ${c.id}] ${c.name} (${c.category})`).join('\n');
  
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: {
      parts: [
        { inlineData: { mimeType: "image/jpeg", data: base64Image } },
        { text: `Identify which of these closet items are being worn in this photo. Return only a JSON array of the IDs.
        
Closet:
${clothPrompt}` }
      ]
    },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: { type: Type.STRING }
      }
    }
  });

  return JSON.parse(response.text || "[]");
}
