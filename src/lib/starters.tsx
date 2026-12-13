import type { Scene } from "@/lib/trip-components";

export const WAYFARE_LOGO = "/wayfare-logo.svg";

// Starter cards on the welcome screen. Together they show the kinds of answers: the smart start
// form (Tokyo), full itineraries in different currencies, and a winter trip.
export const STARTERS: { displayText: string; prompt: string; scene: Scene }[] = [
  {
    displayText: "Plan a trip to Tokyo",
    prompt: "Plan a trip to Tokyo",
    scene: "city",
  },
  {
    displayText: "4 days in Bali · couple · $1,200",
    prompt: "4 days in Bali for a couple, $1200 total, we love food and beaches, balanced pace",
    scene: "beach",
  },
  {
    displayText: "Cox's Bazar weekend · 5 friends · ৳15,000",
    prompt: "2 days in Cox's Bazar with 4 friends, 15000 BDT total, relaxed pace, beach and seafood",
    scene: "desert",
  },
  {
    displayText: "Swiss Alps in February · couple · €3,000",
    prompt: "5 days in the Swiss Alps in February for a couple, 3000 EUR, scenic trains and easy hikes",
    scene: "snow",
  },
];
