/**
 * Every place a match can be played. A place is a JSON file in this folder:
 * light, fog, colours of the stands and how often each kind of weather comes.
 * Add the file and one line here. Ids must be unique. Looks only: a place or
 * its weather never changes what happens in a match.
 */
import fjellstua from "./fjellstua.json";
import fjordarena from "./fjordarena.json";
import kystbanen from "./kystbanen.json";
import lysholmen from "./lysholmen.json";
import myrvang from "./myrvang.json";

export type Place = typeof fjordarena;
export type Weather = keyof Place["weather"];

export const ALL_PLACES: Place[] = [fjordarena, myrvang, kystbanen, fjellstua, lysholmen];
/** The manager's own club plays its home matches here. */
export const HOME_PLACE = fjordarena.id;
