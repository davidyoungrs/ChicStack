export async function getCurrentWeather(lat: number, lon: number) {
  try {
    // Using Open-Meteo as it's free and doesn't require an API key
    // Fetching current, hourly (for today/tomorrow)
    const response = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true&hourly=temperature_2m,weathercode&timezone=auto`);
    const data = await response.json();
    const weatherCode = data.current_weather.weathercode;
    
    // Simple mapping of WMO codes to strings
    const conditions: Record<number, string> = {
      0: "Clear sky",
      1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast",
      45: "Fog", 48: "Depositing rime fog",
      51: "Drizzle: Light", 53: "Drizzle: Moderate", 55: "Drizzle: Dense",
      61: "Rain: Slight", 63: "Rain: Moderate", 65: "Rain: Heavy",
      71: "Snow fall: Slight", 73: "Snow fall: Moderate", 75: "Snow fall: Heavy",
      80: "Rain showers: Slight", 81: "Rain showers: Moderate", 82: "Rain showers: Violent",
      95: "Thunderstorm: Slight or moderate",
    };

    const hourly = data.hourly.time.map((time: string, index: number) => ({
      time,
      temp: data.hourly.temperature_2m[index],
      condition: conditions[data.hourly.weathercode[index]] || "Unknown",
    }));

    return {
      temp: data.current_weather.temperature,
      condition: conditions[weatherCode] || "Unknown",
      location: "Your Location",
      hourly // Added hourly data
    };
  } catch (error) {
    console.error("Weather fetch failed", error);
    return { temp: 20, condition: "Unknown", location: "Unknown", hourly: [] };
  }
}
