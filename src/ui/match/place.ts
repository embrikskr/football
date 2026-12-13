import { ALL_PLACES, HOME_PLACE, type Place, type Weather } from "@/content/places";

/**
 * Where a match is played and what the weather is like. Looks only: the
 * engine never sees this, so it changes nothing in the match. Picked from
 * the home club and the match, the same on every screen and every replay.
 */
export interface MatchScene {
  place: Place;
  weather: Weather;
}

export const WEATHER_LABEL: Record<Weather, string> = { clear: "Klarvær", snow: "Snø", rain: "Regn", fog: "Tåke" };

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The home ground of a club. The manager's club always plays at HOME_PLACE. */
export function placeOf(clubKey: string, mine = false): Place {
  if (mine) return ALL_PLACES.find((p) => p.id === HOME_PLACE) ?? ALL_PLACES[0]!;
  return ALL_PLACES[hash(clubKey) % ALL_PLACES.length]!;
}

/** Weather for one match, drawn from the place's odds. */
export function weatherFor(place: Place, matchKey: string): Weather {
  const r = (hash(`${matchKey}/weather`) % 10_000) / 10_000;
  let acc = 0;
  for (const [k, p] of Object.entries(place.weather) as [Weather, number][]) {
    acc += p;
    if (r < acc) return k;
  }
  return "clear";
}

export function matchScene(homeKey: string, matchKey: string, homeIsMine = false): MatchScene {
  const place = placeOf(homeKey, homeIsMine);
  return { place, weather: weatherFor(place, matchKey) };
}

/** The scene for a match in the current season. The manager's club plays at home in its own ground. */
export function sceneFor(w: { season: number; myId: string }, homeId: string, awayId: string): MatchScene {
  return matchScene(homeId, `${w.season}/${homeId}/${awayId}`, homeId === w.myId);
}
