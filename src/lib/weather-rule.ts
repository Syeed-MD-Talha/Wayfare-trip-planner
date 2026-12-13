/** Added to the prompt by the chat route only when the get_weather tool is offered (trip starts within 2 weeks). */
export const WEATHER_RULE =
  "WEATHER. Call get_weather once for the destination before you write the page. Then add one tag to TripHero's tags with the result, e.g. \"Rain, 18\u00b0C now\"; it is the weather now, not a forecast.";
